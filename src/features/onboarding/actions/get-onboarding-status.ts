"use server";

import { auth } from "@/lib/auth.ts";
import { headers } from "next/headers";
import {
    getOnboardingStatus,
    type OnboardingStatus,
} from "@/features/onboarding/services/get-onboarding-status.ts";
import type { ActionResult } from "@/lib/action-result.ts";

export async function getOnboardingStatusAction(): Promise<ActionResult<OnboardingStatus>> {
    try {
        const session = await auth.api.getSession({
            headers: await headers(),
        });
        // セッションは本人の特定に使い、進捗は更新元と同じUser行から読み直す。
        const onboardingStatus = session ? await getOnboardingStatus(session.user.id) : null;

        // セッションが失効した場合と照会時に本人が不存在の場合は、どちらも再ログインへ案内する。
        if (onboardingStatus === null) {
            return {
                success: false,
                error: {
                    code: "UNAUTHENTICATED",
                    message: "ログインしてください。",
                },
            };
        }

        return {
            success: true,
            data: onboardingStatus,
        };
    } catch {
        return {
            success: false,
            error: {
                code: "INTERNAL_ERROR",
                message: "初回設定の進捗を取得できませんでした。",
            },
        };
    }
}
