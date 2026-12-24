"use client";

import { useEffect, useRef, useState } from "react";
import type { BookDetailResponse } from "@/features/books/types";
import { BookApiError, getRetryDelaySeconds } from "@/features/books/client-errors.ts";
import { fetchBookDetail } from "@/features/books/client-api.ts";

type DetailState =
    | { status: "idle" | "loading"; detail: null; error: null }
    | { status: "success"; detail: BookDetailResponse; error: null }
    | { status: "error"; detail: null; error: string };

/** 詳細モーダルごとに取得状態と再試行を管理する。 */
export function useBookDetail() {
    const [state, setState] = useState<DetailState>({ status: "idle", detail: null, error: null });
    const [isRetryBlocked, setIsRetryBlocked] = useState(false);

    // stateで画面を更新し、refで再描画前の連続取得や待機中の再試行を防ぐ。
    const controllerRef = useRef<AbortController | null>(null);
    const retryTimerRef = useRef<number | null>(null);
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

    async function fetchBookDetails(volumeId: string): Promise<void> {
        if (retryTimerRef.current !== null || controllerRef.current !== null) return;

        const controller = new AbortController();
        controllerRef.current = controller;
        const generation = ++requestGenerationRef.current;
        setState({ status: "loading", detail: null, error: null });

        try {
            const detail = await fetchBookDetail(volumeId, controller.signal);
            if (generation !== requestGenerationRef.current) return;

            setState({ status: "success", detail, error: null });
        } catch (error) {
            if (controller.signal.aborted || generation !== requestGenerationRef.current) return;

            if (error instanceof BookApiError) startRetryCooldown(getRetryDelaySeconds(error));

            setState({
                status: "error",
                detail: null,
                error:
                    error instanceof BookApiError
                        ? error.message
                        : "書誌詳細を取得できませんでした。",
            });
        } finally {
            if (controllerRef.current === controller) controllerRef.current = null;
        }
    }

    /** 取得済みの詳細や再試行制限は、モーダルを閉じても維持する。 */
    function cancel(): void {
        if (controllerRef.current === null) return;

        // 通信を止め、キャンセル直前に届いた応答も次に開いたモーダルへ反映させない。
        requestGenerationRef.current += 1;
        controllerRef.current.abort();
        controllerRef.current = null;
        setState({ status: "idle", detail: null, error: null });
    }

    function startRetryCooldown(seconds: number): void {
        if (seconds === 0) return;

        setIsRetryBlocked(true);
        retryTimerRef.current = window.setTimeout(() => {
            retryTimerRef.current = null;
            setIsRetryBlocked(false);
        }, seconds * 1000);
    }

    return { ...state, fetchBookDetails, cancel, isRetryBlocked };
}
