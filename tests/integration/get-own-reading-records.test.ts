import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { validateLocalDatabaseUrl } from "@/db/connection-guard.mts";
import { getOwnReadingRecords } from "@/features/books/services/get-own-reading-records";
import { db } from "@/db/client";
import { user } from "@/db/auth-schema.ts";
import { eq } from "drizzle-orm";
import { books, readingRecords } from "@/db/schema.ts";
import { randomUUID } from "node:crypto";

validateLocalDatabaseUrl(process.env.DATABASE_URL, "koyori_test");

describe("getOwnReadingRecordsの結合テスト", () => {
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

    let userAId: string;
    let userBId: string;

    let volumeId1: string;
    let volumeId2: string;
    let volumeId3: string;
    let volumeId4: string;
    let volumeId5: string;

    let recordId1: string;
    let recordId2: string;

    beforeEach(async () => {
        // テスト用ユーザーの作成
        userAId = randomUUID();
        userBId = randomUUID();
        createdUserIds.push(userAId, userBId);

        await db.insert(user).values([
            {
                id: userAId,
                name: "本人",
                email: `${userAId}@example.invalid`,
            },
            {
                id: userBId,
                name: "他人",
                email: `${userBId}@example.invalid`,
            },
        ]);

        // テスト用書籍の作成
        volumeId1 = randomUUID();
        volumeId2 = randomUUID();
        volumeId3 = randomUUID();
        volumeId4 = randomUUID();
        volumeId5 = randomUUID();

        const insertedBooks = await db
            .insert(books)
            .values([
                { googleVolumeId: volumeId1 },
                { googleVolumeId: volumeId2 },
                { googleVolumeId: volumeId3 },
                { googleVolumeId: volumeId4 },
                { googleVolumeId: volumeId5 },
            ])
            .returning();

        const bookIdByVolumeId = new Map<string, string>();
        for (const book of insertedBooks) {
            createdBookIds.push(book.id);
            bookIdByVolumeId.set(book.googleVolumeId, book.id);
        }

        // テスト用読書記録の作成
        recordId1 = randomUUID();
        recordId2 = randomUUID();

        await db.insert(readingRecords).values([
            {
                id: recordId1,
                userId: userAId,
                bookId: getBookId(volumeId1),
                status: "finished",
                finishedAt: new Date(),
            },
            {
                id: recordId2,
                userId: userAId,
                bookId: getBookId(volumeId2),
                status: "want_to_read",
                finishedAt: null,
            },
            {
                userId: userBId,
                bookId: getBookId(volumeId1),
                status: "want_to_read",
                finishedAt: null,
            },
            {
                userId: userBId,
                bookId: getBookId(volumeId3),
                status: "finished",
                finishedAt: new Date(),
            },
            {
                userId: userAId,
                bookId: getBookId(volumeId5),
                status: "finished",
                finishedAt: new Date(),
            },
        ]);

        function getBookId(volumeId: string): string {
            const bookId = bookIdByVolumeId.get(volumeId);

            if (bookId === undefined) {
                throw new Error("Test book not found");
            }

            return bookId;
        }
    });

    it("指定した書籍の本人の読書記録のみを取得する", async () => {
        const result = await getOwnReadingRecords(userAId, [
            volumeId1,
            volumeId2,
            volumeId3,
            volumeId4,
        ]);

        expect(result).toEqual(
            new Map([
                [
                    volumeId1,
                    {
                        readingStatus: "finished",
                        readingRecordId: recordId1,
                    },
                ],
                [
                    volumeId2,
                    {
                        readingStatus: "want_to_read",
                        readingRecordId: recordId2,
                    },
                ],
            ]),
        );
    });

    it("指定した書籍の本人の読書記録がない場合、空のMapが返る", async () => {
        const result = await getOwnReadingRecords(userAId, [volumeId3, volumeId4]);
        expect(result).toEqual(new Map());
    });

    it("書籍の指定がない場合、空のMapが返る", async () => {
        const result = await getOwnReadingRecords(userAId, []);
        expect(result).toEqual(new Map());
    });
});
