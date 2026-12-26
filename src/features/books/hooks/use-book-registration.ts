"use client";

import { useEffect, useRef, useState } from "react";
import type { RegisterBooksAsFinishedInput } from "@/features/books/registration-schema.ts";
import type { ActionResult } from "@/lib/action-result.ts";
import type { RegisteredFinishedBook } from "@/features/books/types.ts";
import {
    recheckBookRegistration,
    type RegistrationRecheckResult,
} from "@/features/books/client-api.ts";

type RegistrationActionResult = ActionResult<RegisteredFinishedBook[]>;

type RegistrationAction = (
    input: RegisterBooksAsFinishedInput,
) => Promise<RegistrationActionResult>;

type BookRegistrationOutcome =
    | { kind: "success"; books: RegisteredFinishedBook[] }
    | { kind: "failure"; message: string }
    | { kind: "rechecked"; message: string; recheck: RegistrationRecheckResult };

/** 一括登録と、競合・結果不明時の本人状態の再照会を管理する。 */
export function useBookRegistration(registrationAction: RegistrationAction) {
    // stateで画面を更新し、refで再描画を待たずに二重送信を防ぐ。
    const [isSubmitting, setIsSubmitting] = useState(false);
    const requestRef = useRef<AbortController | null>(null);

    useEffect(() => {
        return () => requestRef.current?.abort();
    }, []);

    async function registerBooks(
        input: RegisterBooksAsFinishedInput,
    ): Promise<BookRegistrationOutcome | null> {
        if (requestRef.current || input.books.length === 0) return null;

        const controller = new AbortController();
        requestRef.current = controller;
        setIsSubmitting(true);

        try {
            const result = await executeRegistration(input, registrationAction);
            // 離脱は送信済みActionの取り消しにならない。離脱した画面のための照会は省く。
            if (controller.signal.aborted) return null;
            if (result.success) return { kind: "success", books: result.data };

            const { code, message } = result.error;
            if (code === "CONFLICT" || code === "INTERNAL_ERROR") {
                const recheck = await recheckBookRegistration(
                    input.books.map((book) => book.volumeId),
                    controller.signal,
                );
                if (controller.signal.aborted) return null;
                // 照会で得られるのは現在の状態。今回のActionがコミットした証拠にはならない。
                return { kind: "rechecked", message, recheck };
            }

            return { kind: "failure", message };
        } finally {
            // 照会中の再送や選択変更を防ぐため、全件の結果が出そろってからロックを解く。
            requestRef.current = null;
            if (!controller.signal.aborted) setIsSubmitting(false);
        }
    }

    return { isSubmitting, registerBooks };
}

async function executeRegistration(
    input: RegisterBooksAsFinishedInput,
    action: RegistrationAction,
): Promise<RegistrationActionResult> {
    try {
        return await action(input);
    } catch {
        // 応答を失ってもサーバーでコミット済みの可能性があるため、成功表示や自動再送は行わない。
        return {
            success: false,
            error: {
                code: "INTERNAL_ERROR",
                message: "登録結果を確認できませんでした。登録状況を確認してください。",
            },
        };
    }
}
