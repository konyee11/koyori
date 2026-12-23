"use client";

import { useEffect, useRef, useState } from "react";
import type { BookDetailResponse } from "@/features/books/types";
import {
    BookApiError,
    getRetryDelaySeconds,
    parseRetryAfter,
} from "@/features/books/client-errors.ts";

type DetailStatus = "idle" | "loading" | "success" | "error";

/**
 * 書誌詳細の取得・通信状態・エラーを管理する。
 * モーダルの開閉や書誌情報の表示は呼び出し元に任せる。
 */
export function useBookDetail() {
    // 書誌詳細の状態
    const [detail, setDetail] = useState<BookDetailResponse | null>(null);

    // 通信状態
    const [status, setStatus] = useState<DetailStatus>("idle");

    // エラー情報
    const [error, setError] = useState<string | null>(null);

    // 実行中の通信を保持し、通信の中断と詳細取得の重複防止に利用する。
    const controllerRef = useRef<AbortController | null>(null);

    // キャンセルだけでは防げない古い応答による状態の上書きを防ぐ。
    const requestGenerationRef = useRef(0);

    // 待機中であることをUIに伝え、再試行ボタンを無効化する。
    const [isRetryBlocked, setIsRetryBlocked] = useState(false);

    // stateの反映を待たずに連続取得を防ぎ、待機タイマーの解除にも利用する。
    const retryTimerRef = useRef<number | null>(null);

    // アンマウント時は通信と待機タイマーを解除し、以後の状態更新を防ぐ。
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

    // 書誌詳細を取得する関数
    async function fetchBookDetails(volumeId: string): Promise<void> {
        // 制限中の操作では通信だけでなく既存の状態更新も行わない。
        if (retryTimerRef.current !== null) return;

        // stateの更新を待たず、実行中の通信があれば重複取得を防ぐ。
        if (controllerRef.current !== null) return;

        // 今回の通信専用のControllerを生成し、外部から中断できるように保持する。
        const controller = new AbortController();
        controllerRef.current = controller;

        // 今回の通信を識別する世代番号を確定する。
        const generation = ++requestGenerationRef.current;

        setStatus("loading");
        setError(null);

        try {
            const data = await fetchBookDetail(volumeId, controller.signal);

            // 通信開始後にキャンセルなどで世代が変わっていれば、古い応答を破棄する。
            if (generation !== requestGenerationRef.current) return;

            setDetail(data);
            setStatus("success");
        } catch (error) {
            // 意図的な中断や古い通信の失敗は、利用者向けのエラーとして表示しない。
            if (controller.signal.aborted || generation !== requestGenerationRef.current) return;

            if (error instanceof BookApiError) {
                // HTTPエラーはステータスに応じた利用者向けメッセージを表示する。
                setError(error.message);
                // HTTPステータスに応じて連続リクエストを抑制する。
                const seconds = getRetryDelaySeconds(error);
                startRetryCooldown(seconds);
            } else {
                // ネットワーク障害など、HTTPエラー以外は共通メッセージを表示する。
                setError("書誌詳細を取得できませんでした。");
            }

            setStatus("error");
        } finally {
            // 古い通信の終了処理で新しい通信のControllerを誤って解放しないようにする。
            if (controllerRef.current === controller) {
                controllerRef.current = null;
            }
        }
    }

    /** 実行中の通信だけを中断する。取得済みの書誌情報と再試行制限は維持する。 */
    function cancel(): void {
        if (controllerRef.current === null) return;

        // 中断が間に合わず応答が到着しても、stateを更新させない。
        requestGenerationRef.current += 1;

        // 実行中の通信を中断する。
        controllerRef.current?.abort();

        // Controllerを解放し、次回の取得を可能にする。
        controllerRef.current = null;

        // 取得中の状態を解除する。
        setStatus("idle");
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

    // 必要な状態と関数を返す
    return {
        detail,
        status,
        error,
        fetchBookDetails,
        cancel,
        isRetryBlocked,
    };
}

/** 書籍詳細APIを呼び出し、HTTPエラーを利用者向けの例外に変換する。 */
async function fetchBookDetail(volumeId: string, signal: AbortSignal): Promise<BookDetailResponse> {
    // signalを渡すことで、Controllerのabort()がfetchの中断に反映される。
    const response = await fetch(`/api/books/volumes/${encodeURIComponent(volumeId)}`, {
        signal: signal,
    });

    // サーバーから返された再試行までの待機秒数を検証する。
    const retryAfterSeconds = parseRetryAfter(response.headers.get("Retry-After"));

    // fetchはHTTPエラーでは例外を投げないため、ステータスを確認して明示的に例外へ変換する。
    if (!response.ok) {
        switch (response.status) {
            case 400:
                throw new BookApiError(
                    response.status,
                    "書籍情報の取得条件が正しくありません。",
                    retryAfterSeconds,
                );
            case 401:
                throw new BookApiError(
                    response.status,
                    "もう一度ログインしてください。",
                    retryAfterSeconds,
                );
            case 404:
                throw new BookApiError(
                    response.status,
                    "対象の書籍が見つかりませんでした。",
                    retryAfterSeconds,
                );
            case 429:
                throw new BookApiError(
                    response.status,
                    "書籍情報の取得回数の上限に達しました。しばらく待ってからお試しください。",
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
