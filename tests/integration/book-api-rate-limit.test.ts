import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { Client } from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";

import { user } from "@/db/auth-schema";
import { db } from "@/db/client";
import { validateLocalDatabaseUrl } from "@/db/connection-guard.mts";
import { bookApiRateLimits } from "@/db/schema";
import { reserveBookApiQuota } from "@/features/books/services/reserve-book-api-quota.ts";

const databaseUrl = validateLocalDatabaseUrl(process.env.DATABASE_URL, "koyori_test");

describe("reserveBookApiQuota", () => {
    const createdUserIds: string[] = [];

    async function createUser() {
        const id = `book-rate-test-${randomUUID()}`;
        await db
            .insert(user)
            .values({ id, name: "書籍API制限テスト", email: `${id}@example.invalid` });
        createdUserIds.push(id);
        return id;
    }

    async function readLimit(userId: string) {
        const [limit] = await db
            .select()
            .from(bookApiRateLimits)
            .where(eq(bookApiRateLimits.userId, userId));
        return limit;
    }

    function waitForBlockedReservation(locker: Client) {
        return vi.waitFor(
            async () => {
                const { rows } = await locker.query<{ startedAt: Date }>(
                    `SELECT query_start AS "startedAt"
                     FROM pg_stat_activity
                     WHERE pg_backend_pid() = ANY (pg_blocking_pids(pid))
                     LIMIT 1`,
                );
                expect(rows[0]?.startedAt).toBeInstanceOf(Date);
                return rows[0].startedAt;
            },
            { timeout: 3_000 },
        );
    }

    afterEach(async () => {
        const ids = createdUserIds.splice(0);
        if (ids.length > 0) {
            await db.delete(user).where(inArray(user.id, ids));
        }
    });

    it("初回と30回目を許可し、31回目は回数と開始時刻を維持して拒否する", async () => {
        const id = await createUser();

        expect(await readLimit(id)).toBeUndefined();
        expect(await reserveBookApiQuota(id, 1)).toBe(true);
        const first = await readLimit(id);
        expect(first).toMatchObject({
            userId: id,
            requestCount: 1,
            windowStartedAt: expect.any(Date),
        });

        for (let count = 2; count <= 30; count++) {
            expect(await reserveBookApiQuota(id, 1)).toBe(true);
        }

        const full = await readLimit(id);
        expect(full).toEqual({ ...first, requestCount: 30 });
        expect(await reserveBookApiQuota(id, 1)).toBe(false);
        expect(await readLimit(id)).toEqual(full);
    });

    it("初回の複数枠を保存し、有効ウィンドウ内では開始時刻を維持して加算する", async () => {
        const id = await createUser();

        expect(await reserveBookApiQuota(id, 4)).toBe(true);
        const first = await readLimit(id);
        expect(first).toMatchObject({
            userId: id,
            requestCount: 4,
            windowStartedAt: expect.any(Date),
        });

        expect(await reserveBookApiQuota(id, 6)).toBe(true);
        expect(await readLimit(id)).toEqual({ ...first, requestCount: 10 });
    });

    it("1枠予約と複数枠予約が同じ窓を使い、枠不足なら残り枠を消費せず全拒否する", async () => {
        const id = await createUser();

        expect(await reserveBookApiQuota(id, 1)).toBe(true);
        const first = await readLimit(id);
        for (const count of [10, 10, 8]) {
            expect(await reserveBookApiQuota(id, count)).toBe(true);
        }
        expect(await readLimit(id)).toEqual({ ...first, requestCount: 29 });

        expect(await reserveBookApiQuota(id, 2)).toBe(false);
        expect(await readLimit(id)).toEqual({ ...first, requestCount: 29 });
        expect(await reserveBookApiQuota(id, 1)).toBe(true);
        const full = await readLimit(id);
        expect(full).toEqual({ ...first, requestCount: 30 });
        expect(await reserveBookApiQuota(id, 2)).toBe(false);
        expect(await readLimit(id)).toEqual(full);
    });

    it("複数枠の加算が上限ちょうどなら予約できる", async () => {
        const id = await createUser();

        expect(await reserveBookApiQuota(id, 10)).toBe(true);
        const first = await readLimit(id);
        expect(await reserveBookApiQuota(id, 10)).toBe(true);
        expect(await reserveBookApiQuota(id, 10)).toBe(true);

        expect(await readLimit(id)).toEqual({ ...first, requestCount: 30 });
    });

    it("1回の要求枠数が上限の30でも空の窓なら予約できる", async () => {
        const id = await createUser();

        expect(await reserveBookApiQuota(id, 30)).toBe(true);
        expect((await readLimit(id))?.requestCount).toBe(30);
    });

    it.each([0, -1, 1.5, 31, NaN, Infinity])(
        "不正な要求枠数 %s を拒否して行を作らない",
        async (count) => {
            const id = await createUser();

            await expect(reserveBookApiQuota(id, count)).rejects.toThrow(
                "Requested count is invalid",
            );
            expect(await readLimit(id)).toBeUndefined();
        },
    );

    it("期限経過後に新しいウィンドウを開始する", async () => {
        const id = await createUser();
        const [expired] = await db
            .insert(bookApiRateLimits)
            .values({
                userId: id,
                requestCount: 30,
                windowStartedAt: sql`statement_timestamp() - interval '61 seconds'`,
            })
            .returning();

        expect(await reserveBookApiQuota(id, 1)).toBe(true);
        const reopened = await readLimit(id);
        expect(reopened?.requestCount).toBe(1);
        expect(reopened?.windowStartedAt.getTime()).toBeGreaterThan(
            expired.windowStartedAt.getTime(),
        );
    });

    it("期限切れの満枠を今回予約する複数枠にリセットする", async () => {
        const id = await createUser();
        const [expired] = await db
            .insert(bookApiRateLimits)
            .values({
                userId: id,
                requestCount: 30,
                windowStartedAt: sql`statement_timestamp() - interval '61 seconds'`,
            })
            .returning();

        expect(await reserveBookApiQuota(id, 6)).toBe(true);
        const reopened = await readLimit(id);
        expect(reopened?.requestCount).toBe(6);
        expect(reopened?.windowStartedAt.getTime()).toBeGreaterThan(
            expired.windowStartedAt.getTime(),
        );
    });

    it("上限に達したユーザーと別ユーザーの枠は独立している", async () => {
        const fullId = await createUser();
        const otherId = await createUser();
        await db.insert(bookApiRateLimits).values({
            userId: fullId,
            requestCount: 30,
            windowStartedAt: sql`statement_timestamp()`,
        });

        expect(await reserveBookApiQuota(fullId, 1)).toBe(false);
        expect(await reserveBookApiQuota(otherId, 1)).toBe(true);
        expect((await readLimit(otherId))?.requestCount).toBe(1);
    });

    it("初回作成を含む40件の同時要求のうち30件だけを許可する", async () => {
        const id = await createUser();

        const results = await Promise.allSettled(
            Array.from({ length: 40 }, () => reserveBookApiQuota(id, 1)),
        );

        expect(
            results.filter((result) => result.status === "fulfilled" && result.value),
        ).toHaveLength(30);
        expect(
            results.filter((result) => result.status === "fulfilled" && !result.value),
        ).toHaveLength(10);
        expect((await readLimit(id))?.requestCount).toBe(30);
    });

    it("初回作成を含む同時の複数枠予約で上限を超えず、満たせない要求を全拒否する", async () => {
        const id = await createUser();

        const reservations = await Promise.all(
            Array.from({ length: 6 }, () => reserveBookApiQuota(id, 7)),
        );

        expect(reservations.filter((reserved) => reserved)).toHaveLength(4);
        expect(reservations.filter((reserved) => !reserved)).toHaveLength(2);
        expect((await readLimit(id))?.requestCount).toBe(28);
        expect(await reserveBookApiQuota(id, 2)).toBe(true);
        expect((await readLimit(id))?.requestCount).toBe(30);
    });

    it("別接続でロック待ちした要求にも残り1枠だけを許可する", async () => {
        const id = await createUser();
        const [seed] = await db
            .insert(bookApiRateLimits)
            .values({ userId: id, requestCount: 29, windowStartedAt: sql`statement_timestamp()` })
            .returning();
        const locker = new Client({ connectionString: databaseUrl });
        await locker.connect();

        let requests: Promise<PromiseSettledResult<boolean>[]> | undefined;
        try {
            await locker.query("BEGIN");
            await locker.query("SELECT 1 FROM book_api_rate_limits WHERE user_id = $1 FOR UPDATE", [
                id,
            ]);
            requests = Promise.allSettled([reserveBookApiQuota(id, 1), reserveBookApiQuota(id, 1)]);

            await waitForBlockedReservation(locker);

            await locker.query("COMMIT");
            expect(await requests).toEqual(
                expect.arrayContaining([
                    { status: "fulfilled", value: true },
                    { status: "fulfilled", value: false },
                ]),
            );
            expect(await readLimit(id)).toEqual({ ...seed, requestCount: 30 });
        } finally {
            await locker.end();
            await requests;
        }
    });

    it("満枠のウィンドウがロック待機中に切れた場合は新しい枠を確保する", async () => {
        const id = await createUser();
        const locker = new Client({ connectionString: databaseUrl });
        await locker.connect();

        let requests: Promise<PromiseSettledResult<boolean>[]> | undefined;
        try {
            const {
                rows: [seed],
            } = await locker.query<{ expiresAt: Date }>(
                `INSERT INTO book_api_rate_limits (user_id, window_started_at, request_count)
                 VALUES ($1, clock_timestamp() - interval '56 seconds', 30)
                 RETURNING window_started_at + interval '60 seconds' AS "expiresAt"`,
                [id],
            );
            await locker.query("BEGIN");
            await locker.query("SELECT 1 FROM book_api_rate_limits WHERE user_id = $1 FOR UPDATE", [
                id,
            ]);
            requests = Promise.allSettled([reserveBookApiQuota(id, 1)]);

            const startedAt = await waitForBlockedReservation(locker);
            expect(startedAt.getTime()).toBeLessThan(seed.expiresAt.getTime());
            await locker.query(
                `SELECT pg_sleep_until(window_started_at + interval '60 seconds')
                 FROM book_api_rate_limits WHERE user_id = $1`,
                [id],
            );
            await locker.query("COMMIT");

            expect(await requests).toEqual([{ status: "fulfilled", value: true }]);
            const reopened = await readLimit(id);
            expect(reopened?.requestCount).toBe(1);
            expect(reopened?.windowStartedAt.getTime()).toBeGreaterThanOrEqual(
                seed.expiresAt.getTime(),
            );
        } finally {
            await locker.end();
            await requests;
        }
    });

    it("削除した本人のカウンターを連鎖削除し、FK違反を予約成功として扱わない", async () => {
        const id = await createUser();
        expect(await reserveBookApiQuota(id, 1)).toBe(true);

        await db.delete(user).where(eq(user.id, id));

        expect(await readLimit(id)).toBeUndefined();
        await expect(reserveBookApiQuota(id, 1)).rejects.toMatchObject({
            cause: { code: "23503" },
        });
        expect(await readLimit(id)).toBeUndefined();
    });
});
