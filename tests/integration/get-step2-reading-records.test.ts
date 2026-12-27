import { validateLocalDatabaseUrl } from "@/db/connection-guard.mts";
import { afterEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "@/db/client.ts";
import { user } from "@/db/auth-schema.ts";
import { books, readingRecords } from "@/db/schema.ts";
import { inArray } from "drizzle-orm";
import { getStep2ReadingRecords } from "@/features/onboarding/services/get-step2-reading-records.ts";

validateLocalDatabaseUrl(process.env.DATABASE_URL, "koyori_test");

describe("getStep2ReadingRecords", () => {
    const createdUserIds: string[] = [];
    const createdBookIds: string[] = [];

    async function createUser() {
        const id = randomUUID();
        await db.insert(user).values({
            id,
            name: "テストユーザー",
            email: `${id}@example.invalid`,
        });
        createdUserIds.push(id);
        return id;
    }

    async function createBooks(count: number) {
        const rows = await db
            .insert(books)
            .values(Array.from({ length: count }, () => ({ googleVolumeId: randomUUID() })))
            .returning();
        createdBookIds.push(...rows.map(({ id }) => id));
        return rows;
    }

    function createRecords(
        userId: string,
        selectedBooks: { id: string }[],
        status: "finished" | "want_to_read",
    ) {
        return db
            .insert(readingRecords)
            .values(
                selectedBooks.map(({ id }) => ({
                    userId,
                    bookId: id,
                    status,
                    finishedAt: status === "finished" ? new Date() : null,
                })),
            )
            .returning();
    }

    afterEach(async () => {
        if (createdUserIds.length) {
            await db.delete(user).where(inArray(user.id, createdUserIds.splice(0)));
        }
        if (createdBookIds.length) {
            await db.delete(books).where(inArray(books.id, createdBookIds.splice(0)));
        }
    });

    it("本人の読了本の読書記録IDとGoogleVolumeIdを取得できる", async () => {
        const userId = await createUser();
        const book = await createBooks(1);
        const [record] = await createRecords(userId, book, "finished");

        const result = await getStep2ReadingRecords(userId);

        expect(result).toEqual([
            {
                readingRecordId: record.id,
                googleVolumeId: book[0].googleVolumeId,
            },
        ]);
    });

    it("本人の未読本、他人の読了本は取得できない", async () => {
        const userAId = await createUser();
        const userBId = await createUser();
        const [ownFinishedBook, ownUnreadBook, otherFinishedBook] = await createBooks(3);
        const [ownRecord] = await createRecords(userAId, [ownFinishedBook], "finished");
        await createRecords(userAId, [ownUnreadBook], "want_to_read");
        const [otherRecord] = await createRecords(userBId, [otherFinishedBook], "finished");

        const resultA = await getStep2ReadingRecords(userAId);
        const resultB = await getStep2ReadingRecords(userBId);

        expect(resultA).toEqual([
            {
                readingRecordId: ownRecord.id,
                googleVolumeId: ownFinishedBook.googleVolumeId,
            },
        ]);
        expect(resultB).toEqual([
            {
                readingRecordId: otherRecord.id,
                googleVolumeId: otherFinishedBook.googleVolumeId,
            },
        ]);
    });

    it("本人の読書記録が存在しない場合は空配列を返す", async () => {
        const userId = await createUser();

        await expect(getStep2ReadingRecords(userId)).resolves.toEqual([]);
    });

    it("IDを指定すると本人の読了済み記録だけを返し、対象外の本人記録も含めない", async () => {
        const userId = await createUser();
        const otherUserId = await createUser();
        const [target, otherFinished, unread, otherUsers] = await createBooks(4);
        const [wanted] = await createRecords(userId, [target, otherFinished], "finished");
        const [unfinished] = await createRecords(userId, [unread], "want_to_read");
        const [foreign] = await createRecords(otherUserId, [otherUsers], "finished");

        await expect(
            getStep2ReadingRecords(userId, [wanted.id, unfinished.id, foreign.id, randomUUID()]),
        ).resolves.toEqual([{ readingRecordId: wanted.id, googleVolumeId: target.googleVolumeId }]);
        await expect(getStep2ReadingRecords(userId, [])).resolves.toEqual([]);
    });
});
