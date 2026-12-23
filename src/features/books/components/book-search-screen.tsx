"use client";

import { useEffect, useState } from "react";
import { BookSearchForm } from "@/features/books/components/book-search-form";
import { useBookSearch } from "@/features/books/hooks/use-book-search";
import { BookSearchResults } from "@/features/books/components/book-search-results.tsx";
import { InlineLoading } from "@/components/ui/inline-loading.tsx";
import { ErrorState } from "@/components/ui/error-state.tsx";
import { Button } from "@/components/ui/button";
import { InlineNotice } from "@/components/ui/inline-notice.tsx";
import { useBookSelection } from "@/features/books/hooks/use-book-selection.ts";
import { BookSelectionPanel } from "@/features/books/components/book-selection-panel.tsx";
import { useNavigationGuard } from "@/components/providers/navigation-guard-provider.tsx";

/**
 * 読了本の検索・選択・登録画面を統括する。
 */
export function BookSearchScreen() {
    const [inputQuery, setInputQuery] = useState("");
    const { items, nextStartIndex, status, error, search, loadMore, retry, isRetryBlocked } =
        useBookSearch();

    const { selectedBooks, toggleSelection, removeSelection, clearSelection, isSelected } =
        useBookSelection();

    const { setIsBlocked } = useNavigationGuard();

    useEffect(() => {
        // 未登録の選択がある場合は離脱確認を有効にする
        setIsBlocked(selectedBooks.length > 0);

        // 画面離脱時や再同期前に離脱制御状態を解除する
        return () => {
            setIsBlocked(false);
        };
    }, [selectedBooks.length, setIsBlocked]);

    return (
        <div className="book-search-screen mx-auto flex w-full min-w-0 max-w-(--container-reading) flex-1 flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-6 sm:py-10">
            <h1 className="font-heading text-(length:--text-page-title-mobile) leading-(--leading-heading) tracking-(--tracking-heading) sm:text-(length:--text-page-title)">
                読了本を登録する
            </h1>

            <BookSearchForm
                query={inputQuery}
                onQueryChange={setInputQuery}
                onSearch={search}
                isSearching={status === "searching"}
                isRetryBlocked={isRetryBlocked}
            />

            {status === "idle" && (
                <p className="py-8 text-center text-muted-foreground">
                    読了した本を検索してください
                </p>
            )}

            {status === "searching" && (
                <InlineLoading role="status" label="書籍を検索しています..." />
            )}

            {status === "searchError" && (
                <ErrorState
                    className="mx-auto"
                    heading="書籍を検索できませんでした"
                    description={error}
                >
                    <Button onClick={retry} disabled={isRetryBlocked}>
                        もう一度試す
                    </Button>
                </ErrorState>
            )}

            {(status === "success" || status === "loadingMore" || status === "loadMoreError") &&
                items.length > 0 && (
                    <BookSearchResults
                        items={items}
                        isSelected={isSelected}
                        onToggle={toggleSelection}
                        isSelectionFull={selectedBooks.length >= 10}
                    />
                )}

            {status === "success" && items.length === 0 && nextStartIndex === null && (
                <div className="flex flex-col gap-2 py-8 text-center">
                    <p>該当する本が見つかりませんでした</p>
                    <p className="text-(length:--text-small) text-muted-foreground">
                        書名や著者名を変えて、もう一度検索してください
                    </p>
                </div>
            )}

            {status === "success" && items.length === 0 && nextStartIndex !== null && (
                <p className="py-8 text-center text-muted-foreground">
                    表示できる本がありませんでした
                </p>
            )}

            {status === "success" && nextStartIndex !== null && (
                <Button
                    className="self-center"
                    variant="outline"
                    onClick={loadMore}
                    disabled={isRetryBlocked}
                >
                    もっと見る
                </Button>
            )}

            {status === "loadingMore" && (
                <InlineLoading role="status" label="書籍を追加取得しています..." />
            )}

            {status === "loadMoreError" && (
                <InlineNotice variant="error" heading="追加取得できませんでした">
                    {error}
                    <Button onClick={retry} disabled={isRetryBlocked}>
                        もう一度試す
                    </Button>
                </InlineNotice>
            )}

            <BookSelectionPanel
                selectedBooks={selectedBooks}
                onRemove={removeSelection}
                onClear={clearSelection}
            />
        </div>
    );
}
