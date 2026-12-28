"use server";

import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import type { ActionResult } from "@/lib/action-result";
import { InvalidOnboardingStatusError } from "@/features/onboarding/errors";
import { skipOnboardingStep2 } from "@/features/onboarding/services/skip-step2";

export async function skipOnboardingStep2Action(): Promise<ActionResult<null>> {
    try {
        const session = await auth.api.getSession({ headers: await headers() });

        if (!session) {
            return {
                success: false,
                error: {
                    code: "UNAUTHENTICATED",
                    message: "ログインが必要です。",
                },
            };
        }

        await skipOnboardingStep2(session.user.id);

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
