import { eq, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { bookApiRateLimits } from "@/db/schema";
import { BOOK_API_REQUEST_LIMIT } from "@/features/books/limits.ts";

/**
 * 本人の書籍API利用枠を原子的に予約する。
 *
 * 検索・詳細取得・読了本登録で同一の利用枠を共有する。
 * 要求された全枠を確保できる場合のみ予約する。
 * 確保した利用枠は、後続処理に失敗しても返却しない。
 *
 * @param userId - 本人のユーザーID
 * @param requestedCount - 今回予約する利用枠数（1〜30の整数）
 * @returns 予約成功時はtrue、利用枠不足時はfalse
 * @throws 引数が不正、または利用枠の予約結果を確定できない場合
 */
export async function reserveBookApiQuota(
    userId: string,
    requestedCount: number,
): Promise<boolean> {
    if (
        !Number.isInteger(requestedCount) ||
        requestedCount < 1 ||
        requestedCount > BOOK_API_REQUEST_LIMIT
    ) {
        throw new Error("Requested count is invalid");
    }

    return db.transaction(async (tx) => {
        const { userId: counterUserId, windowStartedAt, requestCount } = bookApiRateLimits;
        const forUser = eq(counterUserId, userId);

        // 初回は期限切れの仮行で同期点を作り、同じTx内で実際の開始時刻を設定する。
        await tx
            .insert(bookApiRateLimits)
            .values({ userId, windowStartedAt: sql`'-infinity'::timestamptz`, requestCount: 1 })
            .onConflictDoNothing({ target: counterUserId });

        const [locked] = await tx
            .select({ userId: counterUserId })
            .from(bookApiRateLimits)
            .where(forUser)
            .for("no key update");
        if (!locked) {
            throw new Error("Book API rate limit row is missing after reservation lock");
        }

        // ロック待機後にDB時刻を一度だけ取得し、期限判定と新しい開始時刻に使う。
        const windowExpired = sql`${windowStartedAt} <= reservation_time.checked_at - interval '60 seconds'`;
        const reserved = await tx.execute(sql`
            with reservation_time as materialized (select clock_timestamp() as checked_at)
            update ${bookApiRateLimits}
            set window_started_at = case when ${windowExpired}
                    then reservation_time.checked_at else ${windowStartedAt} end,
                request_count = case when ${windowExpired} then ${requestedCount} else ${requestedCount} + ${requestCount} end
            from reservation_time
            where ${forUser} and (${windowExpired} or ${requestedCount} + ${requestCount} <= ${BOOK_API_REQUEST_LIMIT})
            returning ${counterUserId}
        `);

        return reserved.rowCount === 1;
    });
}
