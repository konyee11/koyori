import { eq, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { bookApiRateLimits } from "@/db/schema";

const REQUEST_LIMIT = 30;

/**
 * 本人の書籍API利用枠を原子的に予約する。
 *
 * 検索APIと詳細取得APIで同一の利用枠を共有する。
 * 確保した利用枠は、後続の上流API呼び出しに失敗しても返却しない。
 *
 * @returns 予約成功時はtrue、利用枠超過時はfalse
 * @throws 利用枠の予約結果を確定できない場合
 */
export async function reserveBookApiRequest(userId: string): Promise<boolean> {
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
                request_count = case when ${windowExpired} then 1 else ${requestCount} + 1 end
            from reservation_time
            where ${forUser} and (${windowExpired} or ${requestCount} < ${REQUEST_LIMIT})
            returning ${counterUserId}
        `);

        return reserved.rowCount === 1;
    });
}
