import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireCompletedUser } from "@/features/auth/lib/require-completed-user";
import {
    getBooksForDisplay,
    type GetBooksForDisplayResult,
} from "@/features/books/services/get-books-for-display";
import { getReadingRecordDetail } from "@/features/reading/services/get-reading-record-detail";
import type { BookDetail } from "@/features/books/types";
import type { ReadingRecordSummary } from "@/features/reading/types";
import ReadingRecordDetailPage from "./page";

const { refresh, back } = vi.hoisted(() => ({ refresh: vi.fn(), back: vi.fn() }));
vi.mock("@/features/auth/lib/require-completed-user", () => ({
    requireCompletedUser: vi.fn(),
}));
vi.mock("@/features/reading/services/get-reading-record-detail", () => ({
    getReadingRecordDetail: vi.fn(),
}));
vi.mock("@/features/books/services/get-books-for-display", () => ({
    getBooksForDisplay: vi.fn(),
}));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("next/navigation", () => ({
    useRouter: () => ({ refresh, back }),
    notFound: vi.fn(() => {
        throw new Error("NOT_FOUND");
    }),
}));

describe("読書記録詳細ページ", () => {
    const userId = "authenticated-user";
    const recordId = "e8264b76-1fde-42b4-a86c-ad20795b4d52";
    const record: ReadingRecordSummary = {
        recordId,
        googleVolumeId: "test-volume",
        status: "want_to_read",
        finishedAt: null,
        hasSourceLetter: false,
    };
    const book: BookDetail = {
        googleVolumeId: record.googleVolumeId,
        title: "冬の書斎",
        authors: ["架空の著者"],
        publisher: "架空の出版社",
        publishedDate: "2026-12-24",
        thumbnailUrl: null,
        isbn10: null,
        isbn13: "9780000000002",
        descriptionText: "書誌詳細の説明文",
    };
    const success: GetBooksForDisplayResult = {
        status: "completed",
        booksByVolumeId: new Map([[record.googleVolumeId, book]]),
    };

    function loadPage() {
        return ReadingRecordDetailPage({ params: Promise.resolve({ recordId }) });
    }

    async function renderPage() {
        const page = await loadPage();
        await act(async () => {
            render(page);
        });
    }

    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(connection).mockResolvedValue(undefined);
        vi.mocked(requireCompletedUser).mockResolvedValue({
            id: userId,
            name: "テストユーザー",
            image: null,
        });
        vi.mocked(getReadingRecordDetail).mockResolvedValue(record);
        vi.mocked(getBooksForDisplay).mockResolvedValue(success);
    });

    it.each([
        ["want_to_read", "読んでみる", "want-to-read"],
        ["finished", "読み終わった", "finished"],
    ] as const)("認証済み本人の記録（%s）と取得した書誌を表示する", async (status, label, tab) => {
        vi.mocked(getReadingRecordDetail).mockResolvedValue({
            ...record,
            status,
            finishedAt: status === "finished" ? new Date("2026-12-24T01:00:00Z") : null,
        });

        await renderPage();

        expect(getReadingRecordDetail).toHaveBeenCalledExactlyOnceWith({ userId, recordId });
        expect(getBooksForDisplay).toHaveBeenCalledExactlyOnceWith({
            userId,
            googleVolumeIds: [record.googleVolumeId],
        });
        expect(screen.getByRole("heading", { name: book.title, level: 1 })).toBeVisible();
        expect(screen.getByText(label)).toBeVisible();
        expect(screen.getByText("架空の著者")).toBeVisible();
        expect(screen.getByText("9780000000002")).toBeVisible();
        expect(screen.getByText("書誌詳細の説明文")).toBeVisible();
        expect(screen.getByRole("link", { name: "本棚に戻る" })).toHaveAttribute(
            "href",
            `/library?tab=${tab}&source=all&page=1`,
        );
        expect(screen.queryByRole("button", { name: label })).not.toBeInTheDocument();
    });

    it("実リクエストが確定するまで書誌取得・利用枠消費を開始しない", async () => {
        const { promise, resolve } = Promise.withResolvers<void>();
        vi.mocked(connection).mockReturnValueOnce(promise);

        const pendingPage = loadPage();
        await waitFor(() => expect(connection).toHaveBeenCalledOnce());
        expect(getBooksForDisplay).not.toHaveBeenCalled();

        resolve();
        await pendingPage;
        expect(getBooksForDisplay).toHaveBeenCalledOnce();
    });

    it("書誌通信中は本人の読書状態とSkeletonを表示し、完了後に書誌だけを表示する", async () => {
        const pending = Promise.withResolvers<GetBooksForDisplayResult>();
        vi.mocked(getBooksForDisplay).mockReturnValue(pending.promise);
        await renderPage();

        expect(screen.getByRole("status", { name: "書誌情報を読み込み中" })).toBeVisible();
        expect(screen.getByText("読んでみる")).toBeVisible();
        expect(screen.getByRole("link", { name: "本棚に戻る" })).toBeVisible();
        expect(screen.queryByRole("heading", { name: book.title })).not.toBeInTheDocument();

        await act(async () => {
            pending.resolve(success);
        });

        expect(screen.getByRole("heading", { name: book.title })).toBeVisible();
        expect(screen.getByText("読んでみる")).toBeVisible();
        expect(
            screen.queryByRole("status", { name: "書誌情報を読み込み中" }),
        ).not.toBeInTheDocument();
        expect(getBooksForDisplay).toHaveBeenCalledTimes(1);
    });

    it.each([
        [
            { status: "completed", booksByVolumeId: new Map([[record.googleVolumeId, null]]) },
            "書誌情報を取得できませんでした",
        ],
        [{ status: "completed", booksByVolumeId: new Map() }, "書誌情報を取得できませんでした"],
        [{ status: "quota_error" }, "書誌情報を取得できませんでした"],
        [{ status: "rate_limited" }, "書誌情報の取得上限に達しました"],
    ] satisfies [GetBooksForDisplayResult, string][])(
        "書誌取得失敗（%o）でも本人の記録を維持して再取得できる",
        async (result, message) => {
            vi.mocked(getBooksForDisplay).mockResolvedValue(result);
            await renderPage();

            expect(notFound).not.toHaveBeenCalled();
            expect(screen.getByRole("heading", { name: "書誌情報未取得" })).toBeVisible();
            expect(screen.getByText("読んでみる")).toBeVisible();
            expect(screen.getByRole("status")).toHaveTextContent(message);
            fireEvent.click(screen.getByRole("button", { name: "再取得" }));
            expect(refresh).toHaveBeenCalledTimes(1);
        },
    );

    it.each(["/login", "/onboarding"])(
        "認証ガードが%sへ遷移させる場合は記録も書誌も取得しない",
        async (path) => {
            const redirect = new Error(path);
            vi.mocked(requireCompletedUser).mockRejectedValue(redirect);

            await expect(loadPage()).rejects.toBe(redirect);
            expect(getReadingRecordDetail).not.toHaveBeenCalled();
            expect(getBooksForDisplay).not.toHaveBeenCalled();
            expect(notFound).not.toHaveBeenCalled();
        },
    );

    it("取得できない記録は404にし、書誌を取得しない", async () => {
        vi.mocked(getReadingRecordDetail).mockResolvedValue(null);

        await expect(loadPage()).rejects.toThrow("NOT_FOUND");
        expect(notFound).toHaveBeenCalledOnce();
        expect(getBooksForDisplay).not.toHaveBeenCalled();
    });

    it("DB障害を404に置き換えず、書誌を取得しない", async () => {
        const error = new Error("DB unavailable");
        vi.mocked(getReadingRecordDetail).mockRejectedValue(error);

        await expect(loadPage()).rejects.toBe(error);
        expect(notFound).not.toHaveBeenCalled();
        expect(getBooksForDisplay).not.toHaveBeenCalled();
    });
});
