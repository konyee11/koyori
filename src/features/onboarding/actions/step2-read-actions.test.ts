import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getStep2ResultAction } from "./get-step2-result.ts";
import { refreshStep2BooksAction } from "./refresh-step2-books.ts";
import { getStep2Result } from "@/features/onboarding/services/get-step2-result.ts";
import { getOnboardingStatus } from "@/features/onboarding/services/get-onboarding-status.ts";
import { getStep2ReadingRecords } from "@/features/onboarding/services/get-step2-reading-records.ts";
import { getBooksForDisplay } from "@/features/books/services/get-books-for-display.ts";
import { BOOK_API_REQUEST_LIMIT } from "@/features/books/limits.ts";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth.ts", () => ({ auth: { api: { getSession } } }));
vi.mock("@/features/onboarding/services/get-step2-result.ts", () => ({ getStep2Result: vi.fn() }));
vi.mock("@/features/onboarding/services/get-onboarding-status.ts", () => ({
    getOnboardingStatus: vi.fn(),
}));
vi.mock("@/features/onboarding/services/get-step2-reading-records.ts", () => ({
    getStep2ReadingRecords: vi.fn(),
}));
vi.mock("@/features/books/services/get-books-for-display.ts", () => ({
    getBooksForDisplay: vi.fn(),
}));

const userId = "authenticated-user";
const first = {
    readingRecordId: "1359bdbb-af6b-4263-8315-80f42d2b00a9",
    googleVolumeId: "volume-1",
};
const second = {
    readingRecordId: "bdddf3b8-7bf6-4f90-8d24-751113ae67b3",
    googleVolumeId: "volume-2",
};

beforeEach(() => {
    vi.resetAllMocks();
    getSession.mockResolvedValue({ user: { id: userId, onboardingStatus: "completed" } });
    vi.mocked(getOnboardingStatus).mockResolvedValue("step2");
});

describe("STEP 2の確定状態照会Action", () => {
    it("セッションの本人に対するDBの確定結果を保存順のまま返す", async () => {
        const snapshot = {
            onboardingStatus: "completed",
            readingRecordIds: [second.readingRecordId, first.readingRecordId],
        } as const;
        vi.mocked(getStep2Result).mockResolvedValue({
            ...snapshot,
            readingRecordIds: [...snapshot.readingRecordIds],
        });

        await expect(getStep2ResultAction()).resolves.toEqual({ success: true, data: snapshot });
        expect(getStep2Result).toHaveBeenCalledExactlyOnceWith(userId);
    });

    it("未認証なら確定状態を照会しない", async () => {
        getSession.mockResolvedValue(null);

        await expect(getStep2ResultAction()).resolves.toMatchObject({
            success: false,
            error: { code: "UNAUTHENTICATED" },
        });
        expect(getStep2Result).not.toHaveBeenCalled();
    });

    it("本人が消失したときは再ログインを案内する", async () => {
        vi.mocked(getStep2Result).mockResolvedValue(null);

        await expect(getStep2ResultAction()).resolves.toMatchObject({
            success: false,
            error: { code: "UNAUTHENTICATED" },
        });
    });

    it("ロック待ち期限切れを結果未確認として返す", async () => {
        vi.mocked(getStep2Result).mockRejectedValue(
            new Error("DB error", { cause: { code: "55P03" } }),
        );

        await expect(getStep2ResultAction()).resolves.toEqual({
            success: false,
            error: {
                code: "INTERNAL_ERROR",
                message: "初回設定の確定状態を取得できませんでした。",
            },
        });
    });
});

describe("STEP 2の書誌再取得Action", () => {
    it("未認証なら読書記録と書誌のいずれも取得しない", async () => {
        getSession.mockResolvedValue(null);

        await expect(refreshStep2BooksAction([first.readingRecordId])).resolves.toMatchObject({
            success: false,
            error: { code: "UNAUTHENTICATED" },
        });
        expect(getOnboardingStatus).not.toHaveBeenCalled();
        expect(getStep2ReadingRecords).not.toHaveBeenCalled();
        expect(getBooksForDisplay).not.toHaveBeenCalled();
    });

    it.each(["step1", "completed"] as const)("進捗が %s なら書誌を取得しない", async (status) => {
        vi.mocked(getOnboardingStatus).mockResolvedValue(status);

        await expect(refreshStep2BooksAction([first.readingRecordId])).resolves.toMatchObject({
            success: false,
            error: { code: "CONFLICT" },
        });
        expect(getStep2ReadingRecords).not.toHaveBeenCalled();
        expect(getBooksForDisplay).not.toHaveBeenCalled();
    });

    it.each([
        { label: "空配列", ids: [] },
        { label: "不正なID", ids: ["volume-1"] },
        {
            label: "大文字小文字を除いて同じID",
            ids: [first.readingRecordId, first.readingRecordId.toUpperCase()],
        },
        {
            label: "利用枠を超える配列",
            ids: Array.from({ length: BOOK_API_REQUEST_LIMIT + 1 }, () => randomUUID()),
        },
    ])("$label を外部取得前に拒否する", async ({ ids }) => {
        await expect(refreshStep2BooksAction(ids)).resolves.toMatchObject({
            success: false,
            error: { code: "VALIDATION_ERROR" },
        });
        expect(getStep2ReadingRecords).not.toHaveBeenCalled();
        expect(getBooksForDisplay).not.toHaveBeenCalled();
    });

    it("本人の読了済み記録として確認できないIDを含む場合は全件の外部取得を中止する", async () => {
        vi.mocked(getStep2ReadingRecords).mockResolvedValue([first]);

        await expect(
            refreshStep2BooksAction([first.readingRecordId, second.readingRecordId]),
        ).resolves.toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
        expect(getStep2ReadingRecords).toHaveBeenCalledExactlyOnceWith(userId, [
            first.readingRecordId,
            second.readingRecordId,
        ]);
        expect(getBooksForDisplay).not.toHaveBeenCalled();
    });

    it("本人の対象記録から得たVolume IDだけを取得し、個別の取得失敗も記録IDと対応付ける", async () => {
        vi.mocked(getStep2ReadingRecords).mockResolvedValue([second, first]);
        const book = {
            googleVolumeId: first.googleVolumeId,
            title: "本 1",
            authors: [],
            thumbnailUrl: null,
            publisher: null,
            publishedDate: null,
            isbn10: null,
            isbn13: null,
            descriptionText: null,
        };
        vi.mocked(getBooksForDisplay).mockResolvedValue({
            status: "completed",
            booksByVolumeId: new Map([[first.googleVolumeId, book]]),
        });

        await expect(
            refreshStep2BooksAction([first.readingRecordId, second.readingRecordId]),
        ).resolves.toEqual({
            success: true,
            data: {
                status: "completed",
                books: [
                    { ...second, book: null },
                    { ...first, book },
                ],
            },
        });
        expect(getOnboardingStatus).toHaveBeenCalledExactlyOnceWith(userId);
        expect(getBooksForDisplay).toHaveBeenCalledExactlyOnceWith({
            userId,
            googleVolumeIds: [second.googleVolumeId, first.googleVolumeId],
        });
    });

    it.each(["rate_limited", "quota_error"] as const)(
        "書誌取得の %s を区別して返す",
        async (status) => {
            vi.mocked(getStep2ReadingRecords).mockResolvedValue([first]);
            vi.mocked(getBooksForDisplay).mockResolvedValue({ status });

            await expect(refreshStep2BooksAction([first.readingRecordId])).resolves.toEqual({
                success: true,
                data: { status },
            });
        },
    );
});
