import type { BookDetail } from "@/features/books/types.ts";
import { reserveBookApiQuota } from "@/features/books/services/reserve-book-api-quota.ts";
import { getBook } from "@/features/books/services/get-book.ts";

const MAX_CONCURRENT_REQUESTS = 4;

export type GetBooksForDisplayInput = {
    userId: string;
    googleVolumeIds: string[];
};

/** completedは全件成功を意味せず、取得できなかった書誌はnullで保持する。 */
export type GetBooksForDisplayResult =
    | {
          status: "completed";
          booksByVolumeId: Map<string, BookDetail | null>;
      }
    | { status: "rate_limited" }
    | { status: "quota_error" };

/**
 * 認証済み本人の表示対象Volume IDから、表示用の書誌情報を取得する。
 * 読書記録の取得・更新や書誌の恒久保存は担当しない。
 * 利用枠不足・予約失敗・個別の書誌取得失敗を区別して返す。
 */
export async function getBooksForDisplay(
    input: GetBooksForDisplayInput,
): Promise<GetBooksForDisplayResult> {
    // 同じ書籍の重複取得と、不要な利用枠の消費を防ぐ。
    const volumeIds = [...new Set(input.googleVolumeIds)];

    if (volumeIds.length === 0) {
        return {
            status: "completed",
            booksByVolumeId: new Map(),
        };
    }

    // 全件分の利用枠を先に確定する。予約処理の例外だけをquota_errorとして扱う。
    try {
        if (!(await reserveBookApiQuota(input.userId, volumeIds.length))) {
            return {
                status: "rate_limited",
            };
        }
    } catch {
        return {
            status: "quota_error",
        };
    }

    // 予約済みの枠は返却せず、Txの外で最大4件ずつ通信する。
    const booksByVolumeId = new Map<string, BookDetail | null>();
    for (let i = 0; i < volumeIds.length; i += MAX_CONCURRENT_REQUESTS) {
        const group = volumeIds.slice(i, i + MAX_CONCURRENT_REQUESTS);

        // 一部が失敗しても同じグループの成功結果を保持し、次のグループへ進む。
        const results = await Promise.allSettled(
            group.map((volumeId) => getBook({ googleVolumeId: volumeId })),
        );

        // allSettledは入力順で結果を返すため、通信の完了順によらずIDと対応付けられる。
        results.forEach((result, index) => {
            booksByVolumeId.set(group[index], result.status === "fulfilled" ? result.value : null);
        });
    }

    return {
        status: "completed",
        booksByVolumeId,
    };
}
