"use client";

import { useEffect, useRef, useState } from "react";
import { fetchBookSearch } from "@/features/books/client-api.ts";
import { BookApiError, getRetryDelaySeconds } from "@/features/books/client-errors.ts";
import type { BookSearchEntry, ReadingRecordUpdate } from "@/features/books/types.ts";

type SearchState =
    | { status: "idle" | "searching" | "loadingMore" | "success"; error: null }
    | { status: "searchError" | "loadMoreError"; error: string };

type SearchRequest =
    { kind: "search"; query: string } | { kind: "loadMore"; query: string; startIndex: number };

/** 検索語と取得位置を管理し、その時点で有効な応答だけを画面に届ける。 */
export function useBookSearch(onPageReceived: (items: BookSearchEntry[]) => void) {
    const [items, setItems] = useState<BookSearchEntry[]>([]);
    const [submittedQuery, setSubmittedQuery] = useState("");
    const [nextStartIndex, setNextStartIndex] = useState<number | null>(null);
    const [{ status, error }, setState] = useState<SearchState>({ status: "idle", error: null });
    const [isRetryBlocked, setIsRetryBlocked] = useState(false);

    // stateは表示の更新に使い、refは再描画前の連続操作もその場で制御する。
    const controllerRef = useRef<AbortController | null>(null);
    const retryTimerRef = useRef<number | null>(null);

    // abortで不要な通信を止め、応答処理がすでに進んでいる場合も世代の照合で破棄する。
    const requestGenerationRef = useRef(0);

    useEffect(() => {
        return () => {
            requestGenerationRef.current += 1;
            controllerRef.current?.abort();
            controllerRef.current = null;
            if (retryTimerRef.current !== null) {
                window.clearTimeout(retryTimerRef.current);
                retryTimerRef.current = null;
            }
        };
    }, []);

    function search(query: string) {
        return requestPage({ kind: "search", query });
    }

    async function loadMore(): Promise<void> {
        if (nextStartIndex === null || controllerRef.current !== null) return;
        await requestPage({ kind: "loadMore", query: submittedQuery, startIndex: nextStartIndex });
    }

    async function requestPage(request: SearchRequest): Promise<void> {
        if (retryTimerRef.current !== null) return;

        const isNewSearch = request.kind === "search";
        if (isNewSearch) {
            controllerRef.current?.abort();
            setSubmittedQuery(request.query);
            setItems([]);
            setNextStartIndex(null);
        }

        const controller = new AbortController();
        controllerRef.current = controller;
        const generation = ++requestGenerationRef.current;
        setState({ status: isNewSearch ? "searching" : "loadingMore", error: null });

        try {
            const page = await fetchBookSearch(
                request.query,
                request.kind === "search" ? 0 : request.startIndex,
                controller.signal,
            );
            if (generation !== requestGenerationRef.current) return;

            // 重複書籍は表示順を保って最新情報に更新する。取得位置は表示件数に依存させない。
            setItems((previous) => {
                const byVolumeId = new Map(
                    (isNewSearch ? [] : previous).map((book) => [book.googleVolumeId, book]),
                );
                for (const book of page.items) byVolumeId.set(book.googleVolumeId, book);
                return [...byVolumeId.values()];
            });
            setNextStartIndex(page.nextStartIndex);
            setState({ status: "success", error: null });
            onPageReceived(page.items);
        } catch (error) {
            if (controller.signal.aborted || generation !== requestGenerationRef.current) return;

            if (error instanceof BookApiError) startRetryCooldown(getRetryDelaySeconds(error));

            // 追加ページの取得に失敗しても、取得済み結果と再試行に使う位置は維持する。
            setState({
                status: isNewSearch ? "searchError" : "loadMoreError",
                error:
                    error instanceof BookApiError
                        ? error.message
                        : "通信状況を確認して、もう一度お試しください。",
            });
        } finally {
            // 古い通信の終了処理で、新しく開始した通信のControllerを解放しない。
            if (controllerRef.current === controller) controllerRef.current = null;
        }
    }

    async function retry(): Promise<void> {
        if (status === "searchError") {
            await search(submittedQuery);
        } else if (status === "loadMoreError") {
            await loadMore();
        }
    }

    function startRetryCooldown(seconds: number): void {
        if (seconds === 0) return;

        setIsRetryBlocked(true);
        retryTimerRef.current = window.setTimeout(() => {
            retryTimerRef.current = null;
            setIsRetryBlocked(false);
        }, seconds * 1000);
    }

    function applyReadingRecordUpdates(updates: ReadingRecordUpdate[]): void {
        if (updates.length === 0) return;

        const updatesByVolumeId = new Map(
            updates.map(({ volumeId, ...record }) => [volumeId, record]),
        );
        setItems((previous) =>
            previous.map((item) => {
                const record = updatesByVolumeId.get(item.googleVolumeId);
                return record ? { ...item, ...record } : item;
            }),
        );
    }

    return {
        items,
        nextStartIndex,
        status,
        error,
        search,
        loadMore,
        retry,
        applyReadingRecordUpdates,
        isRetryBlocked,
    };
}
