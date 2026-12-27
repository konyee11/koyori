"use server";

import { auth } from "@/lib/auth.ts";
import { headers } from "next/headers";
import type { ActionResult } from "@/lib/action-result.ts";
import { completeOnboardingStep2Schema } from "@/features/onboarding/schema.ts";
import { completeOnboardingStep2 } from "@/features/onboarding/services/complete-step2.ts";
import {
    InvalidOnboardingStatusError,
    InvalidProfileBookSelectionError,
    ReadingRecordNotFinishedError,
    ReadingRecordNotFoundError,
} from "@/features/onboarding/errors.ts";

export async function completeOnboardingStep2Action(input: unknown): Promise<ActionResult<null>> {
    try {
        // 1. セッション確認
        const session = await auth.api.getSession({
            headers: await headers(),
        });
        if (!session) {
            return {
                success: false,
                error: {
                    code: "UNAUTHENTICATED",
                    message: "ログインが必要です。",
                },
            };
        }

        // 2. 入力検証
        const result = completeOnboardingStep2Schema.safeParse(input);
        if (!result.success) {
            return {
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "入力された書籍が正しくありません。もう一度ご確認ください。",
                },
            };
        }

        // 3. Service呼び出し
        await completeOnboardingStep2(session.user.id, result.data);

        // 4. 成功結果を返す
        return {
            success: true,
            data: null,
        };
    } catch (error) {
        // 5. 例外の変換
        if (error instanceof InvalidProfileBookSelectionError) {
            return {
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "1〜10冊の異なる書籍を選択してください。",
                },
            };
        }
        if (error instanceof InvalidOnboardingStatusError) {
            return {
                success: false,
                error: {
                    code: "CONFLICT",
                    message: "初回設定の状態が変更されています。ページを再読み込みしてください。",
                },
            };
        }
        if (error instanceof ReadingRecordNotFoundError) {
            return {
                success: false,
                error: {
                    code: "NOT_FOUND",
                    message: "選択した書籍の読書記録が見つかりませんでした。",
                },
            };
        }
        if (error instanceof ReadingRecordNotFinishedError) {
            return {
                success: false,
                error: {
                    code: "CONFLICT",
                    message: "読み終わった本だけを選択してください。",
                },
            };
        }

        return {
            success: false,
            error: {
                code: "INTERNAL_ERROR",
                message: "処理を完了できませんでした。ページを再読み込みしてお試しください。",
            },
        };
    }
}
