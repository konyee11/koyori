import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { Client, type PoolClient } from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";

import { user } from "@/db/auth-schema";
import { db } from "@/db/client";
import { validateLocalDatabaseUrl } from "@/db/connection-guard.mts";
import { books, profileBooks, readingRecords } from "@/db/schema";
import {
    InvalidOnboardingStatusError,
    InvalidProfileBookSelectionError,
    ReadingRecordNotFinishedError,
    ReadingRecordNotFoundError,
} from "@/features/onboarding/errors";
import { completeOnboardingStep2 } from "@/features/onboarding/services/complete-step2";
import { getStep2Result } from "@/features/onboarding/services/get-step2-result";
import { skipOnboardingStep2 } from "@/features/onboarding/services/skip-step2";

const databaseUrl = validateLocalDatabaseUrl(process.env.DATABASE_URL, "koyori_test");
type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// PostgreSQL側で待機を打ち切り、Vitestの15秒制限より先に実Txを終了させる。
async function setTransactionTimeouts(tx: DbTransaction) {
    await tx.execute(sql`SET LOCAL lock_timeout = '4s'`);
    await tx.execute(sql`SET LOCAL statement_timeout = '6s'`);
}

function createTestConnection() {
    return new Client({
        connectionString: databaseUrl,
        connectionTimeoutMillis: 5000,
        lock_timeout: 4000,
        statement_timeout: 6000,
    });
}

async function waitForUserLock(client: Client, blockerPid: number) {
    await vi.waitFor(
        async () => {
            // 監視側がトランザクション中でも、最新のロック待ちを観測する。
            await client.query("SELECT pg_stat_clear_snapshot()");
            const { rows } = await client.query<{ blocked: boolean }>(
                `SELECT EXISTS (
                    SELECT 1 FROM pg_stat_activity
                    WHERE $1::int = ANY (pg_blocking_pids(pid))
                      AND query ~* 'for[[:space:]]+update'
                ) AS blocked`,
                [blockerPid],
            );
            expect(rows[0].blocked).toBe(true);
        },
        { timeout: 3000 },
    );
}

describe("STEP 2の保存・スキップの実PostgreSQL結合", () => {
    const userIds: string[] = [];
    const bookIds: string[] = [];

    async function createUser(status: "step1" | "step2" | "completed" = "step2") {
        const id = randomUUID();
        userIds.push(id);
        await db.insert(user).values({
            id,
            name: "STEP 2テスト",
            email: `${id}@example.invalid`,
            onboarding_status: status,
        });
        return id;
    }

    async function createRecords(
        userId: string,
        count: number,
        status: "finished" | "want_to_read" = "finished",
    ) {
        const fixtureBooks = Array.from({ length: count }, () => ({
            id: randomUUID(),
            googleVolumeId: randomUUID(),
        }));
        bookIds.push(...fixtureBooks.map(({ id }) => id));
        await db.insert(books).values(fixtureBooks);
        return db
            .insert(readingRecords)
            .values(
                fixtureBooks.map(({ id }) => ({
                    userId,
                    bookId: id,
                    status,
                    finishedAt: status === "finished" ? new Date() : null,
                })),
            )
            .returning();
    }

    async function readProgress(userId: string) {
        const [row] = await db
            .select({ status: user.onboarding_status })
            .from(user)
            .where(eq(user.id, userId));
        return row?.status;
    }

    function readProfiles(userId: string) {
        return db
            .select()
            .from(profileBooks)
            .where(eq(profileBooks.userId, userId))
            .orderBy(asc(profileBooks.position));
    }

    function readRecords(userId: string) {
        return db
            .select()
            .from(readingRecords)
            .where(eq(readingRecords.userId, userId))
            .orderBy(asc(readingRecords.id));
    }

    function expectedProfiles(userId: string, ids: string[]) {
        return ids.map((readingRecordId, index) => ({
            userId,
            readingRecordId,
            position: index + 1,
        }));
    }

    async function expectUnchanged(userId: string) {
        expect(await readProgress(userId)).toBe("step2");
        expect(await readProfiles(userId)).toEqual([]);
    }

    afterEach(async () => {
        vi.restoreAllMocks();
        // このテストで作成した行だけを、外部キーの依存順に削除する。
        if (userIds.length) await db.delete(user).where(inArray(user.id, userIds.splice(0)));
        if (bookIds.length) await db.delete(books).where(inArray(books.id, bookIds.splice(0)));
    });

    it.each([1, 10])("%i冊を入力順に保存し、進捗と同時に確定する", async (count) => {
        const userId = await createUser();
        await createRecords(userId, count + 1);
        const originalRecords = await readRecords(userId);

        // Serviceと同じ所有者・ID条件で取得した順序を反転して送る。
        const selectedIds = originalRecords.slice(0, count).map(({ id }) => id);
        const retrieved = await db
            .select({ id: readingRecords.id })
            .from(readingRecords)
            .where(and(eq(readingRecords.userId, userId), inArray(readingRecords.id, selectedIds)));
        const ids = retrieved.map(({ id }) => id).reverse();

        await completeOnboardingStep2(userId, ids);

        expect(await readProfiles(userId)).toEqual(expectedProfiles(userId, ids));
        expect(await readProgress(userId)).toBe("completed");
        expect(await readRecords(userId)).toEqual(originalRecords);
    });

    it.each(["other", "missing", "unfinished"] as const)(
        "正当な読了記録と不正な対象（%s）が混在しても全件拒否する",
        async (kind) => {
            const userId = await createUser();
            const [own] = await createRecords(userId, 1);
            let invalidId: string;
            if (kind === "missing") {
                invalidId = randomUUID();
            } else if (kind === "other") {
                const otherId = await createUser();
                const [other] = await createRecords(otherId, 1);
                invalidId = other.id;
            } else {
                const [unfinished] = await createRecords(userId, 1, "want_to_read");
                invalidId = unfinished.id;
            }
            const originalRecords = await readRecords(userId);

            await expect(
                completeOnboardingStep2(userId, [own.id, invalidId]),
            ).rejects.toBeInstanceOf(
                kind === "unfinished" ? ReadingRecordNotFinishedError : ReadingRecordNotFoundError,
            );

            await expectUnchanged(userId);
            expect(await readRecords(userId)).toEqual(originalRecords);
        },
    );

    it.each(["empty", "duplicate", "over-limit"] as const)(
        "Serviceでも冊数・重複不正（%s）を拒否する",
        async (kind) => {
            const userId = await createUser();
            const records = await createRecords(userId, kind === "over-limit" ? 11 : 1);
            const ids =
                kind === "empty"
                    ? []
                    : kind === "duplicate"
                      ? [records[0].id, records[0].id]
                      : records.map(({ id }) => id);

            await expect(completeOnboardingStep2(userId, ids)).rejects.toBeInstanceOf(
                InvalidProfileBookSelectionError,
            );
            await expectUnchanged(userId);
        },
    );

    it.each(["step1", "completed"] as const)(
        "%sからの保存・スキップを拒否し、状態を変えない",
        async (status) => {
            const userId = await createUser(status);
            const [record] = await createRecords(userId, 1);

            await expect(completeOnboardingStep2(userId, [record.id])).rejects.toBeInstanceOf(
                InvalidOnboardingStatusError,
            );
            await expect(skipOnboardingStep2(userId)).rejects.toBeInstanceOf(
                InvalidOnboardingStatusError,
            );
            expect(await readProgress(userId)).toBe(status);
            expect(await readProfiles(userId)).toEqual([]);
        },
    );

    it("スキップは読書記録を維持し、名刺を作成せず完了する", async () => {
        const userId = await createUser();
        await createRecords(userId, 2);
        const originalRecords = await readRecords(userId);

        await skipOnboardingStep2(userId);

        expect(await readProgress(userId)).toBe("completed");
        expect(await readProfiles(userId)).toEqual([]);
        expect(await readRecords(userId)).toEqual(originalRecords);
    });

    it("名刺INSERT後の進捗UPDATEがDB制約違反になると名刺もロールバックする", async () => {
        const userId = await createUser();
        const ids = (await createRecords(userId, 2)).map(({ id }) => id);
        const originalRecords = await readRecords(userId);
        const transact = db.transaction.bind(db);
        let beforeUpdate: Promise<(typeof profileBooks.$inferSelect)[]> | undefined;

        // 実TxのUPDATEだけに不正な状態値を注入する。DDLも本番コードも変更しない。
        const spy = vi.spyOn(db, "transaction").mockImplementationOnce((work, config) =>
            transact(async (tx) => {
                const update = tx.update.bind(tx);
                vi.spyOn(tx, "update").mockImplementationOnce((table) => {
                    expect(table).toBe(user);
                    // INSERTが済んだ同一TxのスナップショットをUPDATEの前に取得する。
                    beforeUpdate = tx
                        .select()
                        .from(profileBooks)
                        .where(eq(profileBooks.userId, userId))
                        .orderBy(asc(profileBooks.position))
                        .execute();
                    void beforeUpdate.catch(() => {});
                    const builder = update(table);
                    const set = builder.set.bind(builder);
                    vi.spyOn(builder, "set").mockImplementationOnce((values) =>
                        set({ ...values, onboarding_status: "invalid-test-status" }),
                    );
                    return builder;
                });
                return work(tx);
            }, config),
        );

        try {
            await expect(completeOnboardingStep2(userId, ids)).rejects.toMatchObject({
                cause: { code: "23514", constraint: "user_onboarding_status_check" },
            });
            expect(beforeUpdate).toBeDefined();
            expect(await beforeUpdate).toEqual(expectedProfiles(userId, ids));
        } finally {
            spy.mockRestore();
        }

        await expectUnchanged(userId);
        expect(await readRecords(userId)).toEqual(originalRecords);
    });

    it.each([
        { label: "ロック待ち中に未読了へ変更した記録は、最新状態で拒否する", changeStatus: true },
        { label: "User行のロック解放が遅れても、期限内に処理を中断する", changeStatus: false },
    ])("$label", async ({ changeStatus }) => {
        const userId = await createUser();
        const [record] = await createRecords(userId, 1);
        const locker = createTestConnection();
        const transact = db.transaction.bind(db);
        const pool = db.$client;
        const acquired: PoolClient[] = [];
        const released: PoolClient[] = [];
        const onAcquire = (client: PoolClient) => acquired.push(client);
        const onRelease = (_error: Error | undefined, client: PoolClient) => released.push(client);
        let pending: Promise<PromiseSettledResult<void>[]> | undefined;
        const spy = vi.spyOn(db, "transaction").mockImplementation((work, config) =>
            transact(async (tx) => {
                await setTransactionTimeouts(tx);
                return work(tx);
            }, config),
        );

        try {
            await locker.connect();
            await locker.query("BEGIN");
            await locker.query('SELECT id FROM "user" WHERE id = $1 FOR UPDATE NOWAIT', [userId]);
            const { rows } = await locker.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");

            // ロック保持側は独立接続なので、ここから観測するPool接続は保存Serviceのものだけ。
            pool.on("acquire", onAcquire);
            pool.on("release", onRelease);
            pending = Promise.allSettled([completeOnboardingStep2(userId, [record.id])]);
            await waitForUserLock(locker, rows[0].pid);
            expect(acquired).toHaveLength(1);
            expect(released).toHaveLength(0);

            if (changeStatus) {
                // User行を先に取得する同期規約を守って、待機中に読了状態を変更する。
                const result = await locker.query(
                    `UPDATE reading_records SET status = 'want_to_read', finished_at = NULL
                     WHERE user_id = $1 AND id = $2`,
                    [userId, record.id],
                );
                expect(result.rowCount).toBe(1);
                await locker.query("COMMIT");
                expect(await pending).toEqual([
                    { status: "rejected", reason: expect.any(ReadingRecordNotFinishedError) },
                ]);
            } else {
                // ロックを解放せず、ServiceがDB側のlock_timeoutで終了することを確認する。
                expect(await pending).toEqual([
                    {
                        status: "rejected",
                        reason: expect.objectContaining({
                            cause: expect.objectContaining({ code: "55P03" }),
                        }),
                    },
                ]);
                await locker.query("ROLLBACK");
            }

            // 別のPool接続による再実行成功ではなく、取得した接続そのものの返却を確認する。
            expect(released).toHaveLength(1);
            expect(released[0]).toBe(acquired[0]);
        } finally {
            spy.mockRestore();
            try {
                // ロックを持つ接続を先に閉じる。未コミットならPostgreSQLがROLLBACKする。
                await locker.end();
            } finally {
                try {
                    await pending;
                } finally {
                    pool.off("acquire", onAcquire);
                    pool.off("release", onRelease);
                    // 返却漏れを検出した場合も、このテストが取得した未返却接続だけを破棄する。
                    for (const client of acquired) {
                        if (!released.includes(client)) client.release(true);
                    }
                }
            }
        }

        await expectUnchanged(userId);
        expect(await readRecords(userId)).toEqual([
            changeStatus ? { ...record, status: "want_to_read", finishedAt: null } : record,
        ]);

        if (!changeStatus) {
            // 接続返却の検証とは別に、タイムアウト後の再実行が正常に成立するか確認する。
            await completeOnboardingStep2(userId, [record.id]);
            expect(await readProgress(userId)).toBe("completed");
            expect(await readProfiles(userId)).toEqual(expectedProfiles(userId, [record.id]));
        }
    });

    it.each(["save", "skip"] as const)(
        "%sが先行し後続操作が本人User行を待つと片方だけ成立する",
        async (winner) => {
            const userId = await createUser();
            const ids = (await createRecords(userId, 2)).map(({ id }) => id).reverse();
            const originalRecords = await readRecords(userId);
            const save = () => completeOnboardingStep2(userId, ids);
            const skip = () => skipOnboardingStep2(userId);

            const observer = createTestConnection();
            const release = Promise.withResolvers<void>();
            let firstPid: number | undefined;
            const pending: Promise<PromiseSettledResult<void>[]>[] = [];
            const transact = db.transaction.bind(db);
            let isFirstTransaction = true;
            // 両Serviceの実Txに期限を設定し、先行Txだけをコミット直前で一時停止する。
            const spy = vi.spyOn(db, "transaction").mockImplementation((work, config) => {
                const shouldPause = isFirstTransaction;
                isFirstTransaction = false;
                return transact(async (tx) => {
                    await setTransactionTimeouts(tx);
                    const result = await work(tx);
                    if (shouldPause) {
                        const { rows } = await tx.execute<{ pid: number }>(
                            sql`SELECT pg_backend_pid() AS pid`,
                        );
                        firstPid = rows[0].pid;
                        await release.promise;
                    }
                    return result;
                }, config);
            });

            try {
                await observer.connect();
                const first = Promise.allSettled([(winner === "save" ? save : skip)()]);
                pending.push(first);
                await vi.waitFor(() => expect(firstPid).toBeDefined(), { timeout: 3000 });
                if (firstPid === undefined)
                    throw new Error("先行トランザクションのPIDを取得できませんでした");

                const second = Promise.allSettled([(winner === "save" ? skip : save)()]);
                pending.push(second);
                // 実際に別バックエンドが先行TxのUser行ロックを待っていることを観測する。
                await waitForUserLock(observer, firstPid);

                release.resolve();
                expect(await first).toEqual([{ status: "fulfilled", value: undefined }]);
                expect(await second).toEqual([
                    { status: "rejected", reason: expect.any(InvalidOnboardingStatusError) },
                ]);
                expect(await readProgress(userId)).toBe("completed");
                expect(await readProfiles(userId)).toEqual(
                    winner === "save" ? expectedProfiles(userId, ids) : [],
                );
                expect(await readRecords(userId)).toEqual(originalRecords);
            } finally {
                release.resolve();
                spy.mockRestore();
                try {
                    await observer.end();
                } finally {
                    // 接続切断を保留中のServiceより先に行い、必ず終了結果を回収する。
                    await Promise.all(pending);
                }
            }
        },
    );

    it.each(["save", "skip"] as const)(
        "結果照会は %s の先行Txが確定するまで待ち、コミット後の進捗と名刺を読む",
        async (operation) => {
            const userId = await createUser();
            const ids = (await createRecords(userId, 2)).map(({ id }) => id).reverse();
            const observer = createTestConnection();
            const release = Promise.withResolvers<void>();
            const beforeCommit = Promise.withResolvers<number>();
            const transact = db.transaction.bind(db);
            // 先行更新だけをCOMMITの直前で止め、結果照会は本番と同じ実Txで動かす。
            const spy = vi.spyOn(db, "transaction").mockImplementationOnce((work, config) =>
                transact(async (tx) => {
                    await setTransactionTimeouts(tx);
                    const result = await work(tx);
                    const { rows } = await tx.execute<{ pid: number }>(
                        sql`SELECT pg_backend_pid() AS pid`,
                    );
                    beforeCommit.resolve(rows[0].pid);
                    await release.promise;
                    return result;
                }, config),
            );

            try {
                await observer.connect();
                const update =
                    operation === "save"
                        ? completeOnboardingStep2(userId, ids)
                        : skipOnboardingStep2(userId);
                const settledUpdate = Promise.allSettled([update]);
                let settledConfirmation: Promise<unknown> | undefined;
                try {
                    const blockerPid = await Promise.race([
                        beforeCommit.promise,
                        update.then(() => {
                            throw new Error("コミット前にTxが終了しました");
                        }),
                    ]);
                    const confirmation = getStep2Result(userId);
                    settledConfirmation = Promise.allSettled([confirmation]);
                    await waitForUserLock(observer, blockerPid);

                    release.resolve();
                    await expect(update).resolves.toBeUndefined();
                    await expect(confirmation).resolves.toEqual({
                        onboardingStatus: "completed",
                        readingRecordIds: operation === "save" ? ids : [],
                    });
                } finally {
                    release.resolve();
                    await Promise.all([settledUpdate, settledConfirmation]);
                }
            } finally {
                spy.mockRestore();
                await observer.end();
            }
        },
    );

    it("結果照会はUser行のロック待ちを期限で中断し、解除後は確定済みの進捗を読める", async () => {
        const userId = await createUser();
        const locker = createTestConnection();

        try {
            await locker.connect();
            await locker.query("BEGIN");
            await locker.query('SELECT id FROM "user" WHERE id = $1 FOR UPDATE', [userId]);

            // ServiceのSET LOCALを検証するため、照会側のTxやタイムアウトはモックしない。
            await expect(getStep2Result(userId)).rejects.toMatchObject({
                cause: { code: "55P03" },
            });
            await locker.query("ROLLBACK");
            await expect(getStep2Result(userId)).resolves.toEqual({ onboardingStatus: "step2" });
            await expectUnchanged(userId);
        } finally {
            await locker.end();
        }
    });

    it("完了結果には他人の名刺を含めず、本人が存在しなければnullを返す", async () => {
        const userId = await createUser();
        const otherUserId = await createUser();
        const [otherRecord] = await createRecords(otherUserId, 1);
        await completeOnboardingStep2(otherUserId, [otherRecord.id]);
        await skipOnboardingStep2(userId);

        await expect(getStep2Result(userId)).resolves.toEqual({
            onboardingStatus: "completed",
            readingRecordIds: [],
        });
        await expect(getStep2Result(randomUUID())).resolves.toBeNull();
    });
});
