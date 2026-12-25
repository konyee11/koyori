import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LibraryItem } from "@/features/reading/types";
import { LibraryGridSkeleton, LibraryResults, LibraryScreen } from "./library-screen";

const { refresh, replace } = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, replace }) }));
vi.mock("next/link", () => ({
    default: ({
        prefetch,
        replace,
        ...props
    }: ComponentProps<"a"> & { prefetch?: boolean; replace?: boolean }) => (
        <a {...props} data-prefetch={String(prefetch)} data-replace={String(replace)} />
    ),
}));

const book: LibraryItem["book"] = {
    googleVolumeId: "volume-1",
    title: "紙縒りの朝",
    authors: ["著者"],
    publisher: null,
    publishedDate: null,
    thumbnailUrl: null,
    isbn10: null,
    isbn13: null,
    descriptionText: null,
};
const items: LibraryItem[] = [
    {
        recordId: "record-1",
        googleVolumeId: "volume-1",
        status: "finished",
        finishedAt: null,
        hasSourceLetter: true,
        book,
    },
    {
        recordId: "record-2",
        googleVolumeId: "volume-2",
        status: "finished",
        finishedAt: null,
        hasSourceLetter: false,
        book: null,
    },
];

function FullLibrary(props: ComponentProps<typeof LibraryResults>) {
    return (
        <LibraryScreen status={props.status} source={props.source}>
            <LibraryResults {...props} />
        </LibraryScreen>
    );
}

function show(overrides: Partial<ComponentProps<typeof LibraryResults>> = {}) {
    return render(
        <FullLibrary
            status="finished"
            source="all"
            page={1}
            items={items}
            hasRecordsInTab
            hasNextPage={false}
            bookFetchStatus="completed"
            {...overrides}
        />,
    );
}

describe("本棚画面", () => {
    beforeEach(() => vi.clearAllMocks());

    it("書誌が欠けても記録への導線と推薦元マークを維持する", () => {
        const { container } = show();
        const known = screen.getByRole("link", { name: /紙縒りの朝.*手紙/ });
        const unknown = screen.getByRole("link", { name: /書誌情報未取得の本 2/ });
        expect(known).toHaveAttribute("href", "/library/record-1");
        expect(unknown).toHaveAttribute("href", "/library/record-2");
        expect(known).toHaveAttribute("data-prefetch", "false");
        expect(unknown).toHaveAttribute("data-prefetch", "false");
        expect(container.querySelectorAll('[data-slot="source-letter-mark"]')).toHaveLength(1);
        expect(screen.getByText("一部の書誌情報を取得できませんでした")).toBeVisible();
        expect(screen.getByText("紙縒りの朝")).toBeVisible();
    });

    it("表紙の取得失敗時も装丁風の代替表紙と推薦元マークを表示する", () => {
        const { container } = show({
            items: [
                { ...items[0], book: { ...book, thumbnailUrl: "https://example.com/book.jpg" } },
            ],
        });
        const image = container.querySelector("img");
        expect(image).not.toBeNull();
        fireEvent.error(image!);
        expect(screen.getByText("紙縒りの朝")).toBeVisible();
        expect(screen.getByText("著者")).toBeVisible();
        expect(container.querySelector('[data-slot="source-letter-mark"]')).not.toBeNull();
    });

    it("タブ・フィルター変更で他の条件を維持し、1ページ目に置換する", () => {
        show({ source: "letter", page: 2, hasNextPage: true, items: [items[0]] });
        expect(screen.getByText("読み終わった")).toHaveAttribute("aria-current", "page");
        expect(screen.queryByRole("link", { name: "読み終わった" })).not.toBeInTheDocument();
        const tab = screen.getByRole("link", { name: "読んでみる" });
        expect(tab).toHaveAttribute("href", "/library?tab=want-to-read&source=letter&page=1");
        expect(tab).toHaveAttribute("data-replace", "true");
        const filter = screen.getByRole("button", { name: "手紙からの出会い" });
        expect(filter).toHaveAttribute("aria-pressed", "true");
        fireEvent.click(filter);
        expect(replace).toHaveBeenCalledExactlyOnceWith("/library?tab=finished&source=all&page=1");
        expect(screen.getByRole("link", { name: "前へ" })).toHaveAttribute(
            "href",
            "/library?tab=finished&source=letter&page=1",
        );
        expect(screen.getByRole("link", { name: "次へ" })).toHaveAttribute(
            "href",
            "/library?tab=finished&source=letter&page=3",
        );
    });

    it("絞り込みOFFからONへ切り替える際もタブを維持して1ページ目へ戻す", () => {
        show({ status: "want_to_read", page: 3, source: "all" });
        const filter = screen.getByRole("button", { name: "手紙からの出会い" });
        expect(filter).toHaveAttribute("aria-pressed", "false");
        fireEvent.click(filter);
        expect(replace).toHaveBeenCalledExactlyOnceWith(
            "/library?tab=want-to-read&source=letter&page=1",
        );
    });

    it("読了タブにだけ登録導線を出し、空と絞り込み該当なしを区別する", () => {
        const { rerender } = show({ items: [], hasRecordsInTab: false });
        expect(screen.getByRole("link", { name: "読み終わった本を追加する" })).toHaveAttribute(
            "href",
            "/books/search",
        );
        expect(screen.getByText("読み終わった本はまだありません")).toBeVisible();
        rerender(
            <FullLibrary
                status="want_to_read"
                source="letter"
                page={1}
                items={[]}
                hasRecordsInTab
                hasNextPage={false}
                bookFetchStatus="completed"
            />,
        );
        expect(
            screen.queryByRole("link", { name: "読み終わった本を追加する" }),
        ).not.toBeInTheDocument();
        expect(screen.getByText("手紙からの出会いに該当する本がありません")).toBeVisible();
        expect(screen.getByRole("link", { name: "絞り込みを解除する" })).toHaveAttribute(
            "href",
            "/library?tab=want-to-read&source=all&page=1",
        );
    });

    it("読み込み中は実際の記録件数分だけSkeletonを表示し、操作領域を維持する", () => {
        const { container } = render(
            <LibraryScreen status="finished" source="letter">
                <LibraryGridSkeleton count={2} />
            </LibraryScreen>,
        );
        expect(screen.getByRole("heading", { name: "本棚" })).toBeVisible();
        expect(screen.getByRole("button", { name: "手紙からの出会い" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
        expect(screen.getByRole("link", { name: "読み終わった本を追加する" })).toBeVisible();
        expect(screen.getByRole("status", { name: "書誌情報を読み込み中" })).toBeVisible();
        expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
        expect(screen.queryByText("読み終わった本はまだありません")).not.toBeInTheDocument();
        expect(screen.queryByRole("link", { name: /読書記録を見る/ })).not.toBeInTheDocument();
    });

    it.each([
        ["rate_limited", "書誌情報の取得上限に達しました"],
        ["quota_error", "書誌情報を取得できませんでした"],
        ["completed", "書誌情報を取得できませんでした"],
    ] as const)("取得失敗 %s でも記録と再取得操作を表示する", (bookFetchStatus, heading) => {
        show({ items: [items[1]], bookFetchStatus });
        expect(screen.getByText(heading)).toBeVisible();
        expect(screen.getByRole("link", { name: /書誌情報未取得の本/ })).toBeVisible();
        fireEvent.click(screen.getByRole("button", { name: "再取得" }));
        expect(refresh).toHaveBeenCalledOnce();
    });
});
