"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth.ts";
import type { ActionResult } from "@/lib/action-result.ts";
import { getStep2Result } from "@/features/onboarding/services/get-step2-result.ts";
import type { Step2Result } from "@/features/onboarding/types.ts";

export async function getStep2ResultAction(): Promise<ActionResult<Step2Result>> {
    try {
        const session = await auth.api.getSession({ headers: await headers() });
        const result = session ? await getStep2Result(session.user.id) : null;

        if (!result) {
            return {
                success: false,
                error: { code: "UNAUTHENTICATED", message: "ログインしてください。" },
            };
        }

        return { success: true, data: result };
    } catch {
        return {
            success: false,
            error: {
                code: "INTERNAL_ERROR",
                message: "初回設定の確定状態を取得できませんでした。",
            },
        };
    }
}
