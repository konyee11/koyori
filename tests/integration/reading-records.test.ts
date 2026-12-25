import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";

import { db } from "@/db/client";
import { user } from "@/db/auth-schema";
import { books, readingRecords } from "@/db/schema";
import { validateLocalDatabaseUrl } from "@/db/connection-guard.mts";

validateLocalDatabaseUrl(process.env.DATABASE_URL, "koyori_test");

describe("ReadingRecordのDB制約", () => {
    const createdUserIds: string[] = [];
    const createdBookIds: string[] = [];

    afterEach(async () => {
        // 作成したテストデータのみ削除
        for (const id of createdUserIds.splice(0)) {
            await db.delete(user).where(eq(user.id, id));
        }

        for (const id of createdBookIds.splice(0)) {
            await db.delete(books).where(eq(books.id, id));
        }
    });

    it("読みたい本の読書記録を保存できる", async () => {
        const userId = `issue16-${randomUUID()}`;

        createdUserIds.push(userId);

        await db.insert(user).values({
            id: userId,
            name: "テストユーザー",
            email: `${userId}@example.invalid`,
        });

        const [book] = await db
            .insert(books)
            .values({
                googleVolumeId: `issue16-${randomUUID()}`,
            })
            .returning();

        createdBookIds.push(book.id);

        const [record] = await db
            .insert(readingRecords)
            .values({
                userId,
                bookId: book.id,
                status: "want_to_read",
            })
            .returning();

        expect(record.status).toBe("want_to_read");
        expect(record.createdAt).toBeInstanceOf(Date);
        expect(record.finishedAt).toBeNull();
        expect(record.sourceLetterId).toBeNull();
    });

    it("同じユーザー・書籍の重複登録を拒否する", async () => {
        const userId = `issue16-${randomUUID()}`;
        createdUserIds.push(userId);

        await db.insert(user).values({
            id: userId,
            name: "重複テストユーザー",
            email: `${userId}@example.invalid`,
        });

        const [book] = await db
            .insert(books)
            .values({
                googleVolumeId: `issue16-${randomUUID()}`,
            })
            .returning();

        createdBookIds.push(book.id);

        // 1回目：正常に登録できる
        await db.insert(readingRecords).values({
            userId,
            bookId: book.id,
            status: "want_to_read",
        });

        // 2回目：同じユーザー・書籍なのでUNIQUE違反
        await expect(
            db.insert(readingRecords).values({
                userId,
                bookId: book.id,
                status: "finished",
                finishedAt: new Date(),
            }),
        ).rejects.toMatchObject({
            cause: {
                code: "23505",
                constraint: "reading_records_user_book_unique",
            },
        });

        // 失敗後も最初の記録だけが残っている
        const records = await db
            .select()
            .from(readingRecords)
            .where(eq(readingRecords.userId, userId));

        expect(records).toHaveLength(1);
        expect(records[0].status).toBe("want_to_read");
    });

    it("不正な読書状態と読了日時の組み合わせを拒否する", async () => {
        const userId = `issue16-${randomUUID()}`;
        createdUserIds.push(userId);

        await db.insert(user).values({
            id: userId,
            name: "CHECK制約テストユーザー",
            email: `${userId}@example.invalid`,
        });

        const [book] = await db
            .insert(books)
            .values({
                googleVolumeId: `issue16-${randomUUID()}`,
            })
            .returning();

        createdBookIds.push(book.id);

        // ケース1：存在しない読書状態
        await expect(
            db.insert(readingRecords).values({
                userId,
                bookId: book.id,
                status: "reading",
            }),
        ).rejects.toMatchObject({
            cause: {
                code: "23514",
            },
        });

        // ケース2：読了なのに読了日時がない
        await expect(
            db.insert(readingRecords).values({
                userId,
                bookId: book.id,
                status: "finished",
            }),
        ).rejects.toMatchObject({
            cause: {
                code: "23514",
                constraint: "reading_records_status_finished_at_consistent",
            },
        });

        // ケース3：読みたい状態なのに読了日時がある
        await expect(
            db.insert(readingRecords).values({
                userId,
                bookId: book.id,
                status: "want_to_read",
                finishedAt: new Date(),
            }),
        ).rejects.toMatchObject({
            cause: {
                code: "23514",
                constraint: "reading_records_status_finished_at_consistent",
            },
        });

        // 不正な記録が一件も保存されていない
        const records = await db
            .select()
            .from(readingRecords)
            .where(eq(readingRecords.userId, userId));

        expect(records).toHaveLength(0);
    });

    it("存在しないユーザー・書籍への参照を拒否する", async () => {
        const userId = `issue16-${randomUUID()}`;
        createdUserIds.push(userId);

        await db.insert(user).values({
            id: userId,
            name: "外部キーテストユーザー",
            email: `${userId}@example.invalid`,
        });

        const [book] = await db
            .insert(books)
            .values({
                googleVolumeId: `issue16-${randomUUID()}`,
            })
            .returning();

        createdBookIds.push(book.id);

        // ケース1：存在しないユーザーID
        await expect(
            db.insert(readingRecords).values({
                userId: `missing-${randomUUID()}`,
                bookId: book.id,
                status: "want_to_read",
            }),
        ).rejects.toMatchObject({
            cause: {
                code: "23503",
                constraint: "reading_records_user_id_user_id_fk",
            },
        });

        // ケース2：存在しない書籍ID
        await expect(
            db.insert(readingRecords).values({
                userId,
                bookId: randomUUID(),
                status: "want_to_read",
            }),
        ).rejects.toMatchObject({
            cause: {
                code: "23503",
                constraint: "reading_records_book_id_books_id_fk",
            },
        });

        // 不正な読書記録が保存されていない
        const records = await db
            .select()
            .from(readingRecords)
            .where(eq(readingRecords.userId, userId));

        expect(records).toHaveLength(0);
    });

    it("途中で登録に失敗したらすべてロールバックする", async () => {
        const userId = `issue16-${randomUUID()}`;
        createdUserIds.push(userId);

        await db.insert(user).values({
            id: userId,
            name: "ロールバックテストユーザー",
            email: `${userId}@example.invalid`,
        });

        const [book] = await db
            .insert(books)
            .values({
                googleVolumeId: `issue16-${randomUUID()}`,
            })
            .returning();

        createdBookIds.push(book.id);

        await expect(
            db.transaction(async (tx) => {
                // 1回目：正常に登録
                await tx.insert(readingRecords).values({
                    userId,
                    bookId: book.id,
                    status: "want_to_read",
                });

                // 2回目：同じユーザー・書籍なので失敗
                await tx.insert(readingRecords).values({
                    userId,
                    bookId: book.id,
                    status: "finished",
                    finishedAt: new Date(),
                });
            }),
        ).rejects.toMatchObject({
            cause: {
                code: "23505",
                constraint: "reading_records_user_book_unique",
            },
        });

        // 1回目のINSERTも取り消されたことを確認
        const records = await db
            .select()
            .from(readingRecords)
            .where(eq(readingRecords.userId, userId));

        expect(records).toHaveLength(0);
    });

    it("読了済みの読書記録を保存できる", async () => {
        const userId = `issue16-${randomUUID()}`;
        createdUserIds.push(userId);

        await db.insert(user).values({
            id: userId,
            name: "読了テストユーザー",
            email: `${userId}@example.invalid`,
        });

        const [book] = await db
            .insert(books)
            .values({
                googleVolumeId: `issue16-${randomUUID()}`,
            })
            .returning();

        createdBookIds.push(book.id);

        const finishedAt = new Date();

        const [record] = await db
            .insert(readingRecords)
            .values({
                userId,
                bookId: book.id,
                status: "finished",
                finishedAt,
            })
            .returning();

        expect(record.status).toBe("finished");
        expect(record.finishedAt?.getTime()).toBe(finishedAt.getTime());
        expect(record.sourceLetterId).toBeNull();
    });

    it("異なるユーザーは同じ書籍を登録できる", async () => {
        const firstUserId = `issue16-${randomUUID()}`;
        const secondUserId = `issue16-${randomUUID()}`;

        createdUserIds.push(firstUserId, secondUserId);

        await db.insert(user).values([
            {
                id: firstUserId,
                name: "ユーザーA",
                email: `${firstUserId}@example.invalid`,
            },
            {
                id: secondUserId,
                name: "ユーザーB",
                email: `${secondUserId}@example.invalid`,
            },
        ]);

        const [book] = await db
            .insert(books)
            .values({
                googleVolumeId: `issue16-${randomUUID()}`,
            })
            .returning();

        createdBookIds.push(book.id);

        // ユーザーAが登録
        await db.insert(readingRecords).values({
            userId: firstUserId,
            bookId: book.id,
            status: "want_to_read",
        });

        // ユーザーBも同じ書籍を登録
        await db.insert(readingRecords).values({
            userId: secondUserId,
            bookId: book.id,
            status: "finished",
            finishedAt: new Date(),
        });

        const records = await db
            .select()
            .from(readingRecords)
            .where(eq(readingRecords.bookId, book.id));

        expect(records).toHaveLength(2);

        expect(new Set(records.map((record) => record.userId))).toEqual(
            new Set([firstUserId, secondUserId]),
        );
    });

    it("読了状態に変更しても登録日時を維持する", async () => {
        const userId = `issue16-${randomUUID()}`;
        createdUserIds.push(userId);

        await db.insert(user).values({
            id: userId,
            name: "テストユーザー",
            email: `${userId}@example.invalid`,
        });

        const [book] = await db
            .insert(books)
            .values({
                googleVolumeId: `issue16-${randomUUID()}`,
            })
            .returning();

        createdBookIds.push(book.id);

        const createdAt = new Date("2026-01-01T00:00:00.000Z");
        const finishedAt = new Date("2026-01-02T00:00:00.000Z");

        const [record] = await db
            .insert(readingRecords)
            .values({
                userId,
                bookId: book.id,
                status: "want_to_read",
                createdAt,
            })
            .returning();

        const [updatedRecord] = await db
            .update(readingRecords)
            .set({ status: "finished", finishedAt })
            .where(eq(readingRecords.id, record.id))
            .returning();

        expect(updatedRecord.status).toBe("finished");
        expect(updatedRecord.finishedAt?.getTime()).toBe(finishedAt.getTime());
        expect(updatedRecord.createdAt.getTime()).toBe(createdAt.getTime());
        expect(updatedRecord.createdAt.getTime()).toBe(record.createdAt.getTime());
    });
});
