"use server";

import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { skipOnboardingStep1 } from "@/features/onboarding/services/skip-step1";

import type { ActionResult } from "@/lib/action-result";
import { InvalidOnboardingStatusError } from "@/features/onboarding/errors";

export async function skipOnboardingStep1Action(): Promise<ActionResult<null>> {
    try {
        // セッションからログインユーザーを取得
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

        // 認証済みユーザーの進捗を更新
        await skipOnboardingStep1(session.user.id);

        return { success: true, data: null };
    } catch (error) {
        if (error instanceof InvalidOnboardingStatusError) {
            return {
                success: false,
                error: {
                    code: "CONFLICT",
                    message: "初回設定の状態が変更されています。ページを再読み込みしてください。",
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
