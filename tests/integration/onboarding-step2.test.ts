import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { Client } from "pg";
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
import { skipOnboardingStep2 } from "@/features/onboarding/services/skip-step2";

const databaseUrl = validateLocalDatabaseUrl(process.env.DATABASE_URL, "koyori_test");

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

    it.each(["save", "skip"] as const)(
        "%sが先行し後続操作が本人User行を待つと片方だけ成立する",
        async (winner) => {
            const userId = await createUser();
            const ids = (await createRecords(userId, 2)).map(({ id }) => id).reverse();
            const originalRecords = await readRecords(userId);
            const save = () => completeOnboardingStep2(userId, ids);
            const skip = () => skipOnboardingStep2(userId);

            const observer = new Client({
                connectionString: databaseUrl,
                connectionTimeoutMillis: 5000,
            });
            await observer.connect();
            const release = Promise.withResolvers<void>();
            let firstPid: number | undefined;
            const pending: Promise<PromiseSettledResult<void>[]>[] = [];
            const transact = db.transaction.bind(db);
            // 先行Serviceの実Txをコミット直前で一時停止する。ロックの取得順に依存しない。
            const spy = vi.spyOn(db, "transaction").mockImplementationOnce((work, config) =>
                transact(async (tx) => {
                    const result = await work(tx);
                    const { rows } = await tx.execute<{ pid: number }>(
                        sql`SELECT pg_backend_pid() AS pid`,
                    );
                    firstPid = rows[0].pid;
                    await release.promise;
                    return result;
                }, config),
            );

            try {
                const first = Promise.allSettled([(winner === "save" ? save : skip)()]);
                pending.push(first);
                await vi.waitFor(() => expect(firstPid).toBeDefined(), { timeout: 3000 });

                const second = Promise.allSettled([(winner === "save" ? skip : save)()]);
                pending.push(second);
                // 実際に別バックエンドが先行TxのUser行ロックを待っていることを観測する。
                await vi.waitFor(
                    async () => {
                        const { rows } = await observer.query<{ blocked: boolean }>(
                            `SELECT EXISTS (
                            SELECT 1 FROM pg_stat_activity
                            WHERE $1::int = ANY (pg_blocking_pids(pid))
                              AND query ~* 'for[[:space:]]+update'
                        ) AS blocked`,
                            [firstPid],
                        );
                        expect(rows[0].blocked).toBe(true);
                    },
                    { timeout: 3000 },
                );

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
                await Promise.all(pending);
                spy.mockRestore();
                await observer.end();
            }
        },
    );
});
