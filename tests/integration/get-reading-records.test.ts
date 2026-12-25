import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";

import { user } from "@/db/auth-schema";
import { db } from "@/db/client";
import { validateLocalDatabaseUrl } from "@/db/connection-guard.mts";
import { books, readingRecords } from "@/db/schema";
import { getReadingRecords } from "@/features/reading/services/get-reading-records";
import type { GetReadingRecordsInput } from "@/features/reading/types";

validateLocalDatabaseUrl(process.env.DATABASE_URL, "koyori_test");

describe("本人読書リスト取得クエリ", () => {
    const createdUserIds: string[] = [];
    const createdBookIds: string[] = [];

    afterEach(async () => {
        for (const id of createdUserIds.splice(0)) {
            await db.delete(user).where(eq(user.id, id));
        }
        for (const id of createdBookIds.splice(0)) {
            await db.delete(books).where(eq(books.id, id));
        }
    });

    async function createUser() {
        const id = randomUUID();
        createdUserIds.push(id);
        await db
            .insert(user)
            .values({ id, name: "テストユーザー", email: `${id}@example.invalid` });
        return id;
    }

    async function createBook() {
        const [book] = await db.insert(books).values({ googleVolumeId: randomUUID() }).returning();
        createdBookIds.push(book.id);
        return book;
    }

    type RecordOptions = Pick<
        typeof readingRecords.$inferInsert,
        "status" | "finishedAt" | "createdAt" | "sourceLetterId"
    >;

    async function createRecord(userId: string, options: RecordOptions) {
        const book = await createBook();
        const [record] = await db
            .insert(readingRecords)
            .values({ userId, bookId: book.id, ...options })
            .returning();
        return { record, book };
    }

    const registrationTime = new Date("2026-01-01T00:00:00Z");
    const newerRegistrationTime = new Date("2026-01-02T00:00:00Z");
    const finishedTime = new Date("2026-02-01T00:00:00Z");
    const newerFinishedTime = new Date("2026-02-02T00:00:00Z");

    function inputFor(userId: string, overrides: Partial<GetReadingRecordsInput> = {}) {
        return {
            userId,
            status: "want_to_read",
            source: "all",
            page: 1,
            ...overrides,
        } satisfies GetReadingRecordsInput;
    }

    it("同一書籍の他人の記録を返さず、本人・タブの表示に必要な属性だけを返す", async () => {
        const ownerId = await createUser();
        const otherId = await createUser();

        const { record, book } = await createRecord(ownerId, {
            status: "want_to_read",
            createdAt: registrationTime,
        });

        await db.insert(readingRecords).values({
            userId: otherId,
            bookId: book.id,
            status: "want_to_read",
        });

        await createRecord(ownerId, {
            status: "finished",
            finishedAt: finishedTime,
        });

        const result = await getReadingRecords(inputFor(ownerId));

        expect(result).toEqual({
            items: [
                {
                    recordId: record.id,
                    googleVolumeId: book.googleVolumeId,
                    status: "want_to_read",
                    finishedAt: null,
                    hasSourceLetter: false,
                },
            ],
            hasNextPage: false,
            hasRecordsInTab: true,
        });
    });

    it("読んでみるを登録日時の降順・同日時の場合はIDの降順で2ページに分ける", async () => {
        const ownerId = await createUser();

        // 同一日時がページ境界をまたぐ場合も、ID順を用いて安定させる。
        const tiedIds: string[] = [];
        for (let index = 0; index < 12; index++) {
            const { record } = await createRecord(ownerId, {
                status: "want_to_read",
                createdAt: registrationTime,
            });
            tiedIds.push(record.id);
        }
        const { record: latest } = await createRecord(ownerId, {
            status: "want_to_read",
            createdAt: newerRegistrationTime,
        });

        const expectedIds = [latest.id, ...tiedIds.sort().reverse()];
        const first = await getReadingRecords(inputFor(ownerId));
        const second = await getReadingRecords(inputFor(ownerId, { page: 2 }));
        const third = await getReadingRecords(inputFor(ownerId, { page: 3 }));

        expect(first.items.map((item) => item.recordId)).toEqual(expectedIds.slice(0, 12));
        expect(first.hasNextPage).toBe(true);
        expect(second.items.map((item) => item.recordId)).toEqual(expectedIds.slice(12));
        expect(second.hasNextPage).toBe(false);
        expect(third).toEqual({ items: [], hasNextPage: false, hasRecordsInTab: true });
    });

    it("読み終わったを登録日時ではなく読了登録日時とIDの降順で並べる", async () => {
        const ownerId = await createUser();

        const { record: olderFinish } = await createRecord(ownerId, {
            status: "finished",
            createdAt: newerRegistrationTime,
            finishedAt: finishedTime,
        });
        const { record: latestFinish } = await createRecord(ownerId, {
            status: "finished",
            createdAt: registrationTime,
            finishedAt: newerFinishedTime,
        });
        const { record: tiedFinish } = await createRecord(ownerId, {
            status: "finished",
            createdAt: newerRegistrationTime,
            finishedAt: newerFinishedTime,
        });

        const result = await getReadingRecords(inputFor(ownerId, { status: "finished" }));
        expect(result.items.map((item) => item.recordId)).toEqual([
            ...[latestFinish.id, tiedFinish.id].sort().reverse(),
            olderFinish.id,
        ]);
        expect(result.items.map((item) => item.finishedAt)).toEqual([
            newerFinishedTime,
            newerFinishedTime,
            finishedTime,
        ]);
    });

    it("表示件数がちょうど12件なら次ページなしと判定する", async () => {
        const ownerId = await createUser();
        for (let index = 0; index < 12; index++) {
            await createRecord(ownerId, { status: "want_to_read" });
        }

        const result = await getReadingRecords(inputFor(ownerId));
        expect(result.items).toHaveLength(12);
        expect(result.hasNextPage).toBe(false);
        expect(result.hasRecordsInTab).toBe(true);
    });

    it("推薦元ありの条件をページング前に適用し、推薦元IDを返さない", async () => {
        const ownerId = await createUser();

        // P08で推薦元の複合FKを追加するまでは、テストに限り架空の推薦元IDを使用する。
        // 本番業務処理ではこの段階でsourceLetterIdに非NULLを書き込まない。
        const letterRecordIds: string[] = [];
        for (let index = 0; index < 13; index++) {
            const { record } = await createRecord(ownerId, {
                status: "want_to_read",
                createdAt: registrationTime,
                sourceLetterId: randomUUID(),
            });
            letterRecordIds.push(record.id);
        }
        // 絞り込み前の先頭を占める推薦元なしの記録を作る。
        await createRecord(ownerId, {
            status: "want_to_read",
            createdAt: newerRegistrationTime,
        });

        const expected = letterRecordIds.sort().reverse();
        const first = await getReadingRecords(inputFor(ownerId, { source: "letter" }));
        const second = await getReadingRecords(inputFor(ownerId, { source: "letter", page: 2 }));

        expect(first.items.map((item) => item.recordId)).toEqual(expected.slice(0, 12));
        expect(first.hasNextPage).toBe(true);
        expect(second.items.map((item) => item.recordId)).toEqual(expected.slice(12));
        expect(second.hasNextPage).toBe(false);
        for (const item of [...first.items, ...second.items]) {
            expect(item.hasSourceLetter).toBe(true);
            expect(item).not.toHaveProperty("sourceLetterId");
            expect(item).not.toHaveProperty("createdAt");
        }

        const all = await getReadingRecords(inputFor(ownerId));
        expect(all.items[0].hasSourceLetter).toBe(false);
        expect(all.items[1].hasSourceLetter).toBe(true);
    });

    it("推薦元による絞り込み結果の0件と、タブ自体の0件を区別する", async () => {
        const ownerId = await createUser();
        const otherId = await createUser();
        await createRecord(ownerId, { status: "want_to_read" });
        await createRecord(otherId, { status: "finished", finishedAt: finishedTime });

        expect(await getReadingRecords(inputFor(ownerId, { source: "letter" }))).toEqual({
            items: [],
            hasNextPage: false,
            hasRecordsInTab: true,
        });
        expect(await getReadingRecords(inputFor(ownerId, { status: "finished" }))).toEqual({
            items: [],
            hasNextPage: false,
            hasRecordsInTab: false,
        });
        expect(
            await getReadingRecords(inputFor(ownerId, { status: "finished", source: "letter" })),
        ).toEqual({
            items: [],
            hasNextPage: false,
            hasRecordsInTab: false,
        });
        expect(await getReadingRecords(inputFor(ownerId, { status: "finished", page: 2 }))).toEqual(
            {
                items: [],
                hasNextPage: false,
                hasRecordsInTab: false,
            },
        );
    });

    it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER])(
        "不正なページ番号 %s を拒否する",
        async (page) => {
            await expect(getReadingRecords(inputFor(randomUUID(), { page }))).rejects.toThrow(
                "Invalid page number",
            );
        },
    );
});
