"use client";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { XIcon } from "lucide-react";
import { type SubmitEvent } from "react";

type BookSearchFormProps = {
    query: string;
    onQueryChange: (query: string) => void;
    onSearch: (query: string) => void;
    isSearching: boolean;
    isRetryBlocked: boolean;
};

export function BookSearchForm({
    query,
    onQueryChange,
    onSearch,
    isSearching,
    isRetryBlocked,
}: BookSearchFormProps) {
    // フォーム送信を受け付け、検証済みの検索語を親へ通知する。
    function handleFormSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        // 検索中の二重送信を防ぐ。
        if (isSearching || isRetryBlocked) return;

        // 入力値の前後の空白を除去する。
        const input = query.trim();

        // 空文字・空白のみの場合は検索しない。
        if (!input) return;

        // 検索処理を親コンポーネントへ委譲する。
        onSearch(input);
    }

    // 2. 検索フォームのレンダリング
    return (
        <form onSubmit={handleFormSubmit}>
            <Input
                value={query}
                onChange={(event) => {
                    onQueryChange(event.target.value);
                }}
                // Enterキー入力がIME変換中であればフォーム送信をしない
                onKeyDown={(event) => {
                    if (event.key === "Enter" && event.nativeEvent.isComposing) {
                        event.preventDefault();
                    }
                }}
                placeholder="書名・著者名・ISBN"
                aria-label="書籍の検索語"
            />
            {query.length > 0 && (
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="検索語をクリア"
                    onClick={() => onQueryChange("")}
                >
                    <XIcon />
                </Button>
            )}
            <Button
                type="submit"
                loading={isSearching}
                loadingLabel="検索中..."
                disabled={!query.trim() || isRetryBlocked}
            >
                検索
            </Button>
        </form>
    );
}
