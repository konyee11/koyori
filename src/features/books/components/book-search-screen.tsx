"use client";

import { useState } from "react";
import { BookSearchForm } from "@/features/books/components/book-search-form";
import { useBookSearch } from "@/features/books/hooks/use-book-search";
import { BookSearchResults } from "@/features/books/components/book-search-results.tsx";
import { InlineLoading } from "@/components/ui/inline-loading.tsx";
import { ErrorState } from "@/components/ui/error-state.tsx";
import { Button } from "@/components/ui/button";
import { InlineNotice } from "@/components/ui/inline-notice.tsx";

/**
 * 読了本の検索・選択・登録画面を統括する。
 */
export function BookSearchScreen() {
    const [inputQuery, setInputQuery] = useState("");
    const { items, nextStartIndex, status, error, search, loadMore, retry, isRetryBlocked } =
        useBookSearch();

    return (
        <div>
            <h1>読了本を登録する</h1>

            <BookSearchForm
                query={inputQuery}
                onQueryChange={setInputQuery}
                onSearch={search}
                isSearching={status === "searching"}
                isRetryBlocked={isRetryBlocked}
            />

            {status === "idle" && <p>読了した本を検索してください</p>}

            {status === "searching" && (
                <InlineLoading role="status" label="書籍を検索しています..." />
            )}

            {status === "searchError" && (
                <ErrorState heading="書籍を検索できませんでした" description={error}>
                    <Button onClick={retry} disabled={isRetryBlocked}>
                        もう一度試す
                    </Button>
                </ErrorState>
            )}

            {(status === "success" || status === "loadingMore" || status === "loadMoreError") &&
                items.length > 0 && <BookSearchResults items={items} />}

            {status === "success" && items.length === 0 && nextStartIndex === null && (
                <>
                    <p>該当する本が見つかりませんでした</p>
                    <p>書名や著者名を変えて、もう一度検索してください</p>
                </>
            )}

            {status === "success" && items.length === 0 && nextStartIndex !== null && (
                <p>表示できる本がありませんでした</p>
            )}

            {status === "success" && nextStartIndex !== null && (
                <Button onClick={loadMore} disabled={isRetryBlocked}>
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

            {/* 後続TASKで書誌詳細・選択パネルを接続する */}
        </div>
    );
}
