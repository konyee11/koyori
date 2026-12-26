import type { BookSearchEntry } from "@/features/books/types";
import { BookCover } from "@/features/books/components/book-cover.tsx";
import { BookDetailDialog } from "@/features/books/components/book-detail-dialog.tsx";
import { CheckIcon, ChevronRightIcon, CircleIcon, CircleCheckIcon } from "lucide-react";
import { GuardedLink } from "@/components/ui/guarded-link";
import { cn } from "cn";

type BookSearchResultItemProps = {
    item: BookSearchEntry;
    selected: boolean;
    selectionDisabled: boolean;
    isUnconfirmed?: boolean;
    onToggle: () => void;
    showReadingRecordLink?: boolean;
};

/**
 * 検索結果に含まれる書籍1冊分の情報を表示する。
 */
export function BookSearchResultItem({
    item,
    selected,
    selectionDisabled,
    isUnconfirmed = false,
    onToggle,
    showReadingRecordLink = true,
}: BookSearchResultItemProps) {
    const isRegistered = item.readingRecordId !== null;

    const rowClassName =
        "flex min-w-0 flex-1 items-center gap-2 rounded-md border p-2 text-left sm:gap-3 sm:p-3";

    // 書誌情報は未登録・登録済みの両方で共通化する。
    const content = (
        <>
            {selected || isRegistered ? (
                <CircleCheckIcon aria-hidden="true" className="size-5 shrink-0 text-primary" />
            ) : (
                <CircleIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
            )}

            <BookCover thumbnailUrl={item.thumbnailUrl} />

            <span className="flex min-w-0 flex-1 flex-col gap-1 wrap-anywhere">
                <span className="font-medium leading-(--leading-body)">{item.title}</span>

                <span className="text-(length:--text-small) text-muted-foreground">
                    {item.authors.length > 0 ? item.authors.join("、") : "著者不明"}
                </span>

                {(item.publisher || item.publishedDate) && (
                    <span className="flex flex-wrap gap-x-2 text-(length:--text-caption) text-muted-foreground">
                        {item.publisher && <span>{item.publisher}</span>}
                        {item.publishedDate && <span>{item.publishedDate}</span>}
                    </span>
                )}

                {isUnconfirmed && (
                    <span className="text-(length:--text-caption) text-warning">
                        登録状況を確認できませんでした。
                    </span>
                )}

                {isRegistered &&
                    (showReadingRecordLink ? (
                        <GuardedLink
                            href={`/library/${item.readingRecordId}`}
                            prefetch={false}
                            aria-label={`${item.readingStatus === "finished" ? "読み終わった" : "読んでみる"}（登録済み）：${item.title}の読書記録を見る`}
                            className="inline-flex min-h-6 w-fit max-w-full items-center gap-1 rounded-sm text-(length:--text-caption) text-primary outline-hidden underline-offset-2 hover:underline focus-visible:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                        >
                            <CheckIcon aria-hidden="true" className="size-3 shrink-0" />
                            {item.readingStatus === "finished" ? "読み終わった" : "読んでみる"}
                            <ChevronRightIcon aria-hidden="true" className="size-3 shrink-0" />
                        </GuardedLink>
                    ) : (
                        <span
                            aria-label={`${item.readingStatus === "finished" ? "読み終わった" : "読んでみる"}（登録済み）`}
                            className="inline-flex min-h-6 w-fit max-w-full items-center gap-1 rounded-sm text-(length:--text-caption) text-primary"
                        >
                            <CheckIcon aria-hidden="true" className="size-3 shrink-0" />
                            {item.readingStatus === "finished" ? "読み終わった" : "読んでみる"}
                        </span>
                    ))}
            </span>
        </>
    );

    return (
        <li className="flex min-w-0 items-center gap-2 py-2 sm:gap-3">
            {isRegistered ? (
                // リンクをボタンに入れ子にせず、登録済みの行は選択不可にする。
                <div className={cn(rowClassName, "border-transparent")}>{content}</div>
            ) : (
                <button
                    type="button"
                    onClick={onToggle}
                    aria-pressed={selected}
                    disabled={selectionDisabled}
                    className={cn(
                        rowClassName,
                        "outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                        "motion-safe:transition-colors motion-safe:duration-(--motion-fast)",
                        "disabled:cursor-not-allowed",
                        selected ? "border-primary bg-muted" : "border-transparent",
                        !selectionDisabled && !selected && "cursor-pointer hover:bg-muted/50",
                        selectionDisabled && "text-disabled-foreground",
                    )}
                >
                    {content}
                </button>
            )}

            <BookDetailDialog volumeId={item.googleVolumeId} />
        </li>
    );
}
