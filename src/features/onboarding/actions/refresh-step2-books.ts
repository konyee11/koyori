"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth.ts";
import type { ActionResult } from "@/lib/action-result.ts";
import { BOOK_API_REQUEST_LIMIT } from "@/features/books/limits.ts";
import { getBooksForDisplay } from "@/features/books/services/get-books-for-display.ts";
import { getOnboardingStatus } from "@/features/onboarding/services/get-onboarding-status.ts";
import { getStep2ReadingRecords } from "@/features/onboarding/services/get-step2-reading-records.ts";
import type { Step2BookRefreshResult } from "@/features/onboarding/types.ts";

const readingRecordIdsSchema = z
    .array(z.uuid().toLowerCase())
    .min(1)
    .max(BOOK_API_REQUEST_LIMIT)
    .refine((ids) => new Set(ids).size === ids.length);

export async function refreshStep2BooksAction(
    input: unknown,
): Promise<ActionResult<Step2BookRefreshResult>> {
    try {
        const session = await auth.api.getSession({ headers: await headers() });
        const userId = session?.user.id;
        const onboardingStatus = userId ? await getOnboardingStatus(userId) : null;
        if (!userId || onboardingStatus === null) {
            return {
                success: false,
                error: { code: "UNAUTHENTICATED", message: "ログインしてください。" },
            };
        }
        if (onboardingStatus !== "step2") {
            return {
                success: false,
                error: { code: "CONFLICT", message: "初回設定の状態が変更されています。" },
            };
        }

        const parsed = readingRecordIdsSchema.safeParse(input);
        if (!parsed.success) {
            return {
                success: false,
                error: { code: "VALIDATION_ERROR", message: "再取得する本を確認してください。" },
            };
        }

        // Volume IDはクライアントから受け取らず、本人の読了済み記録から取得する。
        const records = await getStep2ReadingRecords(userId, parsed.data);
        if (records.length !== parsed.data.length) {
            return {
                success: false,
                error: {
                    code: "NOT_FOUND",
                    message: "再取得する本の読書記録が見つかりませんでした。",
                },
            };
        }

        const result = await getBooksForDisplay({
            userId,
            googleVolumeIds: records.map(({ googleVolumeId }) => googleVolumeId),
        });
        if (result.status !== "completed") return { success: true, data: result };

        return {
            success: true,
            data: {
                status: "completed",
                books: records.map((record) => ({
                    ...record,
                    book: result.booksByVolumeId.get(record.googleVolumeId) ?? null,
                })),
            },
        };
    } catch {
        return {
            success: false,
            error: { code: "INTERNAL_ERROR", message: "書誌情報を再取得できませんでした。" },
        };
    }
}
