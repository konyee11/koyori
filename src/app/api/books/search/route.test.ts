import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { verifyBookRegistrationProof } from "@/features/books/book-registration-proof";
import { bookSearchRequestSchema } from "@/features/books/search-params";
import { getOwnReadingRecords } from "@/features/books/services/get-own-reading-records";
import { GoogleBooksError } from "@/features/books/services/google-books-client";
import { reserveBookApiQuota } from "@/features/books/services/reserve-book-api-quota.ts";
import { searchBooks } from "@/features/books/services/search-books";
import type { BookSearchItem, BookSearchResponse } from "@/features/books/types";
import { GET } from "./route";

const { getSession } = vi.hoisted(() => ({
    getSession: vi.fn<() => Promise<{ user: { id: string; onboardingStatus: string } } | null>>(),
}));

vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("@/features/books/services/reserve-book-api-quota", () => ({
    reserveBookApiQuota: vi.fn(),
}));
vi.mock("@/features/books/services/search-books", () => ({ searchBooks: vi.fn() }));
vi.mock("@/features/books/services/get-own-reading-records", () => ({
    getOwnReadingRecords: vi.fn(),
}));

const reserveRequest = vi.mocked(reserveBookApiQuota);
const search = vi.mocked(searchBooks);
const readRecords = vi.mocked(getOwnReadingRecords);
const validateInput = vi.spyOn(bookSearchRequestSchema, "safeParse");
const userId = "session-user";
const book: BookSearchItem = {
    googleVolumeId: "volume-1",
    title: "書籍A",
    authors: ["著者A"],
    publisher: null,
    publishedDate: "2026",
    thumbnailUrl: null,
};

function createRequest(query = "q=books") {
    return new Request(`https://example.invalid/api/books/search?${query}`, {
        headers: { Cookie: "test-session=fixture" },
    });
}

async function expectError(response: Response, status: number, code: string) {
    expect(response.status).toBe(status);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Retry-After")).toBe(status === 429 ? "60" : null);
    const body = await response.json();
    expect(body).toEqual({ error: { code, message: expect.stringMatching(/\S/) } });
    return body;
}

describe("GET /api/books/search", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        vi.stubEnv("BOOK_REGISTRATION_PROOF_SECRET", "ab".repeat(32));
        getSession.mockResolvedValue({ user: { id: userId, onboardingStatus: "step1" } });
        reserveRequest.mockResolvedValue(true);
        search.mockResolvedValue({ items: [], startIndex: 0, nextStartIndex: null });
        readRecords.mockResolvedValue(new Map());
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("未認証なら入力を検証せず401を返す", async () => {
        vi.stubEnv("BOOK_REGISTRATION_PROOF_SECRET", undefined);
        getSession.mockResolvedValueOnce(null);
        const request = createRequest("startIndex=invalid");

        await expectError(await GET(request), 401, "UNAUTHENTICATED");
        expect(getSession).toHaveBeenCalledExactlyOnceWith({ headers: request.headers });
        expect(validateInput).not.toHaveBeenCalled();
        expect(reserveRequest).not.toHaveBeenCalled();
        expect(search).not.toHaveBeenCalled();
        expect(readRecords).not.toHaveBeenCalled();
    });

    it.each(["", "q=books&startIndex=11", "q=books&q=other", "q=books&userId=other"])(
        "不正な検索条件（%s）では利用枠を消費せず400を返す",
        async (query) => {
            vi.stubEnv("BOOK_REGISTRATION_PROOF_SECRET", undefined);
            await expectError(await GET(createRequest(query)), 400, "VALIDATION_ERROR");
            expect(getSession).toHaveBeenCalledBefore(validateInput);
            expect(reserveRequest).not.toHaveBeenCalled();
            expect(search).not.toHaveBeenCalled();
            expect(readRecords).not.toHaveBeenCalled();
        },
    );

    it("利用枠はセッション本人のIDで予約し、枠なしの場合は429を返す", async () => {
        vi.stubEnv("BOOK_REGISTRATION_PROOF_SECRET", undefined);
        reserveRequest.mockResolvedValueOnce(false);

        await expectError(await GET(createRequest()), 429, "RATE_LIMITED");
        expect(reserveRequest).toHaveBeenCalledExactlyOnceWith(userId, 1);
        expect(search).not.toHaveBeenCalled();
        expect(readRecords).not.toHaveBeenCalled();
    });

    it.each(["step1", "step2", "completed"])(
        "認証済みの%sでは各処理を順に実行し、本人の記録を付加したDTOを直接返す",
        async (onboardingStatus) => {
            const otherBook = { ...book, googleVolumeId: "volume-2", title: "書籍B" };
            const unregistered = { ...book, googleVolumeId: "volume-3", title: "書籍C" };
            getSession.mockResolvedValueOnce({ user: { id: userId, onboardingStatus } });
            search.mockResolvedValueOnce({
                items: [book, otherBook, unregistered],
                startIndex: 20,
                nextStartIndex: 30,
            });
            // DBの返却順と書誌の並び順が異なっても、Volume IDで対応付ける。
            readRecords.mockResolvedValueOnce(
                new Map([
                    ["volume-2", { readingStatus: "want_to_read", readingRecordId: "record-2" }],
                    ["volume-1", { readingStatus: "finished", readingRecordId: "record-1" }],
                ]),
            );

            const response = await GET(createRequest("q=%20978-4-10-101001-4%20&startIndex=20"));

            expect(getSession).toHaveBeenCalledBefore(validateInput);
            expect(validateInput).toHaveBeenCalledBefore(reserveRequest);
            expect(reserveRequest).toHaveBeenCalledBefore(search);
            expect(search).toHaveBeenCalledBefore(readRecords);
            expect(reserveRequest).toHaveBeenCalledExactlyOnceWith(userId, 1);
            expect(search).toHaveBeenCalledExactlyOnceWith({
                query: "isbn:9784101010014",
                startIndex: 20,
            });
            expect(readRecords).toHaveBeenCalledExactlyOnceWith(userId, [
                "volume-1",
                "volume-2",
                "volume-3",
            ]);
            expect(response.status).toBe(200);
            expect(response.headers.get("Cache-Control")).toBe("private, no-store");
            const body: BookSearchResponse = await response.json();
            expect(body).toEqual({
                items: [
                    {
                        ...book,
                        readingStatus: "finished",
                        readingRecordId: "record-1",
                        registrationProof: expect.any(String),
                    },
                    {
                        ...otherBook,
                        readingStatus: "want_to_read",
                        readingRecordId: "record-2",
                        registrationProof: expect.any(String),
                    },
                    {
                        ...unregistered,
                        readingStatus: null,
                        readingRecordId: null,
                        registrationProof: expect.any(String),
                    },
                ],
                startIndex: 20,
                nextStartIndex: 30,
            });
            expect(new Set(body.items.map((item) => item.registrationProof)).size).toBe(3);
            for (const { googleVolumeId: volumeId, registrationProof: proof } of body.items) {
                expect(verifyBookRegistrationProof({ userId, volumeId, proof })).toBe(true);
                expect(verifyBookRegistrationProof({ userId: "other-user", volumeId, proof })).toBe(
                    false,
                );
                expect(
                    verifyBookRegistrationProof({ userId, volumeId: "other-volume", proof }),
                ).toBe(false);
            }
        },
    );

    it.each([
        ["未設定", undefined],
        ["不正", "invalid-test-key"],
    ])("検索結果が0件になる条件でも署名鍵が%sなら500を返す", async (_label, key) => {
        vi.stubEnv("BOOK_REGISTRATION_PROOF_SECRET", key);

        const body = await expectError(await GET(createRequest()), 500, "INTERNAL_ERROR");

        expect(reserveRequest).toHaveBeenCalledExactlyOnceWith(userId, 1);
        expect(search).not.toHaveBeenCalled();
        expect(readRecords).not.toHaveBeenCalled();
        expect(JSON.stringify(body)).not.toContain("BOOK_REGISTRATION_PROOF_SECRET");
    });

    it.each([10, null])(
        "検索結果が0件でもページング情報（次位置 %s）を維持する",
        async (nextStartIndex) => {
            const result = { items: [], startIndex: 0, nextStartIndex };
            search.mockResolvedValueOnce(result);

            const response = await GET(createRequest("q=%20books%20"));

            expect(search).toHaveBeenCalledExactlyOnceWith({ query: "books", startIndex: 0 });
            expect(response.status).toBe(200);
            expect(response.headers.get("Cache-Control")).toBe("private, no-store");
            expect(await response.json()).toEqual(result);
        },
    );

    it.each([
        {
            stage: "セッション取得",
            failure: getSession,
            skipped: [validateInput, reserveRequest, search, readRecords],
        },
        { stage: "枠予約", failure: reserveRequest, skipped: [search, readRecords] },
        { stage: "検索Service", failure: search, skipped: [readRecords] },
        { stage: "本人の読書記録照会", failure: readRecords, skipped: [] },
    ])("$stageが失敗した場合は内部情報を含まない500を返す", async ({ failure, skipped }) => {
        const internalMessage = "private-connection-or-query-detail";
        failure.mockRejectedValueOnce(new Error(internalMessage));

        const body = await expectError(await GET(createRequest()), 500, "INTERNAL_ERROR");

        expect(JSON.stringify(body)).not.toContain(internalMessage);
        for (const nextStep of skipped) {
            expect(nextStep).not.toHaveBeenCalled();
        }
    });

    it.each([
        { code: "NOT_FOUND", status: 502 },
        { code: "RATE_LIMITED", status: 503 },
    ] as const)("上流の$codeを検索用の$statusに変換する", async ({ code, status }) => {
        search.mockRejectedValueOnce(new GoogleBooksError(code));

        await expectError(await GET(createRequest()), status, "UPSTREAM_UNAVAILABLE");
        expect(reserveRequest).toHaveBeenCalledBefore(search);
        expect(readRecords).not.toHaveBeenCalled();
    });
});
