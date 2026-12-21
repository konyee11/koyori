import { auth } from "@/lib/auth.ts";
import { googleVolumeIdSchema } from "@/features/books/schemas.ts";
import { reserveBookApiQuota } from "@/features/books/services/reserve-book-api-quota.ts";
import { getBook } from "@/features/books/services/get-book.ts";
import type { BookDetailResponse } from "@/features/books/types.ts";
import { getOwnReadingRecords } from "@/features/books/services/get-own-reading-records.ts";
import { toBookApiErrorResponse } from "@/features/books/http-errors.ts";
import {
    assertBookRegistrationProofKeyConfigured,
    createBookRegistrationProof,
} from "@/features/books/book-registration-proof.ts";

export async function GET(
    request: Request,
    { params }: { params: Promise<{ volumeId: string }> },
): Promise<Response> {
    try {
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

        // VolumeIDの検証
        const rawVolumeId = (await params).volumeId;
        const parsedVolumeId = googleVolumeIdSchema.safeParse(rawVolumeId);

        // 書籍詳細取得APIではクエリパラメータは許可しない
        const url = new URL(request.url);
        const hasQueryParams = url.searchParams.size !== 0;

        if (!parsedVolumeId.success || hasQueryParams) {
            return Response.json(
                {
                    error: {
                        code: "VALIDATION_ERROR",
                        message: "書籍の取得条件が正しくありません。",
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

        // 利用枠を超過している場合は429を返す。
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

        // 検証済みのVolume IDを使用して書籍詳細を取得する。
        const googleVolumeId = parsedVolumeId.data;
        const bookDetail = await getBook({ googleVolumeId });

        // 対象書籍に対応する本人の読書記録を取得する。
        const ownReadingRecordMap = await getOwnReadingRecords(userId, [googleVolumeId]);

        // 書誌情報、本人の読書状態、登録用トークンを結合する。
        // 未登録の場合は読書状態と読書記録IDをnullとする。
        const record = ownReadingRecordMap.get(googleVolumeId) ?? {
            readingStatus: null,
            readingRecordId: null,
        };

        const registrationProof = createBookRegistrationProof({ userId, volumeId: googleVolumeId });

        const response: BookDetailResponse = {
            ...bookDetail,
            ...record,
            registrationProof,
        };

        // 本人固有の情報を含むため、レスポンスはキャッシュしない。
        return Response.json(response, {
            status: 200,
            headers: {
                "Cache-Control": "private, no-store",
            },
        });
    } catch (error) {
        return toBookApiErrorResponse(error, "detail");
    }
}
