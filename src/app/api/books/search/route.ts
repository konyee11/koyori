import { auth } from "@/lib/auth";
import { bookSearchRequestSchema } from "@/features/books/search-params";
import { reserveBookApiQuota } from "@/features/books/services/reserve-book-api-quota.ts";
import { searchBooks } from "@/features/books/services/search-books";
import { getOwnReadingRecords } from "@/features/books/services/get-own-reading-records";
import { toBookApiErrorResponse } from "@/features/books/http-errors";
import {
    assertBookRegistrationProofKeyConfigured,
    createBookRegistrationProof,
} from "@/features/books/book-registration-proof";
import type { BookSearchResponse } from "@/features/books/types";

/**
 * 書籍を検索し、本人の読書状態を付加した検索結果を返す。
 *
 * 有効なセッションを必須とし、オンボーディングの進捗は問わない。
 * 本人の読書状態を含むため、レスポンスはキャッシュしない。
 */
export async function GET(request: Request): Promise<Response> {
    try {
        // 本人認証
        const session = await auth.api.getSession({
            headers: request.headers,
        });

        if (!session) {
            return Response.json(
                {
                    error: {
                        code: "UNAUTHENTICATED",
                        message: "ログインが必要です。",
                    },
                },
                {
                    status: 401,
                    headers: {
                        "Cache-Control": "private, no-store",
                    },
                },
            );
        }

        // 検索条件の検証
        const url = new URL(request.url);
        const result = bookSearchRequestSchema.safeParse(url.searchParams);

        if (!result.success) {
            return Response.json(
                {
                    error: {
                        code: "VALIDATION_ERROR",
                        message: "検索条件が正しくありません。",
                    },
                },
                {
                    status: 400,
                    headers: {
                        "Cache-Control": "private, no-store",
                    },
                },
            );
        }

        const userId = session.user.id;

        // 上流APIを呼び出す前に、本人の利用枠を確保する。
        // 上流APIの呼び出しに失敗しても、確保した利用枠は消費済みとする。
        const reserved = await reserveBookApiQuota(userId, 1);

        if (!reserved) {
            return Response.json(
                {
                    error: {
                        code: "RATE_LIMITED",
                        message: "レート制限に達しました。",
                    },
                },
                {
                    status: 429,
                    headers: {
                        "Cache-Control": "private, no-store",
                        "Retry-After": "60",
                    },
                },
            );
        }

        assertBookRegistrationProofKeyConfigured();

        // 書誌情報の取得
        const query = result.data.q;
        const startIndex = result.data.startIndex;
        const bookSearchResult = await searchBooks({ query, startIndex });

        // N+1クエリを避けるため、検索結果に対応する本人の読書記録を一括取得する。
        const googleVolumeIds = bookSearchResult.items.map((item) => item.googleVolumeId);

        const ownReadingRecordMap = await getOwnReadingRecords(userId, googleVolumeIds);

        // 書誌情報に本人の読書状態と登録用トークンを付加する。
        // 未登録の書籍も検索結果に残し、読書状態と読書記録IDはnullとする。
        const items = bookSearchResult.items.map((item) => {
            const record = ownReadingRecordMap.get(item.googleVolumeId) ?? {
                readingStatus: null,
                readingRecordId: null,
            };
            const registrationProof = createBookRegistrationProof({
                userId,
                volumeId: item.googleVolumeId,
            });

            return {
                ...item,
                ...record,
                registrationProof,
            };
        });

        // BookSearchResponseの構築
        // Book Serviceが返したページング情報を維持する。
        const response: BookSearchResponse = {
            items,
            startIndex: bookSearchResult.startIndex,
            nextStartIndex: bookSearchResult.nextStartIndex,
        };

        // 本人の読書状態を含むため、共有キャッシュへの保存を禁止する。
        return Response.json(response, {
            status: 200,
            headers: {
                "Cache-Control": "private, no-store",
            },
        });
    } catch (error) {
        return toBookApiErrorResponse(error, "search");
    }
}
