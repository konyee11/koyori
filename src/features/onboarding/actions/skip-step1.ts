"use server";

import {headers} from "next/headers";

import {auth} from "@/lib/auth";
import {skipOnboardingStep1} from "@/features/onboarding/services/skip-step1";

type SkipStep1Result =
    | { success: true }
    | { success: false; message: string };

export async function skipOnboardingStep1Action(): Promise<SkipStep1Result> {
    // セッションからログインユーザーを取得
    const session = await auth.api.getSession({
        headers: await headers(),
    });

    if (!session) {
        return {
            success: false,
            message: "ログインが必要です。",
        };
    }

    try {
        // 認証済みユーザーの進捗を更新
        await skipOnboardingStep1(session.user.id);

        return {success: true};
    } catch {
        return {
            success: false,
            message:
                "処理を完了できませんでした。ページを再読み込みしてお試しください。",
        };
    }
}
