"use server";

import { headers } from "next/headers";

import { auth } from "@/lib/auth.ts";
import type { ActionResult } from "@/lib/action-result.ts";

import type { RegisteredFinishedBook } from "@/features/books/types.ts";
import { registerBooksAsFinishedSchema } from "@/features/books/registration-schema.ts";
import { registerBooksAsFinished } from "@/features/books/services/register-books-as-finished.ts";
import { BookAlreadyRegisteredError, BookApiQuotaExceededError } from "@/features/books/errors.ts";
import { GoogleBooksError } from "@/features/books/services/google-books-client.ts";
import { InvalidOnboardingStatusError } from "@/features/onboarding/errors.ts";

/**
 * 通常利用時の読了本一括登録を受け付けるServer Action。
 *
 * 本人認証、オンボーディング進捗確認、入力検証を行い、
 * 検証済みのデータを業務Serviceへ渡す。
 *
 * 書誌検証、利用枠予約、DB登録は業務Serviceに委ね、
 * 成功結果と内部例外をクライアント向けのActionResultへ変換する。
 *
 * @param input - クライアントから受け取った未検証の登録入力
 * @returns コミット確認済みの登録結果、またはクライアント向けのエラー
 */
export async function registerBooksAsFinishedAction(
    input: unknown,
): Promise<ActionResult<RegisteredFinishedBook[]>> {
    try {
        // 1. リクエストヘッダーから認証済みセッションを取得する。
        // 本人IDはクライアント入力ではなく、セッションから確定する。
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

        // 2. 通常登録はオンボーディング完了済みの本人だけに許可する。
        // ここでは入口で拒否し、DBの最新状態は業務Serviceで再確認する。
        if (session.user.onboardingStatus !== "completed") {
            return {
                success: false,
                error: {
                    code: "ONBOARDING_REQUIRED",
                    message: "初回設定を完了してください。",
                },
            };
        }

        // 3. クライアントから受け取った入力を実行時に検証する。
        // TypeScriptの型だけでは外部入力の妥当性を保証できないため、
        // Zodによる検証を通過したデータだけを後続処理に使用する。
        const result = registerBooksAsFinishedSchema.safeParse(input);

        if (!result.success) {
            return {
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "登録する書籍の入力が正しくありません。",
                },
            };
        }

        // 4. 認証済み本人IDと検証済み入力を業務Serviceへ渡す。
        // 利用枠予約、書誌検証、既登録確認、DB登録はService側で管理する。
        const registeredBooks = await registerBooksAsFinished(session.user.id, result.data.books);

        // 5. 業務トランザクションのコミット成功確認後に登録結果を返す。
        // クライアントは成功DTOを使って、書籍を再取得せずに読書状態を更新できる。
        return {
            success: true,
            data: registeredBooks,
        };
    } catch (error) {
        // 6. 内部例外をクライアント向けのエラーコード・メッセージに変換する。
        // 例外の詳細や秘密情報はクライアントへ公開しない。

        // 既登録の書籍が含まれる場合、または同時登録による競合。
        if (error instanceof BookAlreadyRegisteredError) {
            return {
                success: false,
                error: {
                    code: "CONFLICT",
                    message: "既に登録されている書籍が含まれています。登録状況を確認してください。",
                },
            };
        }

        // Koyori側の共通利用枠が要求冊数に足りない場合。
        if (error instanceof BookApiQuotaExceededError) {
            return {
                success: false,
                error: {
                    code: "RATE_LIMITED",
                    message: "書籍APIの利用上限に達しました。時間をおいて再度お試しください。",
                },
            };
        }

        // 業務Serviceによる最新状態の確認で、登録資格を満たさなかった場合。
        if (error instanceof InvalidOnboardingStatusError) {
            return {
                success: false,
                error: {
                    code: "ONBOARDING_REQUIRED",
                    message: "初回設定を完了してください。",
                },
            };
        }

        // Google Books側のエラーを分類する。
        // 上流の利用制限とKoyori自身の利用制限は区別して扱う。
        if (error instanceof GoogleBooksError) {
            switch (error.code) {
                case "NOT_FOUND":
                    return {
                        success: false,
                        error: {
                            code: "NOT_FOUND",
                            message: "登録対象の書籍が見つかりませんでした。",
                        },
                    };

                case "RATE_LIMITED":
                case "UPSTREAM_ERROR":
                case "TIMEOUT":
                case "NETWORK_ERROR":
                case "INVALID_RESPONSE":
                    return {
                        success: false,
                        error: {
                            code: "UPSTREAM_UNAVAILABLE",
                            message:
                                "書籍情報を取得できませんでした。時間をおいて再度お試しください。",
                        },
                    };

                // 検証済み入力の不備やサーバー設定の異常は、
                // 共通の内部エラー処理へ委ねる。
                case "INVALID_INPUT":
                case "CONFIGURATION_ERROR":
                    break;
            }
        }

        // その他の内部障害や処理結果不明の場合。
        // コミット結果が不明な可能性を考慮し、成功・失敗を断定せず、
        // 現在の登録状態の確認を促す。自動再試行は行わない。
        return {
            success: false,
            error: {
                code: "INTERNAL_ERROR",
                message: "処理を完了できませんでした。登録状況を確認してください。",
            },
        };
    }
}
