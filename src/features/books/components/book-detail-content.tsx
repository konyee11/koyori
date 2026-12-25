import type { ReactNode } from "react";
import { cn } from "cn";
import type { BookDetail } from "@/features/books/types";
import { BookCover } from "@/features/books/components/book-cover.tsx";

type BookDetailContentProps = {
    detail: BookDetail;
    variant?: "dialog" | "page";
    afterMetadata?: ReactNode;
};

// 表紙と書誌の横並びを優先し、書誌の表示幅が足りない場合は縦並びへ折り返す。
export const BOOK_DETAIL_PAGE_HEADER_CLASS = "flex min-w-0 flex-wrap items-start gap-4 sm:gap-8";
export const BOOK_DETAIL_PAGE_COVER_CLASS = "w-28 max-w-full sm:w-[9.5rem]";
export const BOOK_DETAIL_PAGE_METADATA_CLASS = "flex min-w-0 flex-[1_1_12rem] flex-col gap-2";

/** 検索モーダルと読書記録詳細で書誌の表示規則を共有する。 */
export function BookDetailContent({
    detail,
    variant = "dialog",
    afterMetadata,
}: BookDetailContentProps) {
    const isPage = variant === "page";
    // ページでは書名を主見出しにし、既存モーダルの見出し階層は維持する。
    const Title = isPage ? "h1" : "h3";
    const SectionHeading = isPage ? "h2" : "h3";
    return (
        <div className={cn("flex min-w-0 flex-col gap-4 wrap-anywhere", isPage && "gap-8")}>
            <div
                className={
                    isPage
                        ? BOOK_DETAIL_PAGE_HEADER_CLASS
                        : "flex flex-col items-start gap-4 sm:flex-row"
                }
            >
                <BookCover
                    thumbnailUrl={detail.thumbnailUrl}
                    className={isPage ? BOOK_DETAIL_PAGE_COVER_CLASS : undefined}
                />

                <div
                    className={
                        isPage
                            ? BOOK_DETAIL_PAGE_METADATA_CLASS
                            : "flex min-w-0 flex-1 flex-col gap-2"
                    }
                >
                    <Title
                        className={cn(
                            "font-heading text-(length:--text-heading) leading-(--leading-heading)",
                            isPage && "text-xl leading-tight sm:text-[2rem]",
                        )}
                    >
                        {detail.title}
                    </Title>
                    <p className={cn(isPage && "text-muted-foreground sm:text-lg")}>
                        {detail.authors.length > 0 ? detail.authors.join("、") : "著者不明"}
                    </p>

                    {(detail.publisher ||
                        detail.publishedDate ||
                        detail.isbn13 ||
                        detail.isbn10) && (
                        <dl
                            className={cn(
                                "grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1",
                                isPage && "text-sm",
                            )}
                        >
                            {detail.publisher && (
                                <>
                                    <dt className="text-muted-foreground">出版社</dt>
                                    <dd>{detail.publisher}</dd>
                                </>
                            )}
                            {detail.publishedDate && (
                                <>
                                    <dt className="text-muted-foreground">刊行日</dt>
                                    <dd>{detail.publishedDate}</dd>
                                </>
                            )}
                            {detail.isbn13 && (
                                <>
                                    <dt className="text-muted-foreground">ISBN-13</dt>
                                    <dd>{detail.isbn13}</dd>
                                </>
                            )}
                            {detail.isbn10 && (
                                <>
                                    <dt className="text-muted-foreground">ISBN-10</dt>
                                    <dd>{detail.isbn10}</dd>
                                </>
                            )}
                        </dl>
                    )}
                    {afterMetadata}
                </div>
            </div>

            {detail.descriptionText && (
                <section
                    className={cn(
                        "flex flex-col gap-2 border-t border-border pt-4",
                        isPage && "gap-3 pt-6",
                    )}
                >
                    <SectionHeading className={cn("font-medium", isPage && "font-heading text-xl")}>
                        内容紹介
                    </SectionHeading>
                    <p className={cn("whitespace-pre-line", isPage && "leading-relaxed")}>
                        {detail.descriptionText}
                    </p>
                </section>
            )}
        </div>
    );
}
