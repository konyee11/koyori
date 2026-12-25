import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { Client } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { user } from "@/db/auth-schema";
import { db } from "@/db/client";
import { validateLocalDatabaseUrl } from "@/db/connection-guard.mts";
import { bookApiRateLimits, books, readingRecords } from "@/db/schema";
import { BookAlreadyRegisteredError } from "@/features/books/errors";
import { getBook } from "@/features/books/services/get-book";
import { GoogleBooksError } from "@/features/books/services/google-books-client";
import { registerBooksAsFinishedInTransaction } from "@/features/books/services/register-books-as-finished-in-transaction";
import { registerBooksAsFinished } from "@/features/books/services/register-books-as-finished";
import { InvalidOnboardingStatusError } from "@/features/onboarding/errors";
import { registerOnboardingStep1Books } from "@/features/onboarding/services/register-step1-books";
import { skipOnboardingStep1 } from "@/features/onboarding/services/skip-step1";

vi.mock("@/features/books/services/get-book", () => ({ getBook: vi.fn() }));

const databaseUrl = validateLocalDatabaseUrl(process.env.DATABASE_URL, "koyori_test");
const loadBook = vi.mocked(getBook);

describe("読了本一括登録の実PostgreSQL結合", () => {
    const userIds: string[] = [];
    const volumeIds: string[] = [];
    const pendingWork: Promise<unknown>[] = [];
    const releaseExternalLoads: Array<() => void> = [];

    function newVolumeId(label = "book") {
        const id = `bulk-test-${label}-${randomUUID()}`;
        volumeIds.push(id);
        return id;
    }

    async function createUser(onboardingStatus: "completed" | "step1" | "step2" = "completed") {
        const id = `bulk-test-${randomUUID()}`;
        await db.insert(user).values({
            id,
            name: "一括登録テスト",
            email: `${id}@example.invalid`,
            onboarding_status: onboardingStatus,
        });
        userIds.push(id);
        return id;
    }

    async function createBook(volumeId: string) {
        const [book] = await db.insert(books).values({ googleVolumeId: volumeId }).returning();
        return book;
    }

    async function createRecord(
        userId: string,
        bookId: string,
        status: "want_to_read" | "finished",
    ) {
        const [record] = await db
            .insert(readingRecords)
            .values({
                userId,
                bookId,
                status,
                finishedAt: status === "finished" ? sql`now()` : null,
            })
            .returning();
        return record;
    }

    async function readRecords(userId: string) {
        return db
            .select({ volumeId: books.googleVolumeId, record: readingRecords })
            .from(readingRecords)
            .innerJoin(books, eq(books.id, readingRecords.bookId))
            .where(eq(readingRecords.userId, userId));
    }

    async function readBooks(ids: string[]) {
        return db.select().from(books).where(inArray(books.googleVolumeId, ids));
    }

    async function readQuota(userId: string) {
        const [limit] = await db
            .select()
            .from(bookApiRateLimits)
            .where(eq(bookApiRateLimits.userId, userId));
        return limit?.requestCount;
    }

    async function readProgress(userId: string) {
        const [row] = await db.select().from(user).where(eq(user.id, userId));
        return row?.onboarding_status;
    }

    async function databaseTime() {
        const { rows } = await db.execute<{ milliseconds: number }>(
            sql`select floor(extract(epoch from clock_timestamp()) * 1000)::float8 as milliseconds`,
        );
        return rows[0].milliseconds;
    }

    function track<T>(work: Promise<T>): Promise<T> {
        pendingWork.push(Promise.allSettled([work]));
        return work;
    }

    function register(userId: string, ids: string[]) {
        return track(
            registerBooksAsFinished(
                userId,
                ids.map((volumeId) => ({ volumeId })),
            ),
        );
    }

    function registerStep1(userId: string, ids: string[]) {
        return track(
            registerOnboardingStep1Books(
                userId,
                ids.map((volumeId) => ({ volumeId })),
            ),
        );
    }

    function pauseBookLoads() {
        const gate = Promise.withResolvers<void>();
        const load = loadBook.getMockImplementation();
        if (!load) throw new Error("Missing fixture for getBook");
        releaseExternalLoads.push(gate.resolve);
        loadBook.mockImplementation(async (input) => {
            await gate.promise;
            return load(input);
        });
        return gate.resolve;
    }

    async function withLocker(run: (client: Client) => Promise<void>) {
        const client = new Client({ connectionString: databaseUrl });
        await client.connect();
        try {
            await client.query("BEGIN");
            await run(client);
        } finally {
            await client.end();
        }
    }

    async function waitForBlockedSessions(client: Client, count: number) {
        await vi.waitFor(
            async () => {
                await client.query("SELECT pg_stat_clear_snapshot()");
                const { rows } = await client.query<{ count: number }>(`
                WITH RECURSIVE blocked(pid) AS (
                    SELECT pg_backend_pid()
                    UNION
                    SELECT a.pid FROM pg_stat_activity AS a
                    JOIN blocked AS b ON b.pid = ANY (pg_blocking_pids(a.pid))
                )
                SELECT count(*)::int FROM blocked WHERE pid <> pg_backend_pid()
            `);
                expect(rows[0].count).toBe(count);
            },
            { timeout: 3_000 },
        );
    }

    beforeEach(() => {
        vi.stubEnv("BOOK_REGISTRATION_PROOF_SECRET", "ab".repeat(32));
        loadBook.mockReset();
        loadBook.mockImplementation(async ({ googleVolumeId }) => ({
            googleVolumeId,
            title: "テスト書籍",
            authors: [],
            publisher: null,
            publishedDate: null,
            thumbnailUrl: null,
            isbn10: null,
            isbn13: null,
            descriptionText: null,
        }));
    });

    afterEach(async () => {
        for (const release of releaseExternalLoads.splice(0)) release();
        await Promise.all(pendingWork.splice(0));
        vi.unstubAllEnvs();
        if (userIds.length) await db.delete(user).where(inArray(user.id, userIds.splice(0)));
        if (volumeIds.length)
            await db.delete(books).where(inArray(books.googleVolumeId, volumeIds.splice(0)));
    });

    it.each([1, 3, 10])(
        "%i冊を確定し、DBの読了日時と実際の記録IDを返却結果に対応させる",
        async (count) => {
            const userId = await createUser();
            const ids = Array.from({ length: count }, () => newVolumeId());
            const before = await databaseTime();

            const result = await register(userId, ids);

            const after = await databaseTime();
            const stored = await readRecords(userId);
            expect(result).toHaveLength(count);
            expect(stored.map(({ volumeId }) => volumeId).sort()).toEqual([...ids].sort());
            expect(result).toEqual(
                expect.arrayContaining(
                    stored.map(({ volumeId, record }) => ({
                        volumeId,
                        readingRecordId: record.id,
                        readingStatus: "finished",
                    })),
                ),
            );
            for (const { record } of stored) {
                expect(record).toMatchObject({
                    status: "finished",
                    sourceLetterId: null,
                    finishedAt: expect.any(Date),
                });
                expect(record.finishedAt?.getTime()).toBeGreaterThanOrEqual(before);
                expect(record.finishedAt?.getTime()).toBeLessThanOrEqual(after);
            }
            expect(await readProgress(userId)).toBe("completed");
            expect(await readQuota(userId)).toBe(count);
        },
    );

    it("既存Bookを再利用し、新規Bookと混在しても他人と対象外の記録を維持する", async () => {
        const userId = await createUser();
        const otherId = await createUser();
        const shared = await createBook(newVolumeId());
        const outside = await createBook(newVolumeId());
        const otherRecord = await createRecord(otherId, shared.id, "want_to_read");
        const outsideRecord = await createRecord(userId, outside.id, "finished");
        const newId = newVolumeId();

        const result = await register(userId, [shared.googleVolumeId, newId]);

        expect(result.map(({ volumeId }) => volumeId).sort()).toEqual(
            [shared.googleVolumeId, newId].sort(),
        );
        const ownRecords = await readRecords(userId);
        expect(ownRecords).toHaveLength(3);
        expect(
            ownRecords.find(({ volumeId }) => volumeId === shared.googleVolumeId)?.record,
        ).toMatchObject({
            bookId: shared.id,
            status: "finished",
        });
        expect(ownRecords).toContainEqual({
            volumeId: outside.googleVolumeId,
            record: outsideRecord,
        });
        expect(await readRecords(otherId)).toEqual([
            { volumeId: shared.googleVolumeId, record: otherRecord },
        ]);
    });

    it.each(["want_to_read", "finished"] as const)(
        "対象に既登録の%sがあれば全件拒否し枠を使わない",
        async (status) => {
            const userId = await createUser();
            const existing = await createBook(newVolumeId());
            const record = await createRecord(userId, existing.id, status);
            const newId = newVolumeId();

            await expect(register(userId, [newId, existing.googleVolumeId])).rejects.toBeInstanceOf(
                BookAlreadyRegisteredError,
            );

            expect(loadBook).not.toHaveBeenCalled();
            expect(await readQuota(userId)).toBeUndefined();
            expect(await readBooks([newId])).toEqual([]);
            expect(await readRecords(userId)).toEqual([
                { volumeId: existing.googleVolumeId, record },
            ]);
        },
    );

    it("全冊トークン省略で署名鍵が未設定なら業務データを書かず予約枠を維持する", async () => {
        vi.stubEnv("BOOK_REGISTRATION_PROOF_SECRET", undefined);
        const userId = await createUser();
        const ids = [newVolumeId(), newVolumeId()];

        await expect(register(userId, ids)).rejects.toThrow(
            "BOOK_REGISTRATION_PROOF_SECRET required",
        );

        expect(loadBook).not.toHaveBeenCalled();
        expect(await readBooks(ids)).toEqual([]);
        expect(await readRecords(userId)).toEqual([]);
        expect(await readQuota(userId)).toBe(2);
    });

    it("外部検証が失敗すれば業務データを書かず予約した枠は維持する", async () => {
        const userId = await createUser();
        const ids = [newVolumeId(), newVolumeId()];
        const error = new GoogleBooksError("NOT_FOUND");
        loadBook.mockRejectedValueOnce(error);

        await expect(register(userId, ids)).rejects.toBe(error);

        expect(await readBooks(ids)).toEqual([]);
        expect(await readRecords(userId)).toEqual([]);
        expect(await readQuota(userId)).toBe(2);
    });

    it("外部検証中は本人行をロックせず、先行更新の完了後に最新進捗を再確認する", async () => {
        const userId = await createUser();
        const id = newVolumeId();
        const releaseLoads = pauseBookLoads();
        const result = register(userId, [id]);
        await vi.waitFor(() => expect(loadBook).toHaveBeenCalledTimes(1));
        expect(await readQuota(userId)).toBe(1);

        await withLocker(async (client) => {
            await client.query('SELECT id FROM "user" WHERE id = $1 FOR UPDATE NOWAIT', [userId]);
            await client.query(`UPDATE "user" SET onboarding_status = 'step2' WHERE id = $1`, [
                userId,
            ]);
            releaseLoads();
            await waitForBlockedSessions(client, 1);
            expect(await readBooks([id])).toEqual([]);
            await client.query("COMMIT");
        });

        await expect(result).rejects.toBeInstanceOf(InvalidOnboardingStatusError);
        expect(await readProgress(userId)).toBe("step2");
        expect(await readRecords(userId)).toEqual([]);
        expect(await readBooks([id])).toEqual([]);
        expect(await readQuota(userId)).toBe(1);
    });

    it("同一本人の並行登録は双方が事前確認を通過してもロック後に片方だけを確定する", async () => {
        const userId = await createUser();
        const ids = [newVolumeId(), newVolumeId()];
        const releaseLoads = pauseBookLoads();
        const results = Promise.allSettled([register(userId, ids), register(userId, ids)]);
        await vi.waitFor(() => expect(loadBook).toHaveBeenCalledTimes(4));

        await withLocker(async (client) => {
            await client.query('SELECT id FROM "user" WHERE id = $1 FOR UPDATE NOWAIT', [userId]);
            releaseLoads();
            await waitForBlockedSessions(client, 2);
            expect(await readBooks(ids)).toEqual([]);
            await client.query("COMMIT");
        });

        expect(await results).toEqual(
            expect.arrayContaining([
                { status: "fulfilled", value: expect.any(Array) },
                { status: "rejected", reason: expect.any(BookAlreadyRegisteredError) },
            ]),
        );
        expect(await readRecords(userId)).toHaveLength(2);
        expect(await readBooks(ids)).toHaveLength(2);
        expect(await readQuota(userId)).toBe(4);
    });

    it("別ユーザーが同じBookを並行登録した場合はBookを共有して別々の記録を作る", async () => {
        const firstId = await createUser();
        const secondId = await createUser();
        const ids = [newVolumeId(), newVolumeId()];

        await withLocker(async (client) => {
            // 両方のBook INSERTが競合判定まで到達してから、仮行を取り消す。
            await client.query("INSERT INTO books (google_volume_id) VALUES ($1)", [
                [...ids].sort()[0],
            ]);
            const first = register(firstId, ids);
            const second = register(secondId, [...ids].reverse());
            await waitForBlockedSessions(client, 2);
            await client.query("ROLLBACK");

            const [firstResult, secondResult] = await Promise.all([first, second]);
            expect(firstResult).toHaveLength(2);
            expect(secondResult).toHaveLength(2);
            expect(
                new Set([...firstResult, ...secondResult].map((record) => record.readingRecordId))
                    .size,
            ).toBe(4);
        });

        expect(await readBooks(ids)).toHaveLength(2);
        const firstRecords = await readRecords(firstId);
        const secondRecords = await readRecords(secondId);
        expect(firstRecords).toHaveLength(2);
        expect(secondRecords).toHaveLength(2);
        expect(firstRecords.map(({ record }) => record.bookId).sort()).toEqual(
            secondRecords.map(({ record }) => record.bookId).sort(),
        );
    });

    it("既登録再確認を通過後のReadingRecord UNIQUE違反だけを競合に変換して全件取り消す", async () => {
        const userId = await createUser();
        const blockedId = newVolumeId("a-blocked");
        const newId = newVolumeId("b-new");
        const existing = await createBook(newVolumeId("z-existing"));

        await withLocker(async (client) => {
            await client.query("INSERT INTO books (google_volume_id) VALUES ($1)", [blockedId]);
            const result = track(
                db.transaction(async (tx) => {
                    // ロック規約を採用していない書き込みとの競合を作るため、相手のFK確認は許す。
                    await tx.execute(
                        sql`SELECT id FROM "user" WHERE id = ${userId} FOR NO KEY UPDATE`,
                    );
                    return registerBooksAsFinishedInTransaction(tx, userId, [
                        newId,
                        existing.googleVolumeId,
                        blockedId,
                    ]);
                }),
            );
            await waitForBlockedSessions(client, 1);
            await client.query(
                "INSERT INTO reading_records (user_id, book_id, status) VALUES ($1, $2, 'want_to_read')",
                [userId, existing.id],
            );
            await client.query("COMMIT");

            await expect(result).rejects.toBeInstanceOf(BookAlreadyRegisteredError);
        });

        expect(await readBooks([newId])).toEqual([]);
        const records = await readRecords(userId);
        expect(records).toHaveLength(1);
        expect(records[0]).toMatchObject({
            volumeId: existing.googleVolumeId,
            record: { status: "want_to_read" },
        });
    });

    it("無関係なDBのFK違反は競合例外へ変換せず、途中で作ったBookもロールバックする", async () => {
        const missingUserId = `bulk-test-missing-${randomUUID()}`;
        const ids = [newVolumeId(), newVolumeId()];

        const registration = db.transaction((tx) =>
            registerBooksAsFinishedInTransaction(tx, missingUserId, ids),
        );

        await expect(registration).rejects.toMatchObject({ cause: { code: "23503" } });
        expect(await readBooks(ids)).toEqual([]);
        expect(await readRecords(missingUserId)).toEqual([]);
    });

    it("呼び出し元Txで読書記録と進捗を変更でき、途中例外で両方とBookを取り消す", async () => {
        const userId = await createUser("step1");
        const ids = [newVolumeId(), newVolumeId()];
        const failure = new Error("caller transaction failed");

        await expect(
            db.transaction(async (tx) => {
                await tx.select().from(user).where(eq(user.id, userId)).for("update");
                const registered = await registerBooksAsFinishedInTransaction(tx, userId, ids);
                await tx
                    .update(user)
                    .set({ onboarding_status: "step2" })
                    .where(eq(user.id, userId));
                const rows = await tx
                    .select()
                    .from(readingRecords)
                    .where(eq(readingRecords.userId, userId));
                expect(rows).toHaveLength(2);
                expect(rows.map(({ id }) => id).sort()).toEqual(
                    registered.map(({ readingRecordId }) => readingRecordId).sort(),
                );
                expect(await readProgress(userId)).toBe("step1");
                expect(await readBooks(ids)).toEqual([]);
                throw failure;
            }),
        ).rejects.toBe(failure);

        expect(await readProgress(userId)).toBe("step1");
        expect(await readRecords(userId)).toEqual([]);
        expect(await readBooks(ids)).toEqual([]);
    });

    it.each([1, 10])("STEP 1で%i冊の登録とstep2への更新を同時に確定する", async (count) => {
        const userId = await createUser("step1");
        const ids = Array.from({ length: count }, () => newVolumeId());

        const result = await registerStep1(userId, ids);

        expect(await readProgress(userId)).toBe("step2");
        const stored = await readRecords(userId);
        expect(stored).toHaveLength(count);
        expect(result).toEqual(
            expect.arrayContaining(
                stored.map(({ volumeId, record }) => ({
                    volumeId,
                    readingRecordId: record.id,
                    readingStatus: "finished",
                })),
            ),
        );
        for (const { record } of stored) {
            expect(record).toMatchObject({
                status: "finished",
                sourceLetterId: null,
                finishedAt: expect.any(Date),
            });
        }
        expect(await readQuota(userId)).toBe(count);
    });

    it.each(["step2", "completed"] as const)("STEP 1の入口は%sの本人を拒否する", async (status) => {
        const userId = await createUser(status);
        const ids = [newVolumeId()];
        await expect(registerStep1(userId, ids)).rejects.toBeInstanceOf(
            InvalidOnboardingStatusError,
        );
        expect(loadBook).not.toHaveBeenCalled();
        expect(await readProgress(userId)).toBe(status);
        expect(await readRecords(userId)).toEqual([]);
        expect(await readBooks(ids)).toEqual([]);
        expect(await readQuota(userId)).toBeUndefined();
    });

    it("STEP 1の対象に既登録があれば新規登録と進捗更新を行わない", async () => {
        const userId = await createUser("step1");
        const existing = await createBook(newVolumeId());
        const record = await createRecord(userId, existing.id, "finished");
        const id = newVolumeId();

        await expect(registerStep1(userId, [id, existing.googleVolumeId])).rejects.toBeInstanceOf(
            BookAlreadyRegisteredError,
        );
        expect(loadBook).not.toHaveBeenCalled();
        expect(await readProgress(userId)).toBe("step1");
        expect(await readRecords(userId)).toEqual([{ volumeId: existing.googleVolumeId, record }]);
        expect(await readBooks([id])).toEqual([]);
        expect(await readQuota(userId)).toBeUndefined();
    });

    it("STEP 1の外部検証が失敗しても進捗・読書記録は変えない", async () => {
        const userId = await createUser("step1");
        const ids = [newVolumeId(), newVolumeId()];
        const failure = new GoogleBooksError("TIMEOUT");
        loadBook.mockRejectedValueOnce(failure);

        await expect(registerStep1(userId, ids)).rejects.toBe(failure);
        expect(await readProgress(userId)).toBe("step1");
        expect(await readRecords(userId)).toEqual([]);
        expect(await readBooks(ids)).toEqual([]);
        expect(await readQuota(userId)).toBe(2);
    });

    it("STEP 1で実際の登録と進捗更新が済んだ後の例外で全件ロールバックする", async () => {
        const userId = await createUser("step1");
        const ids = [newVolumeId(), newVolumeId()];
        const failure = new Error("business transaction failed before commit");
        const transact = db.transaction.bind(db);
        const load = loadBook.getMockImplementation();
        if (!load) throw new Error("Missing fixture for getBook");
        // 本物の利用枠予約Txが完了した後、業務Txだけに途中例外を注入する。
        // スキーマや外部のDBには変更を加えず、本物のPostgreSQLのROLLBACKを確認する。
        loadBook.mockImplementationOnce(async (input) => {
            vi.spyOn(db, "transaction").mockImplementationOnce((work, config) =>
                transact(async (tx) => {
                    await work(tx);
                    const [current] = await tx.select().from(user).where(eq(user.id, userId));
                    const records = await tx
                        .select()
                        .from(readingRecords)
                        .where(eq(readingRecords.userId, userId));
                    expect(current.onboarding_status).toBe("step2");
                    expect(records).toHaveLength(ids.length);
                    throw failure;
                }, config),
            );
            return load(input);
        });

        try {
            await expect(registerStep1(userId, ids)).rejects.toBe(failure);
        } finally {
            vi.restoreAllMocks();
        }
        expect(await readProgress(userId)).toBe("step1");
        expect(await readRecords(userId)).toEqual([]);
        expect(await readBooks(ids)).toEqual([]);
        expect(await readQuota(userId)).toBe(2);
    });

    it("STEP 1の外部検証中にスキップが成立すれば登録はロック後に拒否される", async () => {
        const userId = await createUser("step1");
        const ids = [newVolumeId()];
        const release = pauseBookLoads();
        const registration = registerStep1(userId, ids);
        await vi.waitFor(() => expect(loadBook).toHaveBeenCalledTimes(1));

        await skipOnboardingStep1(userId);
        release();

        await expect(registration).rejects.toBeInstanceOf(InvalidOnboardingStatusError);
        expect(await readProgress(userId)).toBe("completed");
        expect(await readRecords(userId)).toEqual([]);
        expect(await readBooks(ids)).toEqual([]);
        expect(await readQuota(userId)).toBe(1);
    });

    it("STEP 1の登録とスキップが同じ本人行のロックを待つと片方だけ成立する", async () => {
        const userId = await createUser("step1");
        const ids = [newVolumeId(), newVolumeId()];
        const release = pauseBookLoads();
        const registration = registerStep1(userId, ids);
        await vi.waitFor(() => expect(loadBook).toHaveBeenCalledTimes(2));

        await withLocker(async (client) => {
            await client.query('SELECT id FROM "user" WHERE id = $1 FOR UPDATE NOWAIT', [userId]);
            release();
            await waitForBlockedSessions(client, 1);
            const skip = track(skipOnboardingStep1(userId));
            const results = Promise.allSettled([registration, skip]);
            await waitForBlockedSessions(client, 2);
            await client.query("COMMIT");

            const [registered, skipped] = await results;
            if (registered.status === "fulfilled") {
                expect(skipped).toEqual({
                    status: "rejected",
                    reason: expect.any(InvalidOnboardingStatusError),
                });
                expect(await readProgress(userId)).toBe("step2");
                expect(await readRecords(userId)).toHaveLength(2);
                expect(await readBooks(ids)).toHaveLength(2);
            } else {
                expect(registered.reason).toBeInstanceOf(InvalidOnboardingStatusError);
                expect(skipped.status).toBe("fulfilled");
                expect(await readProgress(userId)).toBe("completed");
                expect(await readRecords(userId)).toEqual([]);
                expect(await readBooks(ids)).toEqual([]);
            }
        });
    });
});
