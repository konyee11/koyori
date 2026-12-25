"use client";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowRightIcon, SearchIcon, XIcon } from "lucide-react";
import { type SubmitEvent } from "react";

type BookSearchFormProps = {
    query: string;
    onQueryChange: (query: string) => void;
    onSearch: (query: string) => void;
    isSearching: boolean;
    isRetryBlocked: boolean;
    isSubmitting: boolean;
};

export function BookSearchForm({
    query,
    onQueryChange,
    onSearch,
    isSearching,
    isRetryBlocked,
    isSubmitting,
}: BookSearchFormProps) {
    // フォーム送信を受け付け、検証済みの検索語を親へ通知する。
    function handleFormSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        if (isSearching || isRetryBlocked || isSubmitting) return;

        const input = query.trim();
        if (!input) return;
        onSearch(input);
    }

    return (
        <form onSubmit={handleFormSubmit} className="flex min-w-0 items-center gap-2">
            <div className="relative min-w-0 flex-1">
                <SearchIcon
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                    className="rounded-full pr-12 pl-10"
                    value={query}
                    disabled={isSubmitting}
                    onChange={(event) => {
                        onQueryChange(event.target.value);
                    }}
                    onKeyDown={(event) => {
                        // compositionendが先に届く環境では、IME処理を示すキーコードも確認する。
                        const { isComposing, keyCode } = event.nativeEvent;
                        if (event.key === "Enter" && (isComposing || keyCode === 229)) {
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
                        className="absolute top-1/2 right-0 -translate-y-1/2 rounded-full"
                        aria-label="検索語をクリア"
                        disabled={isSubmitting}
                        onClick={() => onQueryChange("")}
                    >
                        <XIcon />
                    </Button>
                )}
            </div>
            <Button
                type="submit"
                size="icon"
                className="rounded-full"
                aria-label="検索"
                loading={isSearching}
                loadingLabel="検索中..."
                disabled={!query.trim() || isRetryBlocked || isSubmitting}
            >
                <ArrowRightIcon aria-hidden="true" />
            </Button>
        </form>
    );
}
