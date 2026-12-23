import type { BookDetail } from "@/features/books/types";
import { BookCover } from "@/features/books/components/book-cover.tsx";

type BookDetailContentProps = {
    detail: BookDetail;
};

export function BookDetailContent({ detail }: BookDetailContentProps) {
    return (
        <div className="flex min-w-0 flex-col gap-4 wrap-anywhere">
            <div className="flex flex-col items-start gap-4 sm:flex-row">
                <BookCover thumbnailUrl={detail.thumbnailUrl} />

                <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <h3 className="font-heading text-(length:--text-heading) leading-(--leading-heading)">
                        {detail.title}
                    </h3>
                    <p>{detail.authors.length > 0 ? detail.authors.join("、") : "著者不明"}</p>

                    {(detail.publisher ||
                        detail.publishedDate ||
                        detail.isbn13 ||
                        detail.isbn10) && (
                        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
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
                </div>
            </div>

            {detail.descriptionText && (
                <section className="flex flex-col gap-2 border-t border-border pt-4">
                    <h3 className="font-medium">内容紹介</h3>
                    <p className="whitespace-pre-line">{detail.descriptionText}</p>
                </section>
            )}
        </div>
    );
}
