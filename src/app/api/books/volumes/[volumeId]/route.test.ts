import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { verifyBookRegistrationProof } from "@/features/books/book-registration-proof";
import { googleVolumeIdSchema } from "@/features/books/schemas";
import { getBook } from "@/features/books/services/get-book";
import { getOwnReadingRecords } from "@/features/books/services/get-own-reading-records";
import { GoogleBooksError } from "@/features/books/services/google-books-client";
import { reserveBookApiQuota } from "@/features/books/services/reserve-book-api-quota.ts";
import type { BookDetail, BookDetailResponse } from "@/features/books/types";
import { GET } from "./route";

const { getSession } = vi.hoisted(() => ({
    getSession: vi.fn<() => Promise<{ user: { id: string; onboardingStatus: string } } | null>>(),
}));

vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("@/features/books/services/get-book", () => ({ getBook: vi.fn() }));
vi.mock("@/features/books/services/get-own-reading-records", () => ({
    getOwnReadingRecords: vi.fn(),
}));
vi.mock("@/features/books/services/reserve-book-api-quota", () => ({
    reserveBookApiQuota: vi.fn(),
}));

const validateVolumeId = vi.spyOn(googleVolumeIdSchema, "safeParse");
const reserveRequest = vi.mocked(reserveBookApiQuota);
const loadBook = vi.mocked(getBook);
const readRecords = vi.mocked(getOwnReadingRecords);
const userId = "session-user";
const book: BookDetail = {
    googleVolumeId: "Book_01-A",
    title: "書籍A",
    authors: ["著者A"],
    publisher: "出版社A",
    publishedDate: "2026",
    thumbnailUrl: null,
    isbn10: "4101010013",
    isbn13: "9784101010014",
    descriptionText: "書籍の紹介文",
};

function createRequest(volumeId = book.googleVolumeId, query = "") {
    return new Request(
        `https://example.invalid/api/books/volumes/${encodeURIComponent(volumeId)}${query}`,
        { headers: { Cookie: "test-session=fixture" } },
    );
}

function contextWith(volumeId: string): RouteContext<"/api/books/volumes/[volumeId]"> {
    return { params: Promise.resolve({ volumeId }) };
}

async function expectError(response: Response, status: number, code: string) {
    expect(response.status).toBe(status);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Retry-After")).toBe(status === 429 ? "60" : null);
    const body = await response.json();
    expect(body).toEqual({ error: { code, message: expect.stringMatching(/\S/) } });
    return body;
}

describe("GET /api/books/volumes/[volumeId]", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        vi.stubEnv("BOOK_REGISTRATION_PROOF_SECRET", "ab".repeat(32));
        getSession.mockResolvedValue({ user: { id: userId, onboardingStatus: "step1" } });
        reserveRequest.mockResolvedValue(true);
        loadBook.mockResolvedValue(book);
        readRecords.mockResolvedValue(new Map());
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("未認証なら不正なVolume IDでも入力検証を行わず401を返す", async () => {
        vi.stubEnv("BOOK_REGISTRATION_PROOF_SECRET", undefined);
        getSession.mockResolvedValueOnce(null);
        const request = createRequest("不正");

        await expectError(await GET(request, contextWith("不正")), 401, "UNAUTHENTICATED");

        expect(getSession).toHaveBeenCalledExactlyOnceWith({ headers: request.headers });
        expect(validateVolumeId).not.toHaveBeenCalled();
        expect(reserveRequest).not.toHaveBeenCalled();
        expect(loadBook).not.toHaveBeenCalled();
        expect(readRecords).not.toHaveBeenCalled();
    });

    it.each([
        { label: "空文字", volumeId: "", query: "" },
        { label: "129文字", volumeId: "A".repeat(129), query: "" },
        { label: "全角英数字", volumeId: "Ａ１", query: "" },
        { label: "空白", volumeId: "ABC ", query: "" },
        { label: "改行", volumeId: "ABC\n", query: "" },
        { label: "デコード済みスラッシュ", volumeId: "abc/def", query: "" },
        { label: "クエリパラメータ", volumeId: book.googleVolumeId, query: "?userId=other" },
        { label: "値のないクエリパラメータ", volumeId: book.googleVolumeId, query: "?extra" },
    ])("$labelを拒否し、枠を使わず400を返す", async ({ volumeId, query }) => {
        vi.stubEnv("BOOK_REGISTRATION_PROOF_SECRET", undefined);
        await expectError(
            await GET(createRequest(volumeId, query), contextWith(volumeId)),
            400,
            "VALIDATION_ERROR",
        );

        expect(reserveRequest).not.toHaveBeenCalled();
        expect(loadBook).not.toHaveBeenCalled();
        expect(readRecords).not.toHaveBeenCalled();
    });

    it("本人の利用枠が超過していれば429とRetry-Afterを返す", async () => {
        vi.stubEnv("BOOK_REGISTRATION_PROOF_SECRET", undefined);
        reserveRequest.mockResolvedValueOnce(false);

        await expectError(
            await GET(createRequest(), contextWith(book.googleVolumeId)),
            429,
            "RATE_LIMITED",
        );

        expect(reserveRequest).toHaveBeenCalledExactlyOnceWith(userId, 1);
        expect(loadBook).not.toHaveBeenCalled();
        expect(readRecords).not.toHaveBeenCalled();
    });

    it.each([
        {
            onboardingStatus: "step1",
            volumeId: "A",
            readingStatus: "finished",
            readingRecordId: "record-1",
        },
        {
            onboardingStatus: "step2",
            volumeId: "Ab0_-".repeat(25) + "Z9_",
            readingStatus: "want_to_read",
            readingRecordId: "record-2",
        },
        {
            onboardingStatus: "completed",
            volumeId: book.googleVolumeId,
            readingStatus: null,
            readingRecordId: null,
        },
    ] as const)(
        "認証済みの$onboardingStatusで書誌と本人状態を直接返す",
        async ({ onboardingStatus, volumeId, readingStatus, readingRecordId }) => {
            const detail = { ...book, googleVolumeId: volumeId };
            getSession.mockResolvedValueOnce({ user: { id: userId, onboardingStatus } });
            loadBook.mockResolvedValueOnce(detail);
            if (readingStatus !== null) {
                readRecords.mockResolvedValueOnce(
                    new Map([[volumeId, { readingStatus, readingRecordId }]]),
                );
            } else {
                readRecords.mockResolvedValueOnce(
                    new Map([
                        [
                            "other-volume",
                            { readingStatus: "finished", readingRecordId: "other-record" },
                        ],
                    ]),
                );
            }

            const response = await GET(createRequest(volumeId), contextWith(volumeId));

            expect(getSession).toHaveBeenCalledBefore(validateVolumeId);
            expect(validateVolumeId).toHaveBeenCalledExactlyOnceWith(volumeId);
            expect(validateVolumeId).toHaveBeenCalledBefore(reserveRequest);
            expect(reserveRequest).toHaveBeenCalledBefore(loadBook);
            expect(loadBook).toHaveBeenCalledBefore(readRecords);
            expect(reserveRequest).toHaveBeenCalledExactlyOnceWith(userId, 1);
            expect(loadBook).toHaveBeenCalledExactlyOnceWith({ googleVolumeId: volumeId });
            expect(readRecords).toHaveBeenCalledExactlyOnceWith(userId, [volumeId]);
            expect(response.status).toBe(200);
            expect(response.headers.get("Cache-Control")).toBe("private, no-store");
            const body: BookDetailResponse = await response.json();
            expect(body).toEqual({
                ...detail,
                readingStatus,
                readingRecordId,
                registrationProof: expect.any(String),
            });
            const proof = body.registrationProof;
            expect(verifyBookRegistrationProof({ userId, volumeId, proof })).toBe(true);
            expect(verifyBookRegistrationProof({ userId: "other-user", volumeId, proof })).toBe(
                false,
            );
            expect(verifyBookRegistrationProof({ userId, volumeId: "other-volume", proof })).toBe(
                false,
            );
        },
    );

    it("署名鍵が不正なら書誌を含まない500を返す", async () => {
        vi.stubEnv("BOOK_REGISTRATION_PROOF_SECRET", "ab".repeat(31));

        const body = await expectError(
            await GET(createRequest(), contextWith(book.googleVolumeId)),
            500,
            "INTERNAL_ERROR",
        );

        expect(reserveRequest).toHaveBeenCalledExactlyOnceWith(userId, 1);
        expect(loadBook).not.toHaveBeenCalled();
        expect(readRecords).not.toHaveBeenCalled();
        expect(JSON.stringify(body)).not.toContain("BOOK_REGISTRATION_PROOF_SECRET");
    });

    it.each([
        { upstream: "NOT_FOUND", status: 404, code: "NOT_FOUND" },
        { upstream: "NETWORK_ERROR", status: 502, code: "UPSTREAM_UNAVAILABLE" },
        { upstream: "RATE_LIMITED", status: 503, code: "UPSTREAM_UNAVAILABLE" },
        { upstream: "TIMEOUT", status: 504, code: "UPSTREAM_UNAVAILABLE" },
    ] as const)(
        "詳細取得で上流の$upstreamを$statusに変換する",
        async ({ upstream, status, code }) => {
            const error = new GoogleBooksError(upstream);
            error.message = "private-upstream-detail";
            loadBook.mockRejectedValueOnce(error);

            const body = await expectError(
                await GET(createRequest(), contextWith(book.googleVolumeId)),
                status,
                code,
            );

            expect(JSON.stringify(body)).not.toContain(error.message);
            expect(reserveRequest).toHaveBeenCalledBefore(loadBook);
            expect(readRecords).not.toHaveBeenCalled();
        },
    );

    it.each([
        {
            stage: "セッション取得",
            failure: getSession,
            skipped: [validateVolumeId, reserveRequest, loadBook, readRecords],
        },
        { stage: "利用枠予約", failure: reserveRequest, skipped: [loadBook, readRecords] },
        { stage: "本人の読書記録照会", failure: readRecords, skipped: [] },
    ])("$stageが失敗した場合は内部情報を含まない500を返す", async ({ failure, skipped }) => {
        const internalDetail = "private-connection-or-query-detail";
        failure.mockRejectedValueOnce(new Error(internalDetail));

        const body = await expectError(
            await GET(createRequest(), contextWith(book.googleVolumeId)),
            500,
            "INTERNAL_ERROR",
        );

        expect(JSON.stringify(body)).not.toContain(internalDetail);
        for (const nextStep of skipped) {
            expect(nextStep).not.toHaveBeenCalled();
        }
    });
});
