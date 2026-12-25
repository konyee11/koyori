import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";

import { user } from "@/db/auth-schema";
import { db } from "@/db/client";
import { validateLocalDatabaseUrl } from "@/db/connection-guard.mts";
import { books, readingRecords } from "@/db/schema";
import { getReadingRecordDetail } from "@/features/reading/services/get-reading-record-detail";

validateLocalDatabaseUrl(process.env.DATABASE_URL, "koyori_test");

describe("本人読書記録詳細取得クエリ", () => {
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

    it("本人の読みたい記録を取得する", async () => {
        const userId = await createUser();
        const book = await createBook();
        const [record] = await db
            .insert(readingRecords)
            .values({ userId, bookId: book.id, status: "want_to_read" })
            .returning();

        expect(await getReadingRecordDetail({ userId, recordId: record.id })).toEqual({
            recordId: record.id,
            googleVolumeId: book.googleVolumeId,
            status: "want_to_read",
            finishedAt: null,
            hasSourceLetter: false,
        });
    });

    it("本人の読了記録を取得し、推薦元IDや登録日時を返さない", async () => {
        const userId = await createUser();
        const book = await createBook();
        const finishedAt = new Date("2026-12-24T01:00:00Z");
        // P08の複合FK追加までは、テストDBに限り架空の推薦元IDを使用する。
        const [record] = await db
            .insert(readingRecords)
            .values({
                userId,
                bookId: book.id,
                status: "finished",
                finishedAt,
                sourceLetterId: randomUUID(),
            })
            .returning();

        expect(await getReadingRecordDetail({ userId, recordId: record.id })).toEqual({
            recordId: record.id,
            googleVolumeId: book.googleVolumeId,
            status: "finished",
            finishedAt,
            hasSourceLetter: true,
        });
    });

    it("同じ書籍を本人も登録していても他人の記録を取得できない", async () => {
        const ownerId = await createUser();
        const otherId = await createUser();
        const book = await createBook();

        const [ownRecord, otherRecord] = await db
            .insert(readingRecords)
            .values([
                { userId: ownerId, bookId: book.id, status: "want_to_read" },
                { userId: otherId, bookId: book.id, status: "want_to_read" },
            ])
            .returning();

        expect(
            await getReadingRecordDetail({ userId: ownerId, recordId: ownRecord.id }),
        ).toMatchObject({
            recordId: ownRecord.id,
        });
        expect(
            await getReadingRecordDetail({ userId: ownerId, recordId: otherRecord.id }),
        ).toBeNull();
        expect(
            await getReadingRecordDetail({ userId: otherId, recordId: ownRecord.id }),
        ).toBeNull();
    });

    it("存在しない記録と不正なUUIDを同じnullとして返す", async () => {
        const userId = await createUser();
        expect(await getReadingRecordDetail({ userId, recordId: randomUUID() })).toBeNull();
        expect(await getReadingRecordDetail({ userId, recordId: "invalid-uuid" })).toBeNull();
    });
});
