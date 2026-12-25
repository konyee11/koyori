import type { ReactNode } from "react";
import { cn } from "cn";
import { InlineNotice } from "@/components/ui/inline-notice";
import { Skeleton } from "@/components/ui/skeleton";
import type { ReadingRecordSummary } from "@/features/reading/types";
import type { BookDetail } from "@/features/books/types";
import type { GetBooksForDisplayResult } from "@/features/books/services/get-books-for-display";
import {
    BOOK_DETAIL_PAGE_COVER_CLASS,
    BOOK_DETAIL_PAGE_HEADER_CLASS,
    BOOK_DETAIL_PAGE_METADATA_CLASS,
    BookDetailContent,
} from "@/features/books/components/book-detail-content";
import { BookCover } from "@/features/books/components/book-cover";
import { LibraryRefreshButton } from "./library-refresh-button";
import { LibraryReturnLink } from "./library-return-link";

type ReadingRecordDetailScreenProps = {
    readingRecord: ReadingRecordSummary;
    book: BookDetail | null;
    bookFetchStatus: GetBooksForDisplayResult["status"];
};

export function ReadingRecordDetailLayout({
    readingRecord,
    children,
}: {
    readingRecord: ReadingRecordSummary;
    children: ReactNode;
}) {
    return (
        <section className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-5 px-4 pt-5 pb-36 sm:gap-7 sm:px-8 sm:pt-8">
            <LibraryReturnLink status={readingRecord.status} />
            {children}
        </section>
    );
}

function ReadingStatus({ status }: Pick<ReadingRecordSummary, "status">) {
    // 現工程では状態の確認のみ。読了変更など未接続の操作をボタンとして表示しない。
    return (
        <p className="mt-2 w-fit rounded-full bg-muted px-3 py-1.5 text-sm text-foreground">
            {status === "want_to_read" ? "読んでみる" : "読み終わった"}
        </p>
    );
}

/** 認証とDB取得が済んだ読書状態は、書誌通信中にも表示する。 */
export function ReadingRecordDetailSkeleton({
    readingRecord,
}: {
    readingRecord: ReadingRecordSummary;
}) {
    return (
        <div className={BOOK_DETAIL_PAGE_HEADER_CLASS}>
            <Skeleton className={cn(BOOK_DETAIL_PAGE_COVER_CLASS, "aspect-2/3 shrink-0")} />
            <div className={BOOK_DETAIL_PAGE_METADATA_CLASS}>
                <div
                    role="status"
                    aria-label="書誌情報を読み込み中"
                    className="flex flex-col gap-3"
                >
                    <Skeleton className="h-8 w-4/5" />
                    <Skeleton className="h-5 w-1/2" />
                    <Skeleton className="h-4 w-2/3" />
                </div>
                <ReadingStatus status={readingRecord.status} />
            </div>
        </div>
    );
}

export function ReadingRecordDetailScreen({
    readingRecord,
    book,
    bookFetchStatus,
}: ReadingRecordDetailScreenProps) {
    const status = <ReadingStatus status={readingRecord.status} />;

    if (book) {
        return <BookDetailContent detail={book} variant="page" afterMetadata={status} />;
    }

    // 書誌だけが取得できなかった場合は、本人の記録を残して再取得を案内する。
    const rateLimited = bookFetchStatus === "rate_limited";
    return (
        <div className="flex min-w-0 flex-col gap-6">
            <div className={BOOK_DETAIL_PAGE_HEADER_CLASS}>
                <BookCover thumbnailUrl={null} className={BOOK_DETAIL_PAGE_COVER_CLASS} />
                <div className={BOOK_DETAIL_PAGE_METADATA_CLASS}>
                    <h1 className="font-heading text-xl leading-tight sm:text-[2rem]">
                        書誌情報未取得
                    </h1>
                    {status}
                </div>
            </div>
            <InlineNotice
                variant="warning"
                role="status"
                heading={
                    rateLimited
                        ? "書誌情報の取得上限に達しました"
                        : "書誌情報を取得できませんでした"
                }
            >
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <p>
                        {rateLimited
                            ? "少し時間をおいてから再取得してください。"
                            : "読書記録はそのまま確認できます。"}
                    </p>
                    <LibraryRefreshButton />
                </div>
            </InlineNotice>
        </div>
    );
}
