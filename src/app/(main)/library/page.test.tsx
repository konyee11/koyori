import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireCompletedUser } from "@/features/auth/lib/require-completed-user";
import {
    getBooksForDisplay,
    type GetBooksForDisplayResult,
} from "@/features/books/services/get-books-for-display";
import { LibraryResults } from "@/features/reading/components/library-screen";
import { getReadingRecords } from "@/features/reading/services/get-reading-records";
import type { ReadingRecordSummary } from "@/features/reading/types";
import type { LibrarySearchParams } from "@/features/reading/library-params";
import LibraryPage from "./page";

vi.mock("@/features/auth/lib/require-completed-user", () => ({ requireCompletedUser: vi.fn() }));
vi.mock("@/features/books/services/get-books-for-display", () => ({ getBooksForDisplay: vi.fn() }));
vi.mock("@/features/reading/services/get-reading-records", () => ({ getReadingRecords: vi.fn() }));
vi.mock("@/features/reading/components/library-screen", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/features/reading/components/library-screen")>()),
    LibraryResults: vi.fn(() => <div>本棚UI</div>),
}));
vi.mock("@/features/reading/components/library-refresh-button", () => ({
    LibraryRefreshButton: () => <button type="button">再取得</button>,
}));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("next/navigation", () => ({
    useRouter: () => ({ replace: vi.fn() }),
    redirect: vi.fn(() => {
        throw new Error("REDIRECT");
    }),
}));

const userId = "authenticated-user";
const items: ReadingRecordSummary[] = [
    {
        recordId: "record-1",
        googleVolumeId: "volume-1",
        status: "finished",
        finishedAt: null,
        hasSourceLetter: false,
    },
    {
        recordId: "record-2",
        googleVolumeId: "volume-2",
        status: "finished",
        finishedAt: null,
        hasSourceLetter: true,
    },
];

function loadPage(searchParams: LibrarySearchParams = {}) {
    return LibraryPage({ searchParams: Promise.resolve(searchParams) });
}

describe("本棚ページの接続", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        vi.mocked(connection).mockResolvedValue(undefined);
        vi.mocked(requireCompletedUser).mockResolvedValue({
            id: userId,
            name: "本人",
            image: null,
        });
        vi.mocked(getReadingRecords).mockResolvedValue({
            items,
            hasNextPage: false,
            hasRecordsInTab: true,
        });
        vi.mocked(getBooksForDisplay).mockResolvedValue({
            status: "completed",
            booksByVolumeId: new Map(),
        });
    });

    it("認証に失敗したらDB・書誌を取得しない", async () => {
        const error = new Error("LOGIN");
        vi.mocked(requireCompletedUser).mockRejectedValue(error);
        await expect(loadPage()).rejects.toBe(error);
        expect(getReadingRecords).not.toHaveBeenCalled();
        expect(getBooksForDisplay).not.toHaveBeenCalled();
    });

    it("正規化された条件で本人の記録を取得し、書誌欠損時も記録順・件数を維持する", async () => {
        const book = {
            googleVolumeId: "volume-1",
            title: "書籍",
            authors: [],
            publisher: null,
            publishedDate: null,
            thumbnailUrl: null,
            isbn10: null,
            isbn13: null,
            descriptionText: null,
        };
        vi.mocked(getBooksForDisplay).mockResolvedValue({
            status: "completed",
            booksByVolumeId: new Map([["volume-1", book]]),
        });
        const page = await loadPage({ tab: "finished", source: "letter", page: "2" });
        await act(async () => {
            render(page);
        });
        expect(getReadingRecords).toHaveBeenCalledExactlyOnceWith({
            userId,
            status: "finished",
            source: "letter",
            page: 2,
        });
        expect(getBooksForDisplay).toHaveBeenCalledExactlyOnceWith({
            userId,
            googleVolumeIds: ["volume-1", "volume-2"],
        });
        await waitFor(() =>
            expect(vi.mocked(LibraryResults).mock.calls[0][0]).toMatchObject({
                items: [
                    { ...items[0], book },
                    { ...items[1], book: null },
                ],
                status: "finished",
                source: "letter",
                page: 2,
                bookFetchStatus: "completed",
            }),
        );
    });

    it("範囲外ページは同一条件の1ページ目に戻し、書誌取得しない", async () => {
        vi.mocked(getReadingRecords).mockResolvedValue({
            items: [],
            hasNextPage: false,
            hasRecordsInTab: true,
        });
        await expect(loadPage({ tab: "finished", source: "letter", page: "3" })).rejects.toThrow(
            "REDIRECT",
        );
        expect(redirect).toHaveBeenCalledExactlyOnceWith(
            "/library?tab=finished&source=letter&page=1",
        );
        expect(getBooksForDisplay).not.toHaveBeenCalled();
    });

    it("DB取得失敗を空の本棚として表示せず、書誌取得しない", async () => {
        vi.mocked(getReadingRecords).mockRejectedValue(new Error("DB unavailable"));
        render(await loadPage());
        expect(screen.getByText("本棚を読み込めませんでした")).toBeVisible();
        expect(screen.getByRole("button", { name: "再取得" })).toBeVisible();
        expect(getBooksForDisplay).not.toHaveBeenCalled();
        expect(LibraryResults).not.toHaveBeenCalled();
    });

    it("利用枠不足でもすべての読書記録を画面に渡す", async () => {
        vi.mocked(getBooksForDisplay).mockResolvedValue({ status: "rate_limited" });
        const page = await loadPage({ tab: "finished" });
        await act(async () => {
            render(page);
        });
        await waitFor(() =>
            expect(vi.mocked(LibraryResults).mock.calls[0][0]).toMatchObject({
                items: items.map((item) => ({ ...item, book: null })),
                bookFetchStatus: "rate_limited",
            }),
        );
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

    it("書誌を待たず操作領域とSkeletonを返し、取得完了後に同じ記録件数で描画する", async () => {
        const { promise, resolve } = Promise.withResolvers<GetBooksForDisplayResult>();
        vi.mocked(getBooksForDisplay).mockReturnValueOnce(promise);

        const page = await loadPage({ tab: "finished" });
        await act(async () => {
            render(page);
        });
        expect(screen.getByRole("heading", { name: "本棚" })).toBeVisible();
        expect(screen.getByRole("status", { name: "書誌情報を読み込み中" })).toBeVisible();
        expect(document.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
        expect(LibraryResults).not.toHaveBeenCalled();

        await act(async () => {
            resolve({ status: "completed", booksByVolumeId: new Map() });
        });
        await waitFor(() =>
            expect(
                screen.queryByRole("status", { name: "書誌情報を読み込み中" }),
            ).not.toBeInTheDocument(),
        );
        expect(LibraryResults).toHaveBeenCalled();
        expect(vi.mocked(LibraryResults).mock.calls.at(-1)?.[0].items).toHaveLength(2);
        expect(getBooksForDisplay).toHaveBeenCalledOnce();
    });

    it("記録0件では書誌取得もSkeleton表示も行わない", async () => {
        vi.mocked(getReadingRecords).mockResolvedValue({
            items: [],
            hasNextPage: false,
            hasRecordsInTab: false,
        });
        render(await loadPage());
        expect(getBooksForDisplay).not.toHaveBeenCalled();
        expect(
            screen.queryByRole("status", { name: "書誌情報を読み込み中" }),
        ).not.toBeInTheDocument();
        expect(vi.mocked(LibraryResults).mock.calls[0][0]).toMatchObject({
            items: [],
            bookFetchStatus: "completed",
        });
    });
});
