import Link from "next/link";
import { BookOpenIcon, ChevronLeftIcon, ChevronRightIcon, MailIcon, PlusIcon } from "lucide-react";
import { cn } from "cn";
import type { ReactNode } from "react";
import { InlineNotice } from "@/components/ui/inline-notice";
import { Skeleton } from "@/components/ui/skeleton";
import type { GetBooksForDisplayResult } from "@/features/books/services/get-books-for-display";
import type { GetReadingRecordsInput, LibraryItem } from "@/features/reading/types";
import { getLibraryHref } from "../library-params";
import { LibraryBookCover } from "./library-book-cover";
import { LibraryRefreshButton } from "./library-refresh-button";
import { LibrarySourceFilter } from "./library-source-filter";

type LibraryConditions = Omit<GetReadingRecordsInput, "userId">;
type LibraryResultsProps = LibraryConditions & {
    items: LibraryItem[];
    hasNextPage: boolean;
    hasRecordsInTab: boolean;
    bookFetchStatus: GetBooksForDisplayResult["status"];
};

const focusRing =
    "outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const pillStyle =
    "flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-full px-3 text-center text-sm font-bold whitespace-nowrap";
const pageLinkStyle = `inline-flex min-h-11 min-w-20 items-center justify-center gap-1 rounded-md px-3 text-sm ${focusRing}`;
const gridStyle =
    "grid grid-cols-2 gap-x-5 gap-y-8 py-3 min-[360px]:grid-cols-3 sm:grid-cols-4 sm:gap-x-8 sm:gap-y-10 lg:grid-cols-5";
const coverWidth = "mx-auto w-full max-w-40";

function LibraryTabs({ status, source }: Pick<LibraryConditions, "status" | "source">) {
    const tabs = [
        { status: "want_to_read", label: "読んでみる" },
        { status: "finished", label: "読み終わった" },
    ] as const;
    return (
        <nav aria-label="読書状態" className="flex w-full max-w-[19rem] rounded-full bg-muted p-1">
            {tabs.map((tab) =>
                status === tab.status ? (
                    // 同じタブの再選択による不要な書誌取得を防ぐ。
                    <span
                        key={tab.status}
                        aria-current="page"
                        className={cn(pillStyle, "bg-primary text-primary-foreground")}
                    >
                        {tab.label}
                    </span>
                ) : (
                    <Link
                        key={tab.status}
                        href={getLibraryHref(tab.status, source, 1)}
                        replace
                        prefetch={false}
                        className={cn(
                            pillStyle,
                            focusRing,
                            "hover:bg-background/60 motion-safe:transition-colors",
                        )}
                    >
                        {tab.label}
                    </Link>
                ),
            )}
        </nav>
    );
}

function LibraryBookNotice({
    items,
    bookFetchStatus,
}: Pick<LibraryResultsProps, "items" | "bookFetchStatus">) {
    const missing = items.filter((item) => item.book === null).length;
    if (bookFetchStatus === "completed" && missing === 0) return null;

    const heading =
        bookFetchStatus === "rate_limited"
            ? "書誌情報の取得上限に達しました"
            : bookFetchStatus === "quota_error" || missing === items.length
              ? "書誌情報を取得できませんでした"
              : "一部の書誌情報を取得できませんでした";

    return (
        <InlineNotice variant="warning" heading={heading} role="status">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p>
                    {bookFetchStatus === "rate_limited"
                        ? "少し時間をおいてから再取得してください。"
                        : "読書記録はそのまま確認できます。"}
                </p>
                <LibraryRefreshButton />
            </div>
        </InlineNotice>
    );
}

function LibraryEmpty({
    status,
    hasRecordsInTab,
}: Pick<LibraryResultsProps, "status" | "hasRecordsInTab">) {
    const filtered = hasRecordsInTab;
    const Icon = filtered ? MailIcon : BookOpenIcon;
    return (
        <div className="flex min-h-60 flex-col items-center justify-center gap-3 text-center">
            <Icon className="size-9 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">
                {filtered
                    ? "手紙からの出会いに該当する本がありません"
                    : status === "finished"
                      ? "読み終わった本はまだありません"
                      : "読んでみたい本はまだありません"}
            </p>
            {filtered ? (
                <Link
                    href={getLibraryHref(status, "all", 1)}
                    replace
                    prefetch={false}
                    className={cn(
                        "inline-flex min-h-11 items-center rounded-md px-3 text-primary underline-offset-4 hover:underline",
                        focusRing,
                    )}
                >
                    絞り込みを解除する
                </Link>
            ) : status === "finished" ? (
                <p className="text-sm text-muted-foreground">
                    ＋から読み終わった本を登録できます。
                </p>
            ) : (
                <p className="text-sm text-muted-foreground">
                    手紙から出会った本がここに並びます。
                </p>
            )}
        </div>
    );
}

function LibraryPagination({
    status,
    source,
    page,
    hasNextPage,
}: Pick<LibraryResultsProps, "status" | "source" | "page" | "hasNextPage">) {
    if (page === 1 && !hasNextPage) return null;
    return (
        <nav aria-label="本棚のページ" className="flex items-center justify-center gap-3">
            {page > 1 ? (
                <Link
                    href={getLibraryHref(status, source, page - 1)}
                    prefetch={false}
                    className={cn(pageLinkStyle, "text-primary hover:bg-muted")}
                >
                    <ChevronLeftIcon className="size-4" aria-hidden="true" />
                    前へ
                </Link>
            ) : (
                <span aria-disabled="true" className={cn(pageLinkStyle, "text-muted-foreground")}>
                    <ChevronLeftIcon className="size-4" aria-hidden="true" />
                    前へ
                </span>
            )}
            <span aria-current="page" className="min-w-8 text-center text-sm tabular-nums">
                {page}
                <span className="sr-only">ページ</span>
            </span>
            {hasNextPage ? (
                <Link
                    href={getLibraryHref(status, source, page + 1)}
                    prefetch={false}
                    className={cn(pageLinkStyle, "text-primary hover:bg-muted")}
                >
                    次へ
                    <ChevronRightIcon className="size-4" aria-hidden="true" />
                </Link>
            ) : (
                <span aria-disabled="true" className={cn(pageLinkStyle, "text-muted-foreground")}>
                    次へ
                    <ChevronRightIcon className="size-4" aria-hidden="true" />
                </span>
            )}
        </nav>
    );
}

/** 操作領域を取得結果から分離し、書誌取得中も表示する。 */
export function LibraryScreen({
    status,
    source,
    children,
}: Pick<LibraryConditions, "status" | "source"> & { children: ReactNode }) {
    return (
        <section className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-6 px-4 pt-8 pb-36 sm:px-8 sm:pt-10">
            <h1 className="font-heading text-[2rem] leading-tight">本棚</h1>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <LibraryTabs status={status} source={source} />
                <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <LibrarySourceFilter status={status} source={source} />
                    {/* タブ切り替え時もフィルターの位置を維持する。 */}
                    <span className="flex size-11 shrink-0">
                        {status === "finished" && (
                            <Link
                                href="/books/search"
                                prefetch={false}
                                aria-label="読み終わった本を追加する"
                                className={cn(
                                    "flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-primary-hover motion-safe:transition-colors",
                                    focusRing,
                                )}
                            >
                                <PlusIcon aria-hidden="true" className="size-6 stroke-[1.5]" />
                            </Link>
                        )}
                    </span>
                </div>
            </div>
            {children}
        </section>
    );
}

/** DBで取得済みの記録件数に合わせ、表紙と同じ枠で読み込み状態を示す。 */
export function LibraryGridSkeleton({ count }: { count: number }) {
    return (
        <div role="status" aria-label="書誌情報を読み込み中">
            <div className={gridStyle} aria-hidden="true">
                {Array.from({ length: count }, (_, index) => (
                    <Skeleton key={index} className={cn(coverWidth, "aspect-2/3")} />
                ))}
            </div>
        </div>
    );
}

export function LibraryResults(props: LibraryResultsProps) {
    const { status, items } = props;
    return (
        <>
            <LibraryBookNotice items={items} bookFetchStatus={props.bookFetchStatus} />
            {items.length === 0 ? (
                <LibraryEmpty status={status} hasRecordsInTab={props.hasRecordsInTab} />
            ) : (
                <ul className={gridStyle}>
                    {items.map((item, index) => (
                        <li key={item.recordId} className="min-w-0">
                            {/* 書誌が取れない場合も、本人の記録IDで詳細へ遷移できる。 */}
                            <Link
                                href={`/library/${item.recordId}`}
                                prefetch={false}
                                aria-label={`${item.book?.title ?? `書誌情報未取得の本 ${index + 1}`}の読書記録を見る${item.hasSourceLetter ? "、手紙をきっかけに出会った本" : ""}`}
                                className={cn(
                                    coverWidth,
                                    "block rounded-sm motion-safe:transition-transform motion-safe:hover:-translate-y-0.5",
                                    focusRing,
                                )}
                            >
                                <LibraryBookCover
                                    book={item.book}
                                    hasSourceLetter={item.hasSourceLetter}
                                />
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
            <LibraryPagination {...props} />
        </>
    );
}
