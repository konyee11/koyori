import { GoogleBooksError } from "./services/google-books-client";
import type { AppErrorCode } from "@/lib/action-result";

/**
 * 書籍取得処理の例外をHTTPエラー応答に変換する。
 *
 * 上流APIの内部情報を公開せず、検索と詳細取得の
 * エラー応答の違いを維持する。
 */
export function toBookApiErrorResponse(error: unknown, operation: "search" | "detail"): Response {
    // GoogleBooksErrorの変換
    if (error instanceof GoogleBooksError) {
        switch (error.code) {
            case "TIMEOUT":
                return createBookApiErrorResponse(
                    504,
                    "UPSTREAM_UNAVAILABLE",
                    "書籍情報の取得がタイムアウトしました。時間をおいて再度お試しください。",
                );
            case "RATE_LIMITED":
                return createBookApiErrorResponse(
                    503,
                    "UPSTREAM_UNAVAILABLE",
                    "現在、書籍情報を取得しにくい状況です。時間をおいて再度お試しください。",
                );
            case "NOT_FOUND":
            case "UPSTREAM_ERROR":
            case "NETWORK_ERROR":
            case "INVALID_RESPONSE":
                if (error.code === "NOT_FOUND" && operation === "detail") {
                    return createBookApiErrorResponse(
                        404,
                        "NOT_FOUND",
                        "指定された書籍が見つかりませんでした。",
                    );
                }
                return createBookApiErrorResponse(
                    502,
                    "UPSTREAM_UNAVAILABLE",
                    "書籍情報を取得できませんでした。時間をおいて再度お試しください。",
                );
            case "INVALID_INPUT":
            case "CONFIGURATION_ERROR":
                break;
        }
    }

    // その他の例外は内部エラーとして扱う。
    return createBookApiErrorResponse(
        500,
        "INTERNAL_ERROR",
        "処理中にエラーが発生しました。時間をおいて再度お試しください。",
    );
}

/**
 * 書籍APIの共通エラー応答を構築する。
 * すべてのエラー応答にキャッシュ禁止ヘッダーを付与する。
 */
function createBookApiErrorResponse(status: number, code: AppErrorCode, message: string): Response {
    return Response.json(
        { error: { code, message } },
        { status, headers: { "Cache-Control": "private, no-store" } },
    );
}
