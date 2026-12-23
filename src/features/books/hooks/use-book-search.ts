"use client";

import { useEffect, useRef, useState } from "react";
import type { BookSearchResponse } from "@/features/books/types";
import { BookApiError } from "@/features/books/client-errors.ts";

type SearchStatus =
    "idle" | "searching" | "loadingMore" | "success" | "searchError" | "loadMoreError";

/**
 * 書籍検索に関する状態とAPI通信を管理するカスタムフック。
 *
 * 実行済みの検索語、検索結果、追加取得位置、
 * 通信状態、エラー情報および再試行の制限状態を保持する。
 *
 * 書籍の選択状態や登録処理は管理しない。
 */
export function useBookSearch() {
    const [items, setItems] = useState<BookSearchResponse["items"]>([]);
    const [submittedQuery, setSubmittedQuery] = useState("");
    const [nextStartIndex, setNextStartIndex] = useState<number | null>(null);
    const [status, setStatus] = useState<SearchStatus>("idle");
    const [error, setError] = useState<string | null>(null);

    // 実行中の通信を保持し、キャンセルや追加取得の重複防止に利用する。
    const controllerRef = useRef<AbortController | null>(null);

    // キャンセルだけでは防げない古い応答による状態の上書きを防ぐ。
    const requestGenerationRef = useRef(0);

    // UIに再試行制限を反映するための状態。
    const [isRetryBlocked, setIsRetryBlocked] = useState(false);

    // 再レンダリングを待たずに通信を制限し、タイマーの解除にも利用する。
    const retryTimerRef = useRef<number | null>(null);

    // アンマウント後に古い通信応答やタイマーが状態を更新しないようにする。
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

    // 新しい検索条件で取得位置と検索結果をリセットする。
    async function search(query: string): Promise<void> {
        // 制限中の操作では通信だけでなく既存の状態更新も行わない。
        if (retryTimerRef.current !== null) return;

        setSubmittedQuery(query);
        setItems([]);
        setNextStartIndex(null);
        setStatus("searching");
        setError(null);

        // 新しい検索を優先し、以前の通信をキャンセルする。
        controllerRef.current?.abort();

        const controller = new AbortController();

        controllerRef.current = controller;

        // 今回の通信を識別する世代番号を確定する。
        const generation = ++requestGenerationRef.current;

        try {
            const data = await fetchBooks(query, 0, controller.signal);

            // 通信開始後に新しい要求が発生していた場合は応答を破棄する。
            if (generation !== requestGenerationRef.current) return;

            setItems(data.items);
            setNextStartIndex(data.nextStartIndex);
            setStatus("success");
        } catch (error) {
            // キャンセルされた通信や古い失敗応答は画面に反映しない。
            if (controller.signal.aborted || generation !== requestGenerationRef.current) return;
            if (error instanceof BookApiError) {
                setError(error.message);

                // HTTPステータスに応じて連続リクエストを抑制する。
                const seconds = getRetryDelaySeconds(error);
                startRetryCooldown(seconds);
            } else {
                setError("書籍を検索できませんでした");
            }
            setStatus("searchError");
        } finally {
            // 新しい通信のControllerを誤って解放しないよう、参照同一性を確認する。
            if (controllerRef.current === controller) {
                controllerRef.current = null;
            }
        }
    }

    // 実行済みの検索条件で次のページを取得し、既存結果へ追記する。
    async function loadMore(): Promise<void> {
        // 制限中の操作では通信だけでなく既存の状態更新も行わない。
        if (retryTimerRef.current !== null) return;

        // 終端到達時や別の通信が実行中の場合は追加取得しない。
        if (
            nextStartIndex === null ||
            status === "searching" ||
            status === "loadingMore" ||
            controllerRef.current !== null
        ) {
            return;
        }

        setStatus("loadingMore");
        setError(null);

        const controller = new AbortController();

        controllerRef.current = controller;

        // 今回の通信を識別する世代番号を確定する。
        const generation = ++requestGenerationRef.current;

        try {
            const data = await fetchBooks(submittedQuery, nextStartIndex, controller.signal);

            // 通信開始後に新しい要求が発生していた場合は応答を破棄する。
            if (generation !== requestGenerationRef.current) return;

            // 表示上の重複をGoogle Volume IDで除外する。取得位置はAPIの返却値に従う。
            setItems((prevItems) => {
                const existingIds = new Set(prevItems.map((item) => item.googleVolumeId));

                const newItems = data.items.filter((item) => !existingIds.has(item.googleVolumeId));

                return [...prevItems, ...newItems];
            });

            setNextStartIndex(data.nextStartIndex);
            setStatus("success");
        } catch (error) {
            // キャンセルされた通信や古い失敗応答は画面に反映しない。
            if (controller.signal.aborted || generation !== requestGenerationRef.current) return;
            if (error instanceof BookApiError) {
                setError(error.message);

                // HTTPステータスに応じて連続リクエストを抑制する。
                const seconds = getRetryDelaySeconds(error);
                startRetryCooldown(seconds);
            } else {
                setError("追加取得できませんでした");
            }
            // 追加取得失敗時も既存結果と取得位置を保持し、同じ位置から再試行できるようにする。
            setStatus("loadMoreError");
        } finally {
            // 新しい通信のControllerを誤って解放しないよう、参照同一性を確認する。
            if (controllerRef.current === controller) {
                controllerRef.current = null;
            }
        }
    }

    // 失敗した操作を、実行済みの検索条件・取得位置で再試行する。
    async function retry(): Promise<void> {
        if (status === "searchError") {
            await search(submittedQuery);
        } else if (status === "loadMoreError") {
            await loadMore();
        }
    }

    /** リクエストを一時制限し、待機時間経過後に手動操作を再び許可する。 */
    function startRetryCooldown(seconds: number): void {
        if (seconds === 0) return;

        // タイマーの重複による早期解除を防ぐ。
        if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);

        setIsRetryBlocked(true);

        retryTimerRef.current = window.setTimeout(() => {
            // 自動再試行はせず、利用者による次の操作を許可する。
            setIsRetryBlocked(false);
            retryTimerRef.current = null;
        }, seconds * 1000);
    }

    return {
        items,
        submittedQuery,
        nextStartIndex,
        status,
        error,
        search,
        loadMore,
        retry,
        isRetryBlocked,
    };
}

/** 書籍検索APIを呼び出し、HTTPエラーを利用者向けの例外に変換する。 */
async function fetchBooks(
    query: string,
    startIndex: number,
    signal: AbortSignal,
): Promise<BookSearchResponse> {
    const params = new URLSearchParams({
        q: query,
        startIndex: startIndex.toString(),
    });
    const response = await fetch(`/api/books/search?${params}`, { signal });

    const retryAfterSeconds = parseRetryAfter(response.headers.get("Retry-After"));

    if (!response.ok) {
        switch (response.status) {
            case 400:
                throw new BookApiError(
                    response.status,
                    "検索条件を確認して、もう一度お試しください。",
                    retryAfterSeconds,
                );
            case 401:
                throw new BookApiError(
                    response.status,
                    "もう一度ログインしてください。",
                    retryAfterSeconds,
                );
            case 429:
                throw new BookApiError(
                    response.status,
                    "検索回数の上限に達しました。しばらく待ってからお試しください。",
                    retryAfterSeconds,
                );
            case 502:
            case 503:
            case 504:
                throw new BookApiError(
                    response.status,
                    "現在、書籍情報を取得しにくい状況です。時間をおいて、もう一度お試しください。",
                    retryAfterSeconds,
                );
            default:
                throw new BookApiError(
                    response.status,
                    "書籍情報を取得できませんでした。時間をおいて、もう一度お試しください。",
                    retryAfterSeconds,
                );
        }
    }
    return response.json();
}

/** Retry-Afterの秒数形式を検証し、不正値や欠損はnullとして扱う。 */
function parseRetryAfter(value: string | null): number | null {
    if (value === null) return null;
    // Number()が空文字や指数表記なども受理するため、変換前に数字だけか確認する。
    if (!/^\d+$/.test(value)) return null;

    const number = Number(value);

    if (!Number.isSafeInteger(number)) return null;

    // setTimeoutの待機時間（ミリ秒）が符号付き32ビット整数の上限を超えないようにする。
    if (number > Math.floor(2_147_483_647 / 1000)) return null;

    return number;
}

/** HTTPエラーに応じた待機秒数を返す。0は待機不要を表す。 */
function getRetryDelaySeconds(error: BookApiError): number {
    switch (error.status) {
        case 429:
            // ヘッダー欠損・不正時はKoyoriのAPI契約に従い60秒待機する。
            return error.retryAfterSeconds ?? 60;
        case 502:
        case 503:
        case 504:
            // 上流障害では短時間の連続操作を抑制する。
            return 5;
        default:
            return 0;
    }
}
