import { validateLocalDatabaseUrl } from "@/db/connection-guard.mts";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "@/db/client.ts";
import { user } from "@/db/auth-schema.ts";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { books, profileBooks, readingRecords } from "@/db/schema.ts";
import { randomUUID } from "node:crypto";

validateLocalDatabaseUrl(process.env.DATABASE_URL, "koyori_test");

describe("ProfileBookのDB制約", () => {
    const createdUserIds: string[] = [];
    const createdBookIds: string[] = [];

    async function createUser() {
        const id = randomUUID();
        await db
            .insert(user)
            .values({ id, name: "テストユーザー", email: `${id}@example.invalid` });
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

    function createRecords(userId: string, selectedBooks: { id: string }[]) {
        return db
            .insert(readingRecords)
            .values(
                selectedBooks.map(({ id }) => ({
                    userId,
                    bookId: id,
                    status: "finished" as const,
                    finishedAt: new Date(),
                })),
            )
            .returning();
    }

    afterEach(async () => {
        // 本人Userを先に削除し、読書記録と名刺が連鎖削除されてからテスト用Bookを片付ける。
        if (createdUserIds.length) {
            await db.delete(user).where(inArray(user.id, createdUserIds.splice(0)));
        }
        if (createdBookIds.length) {
            await db.delete(books).where(inArray(books.id, createdBookIds.splice(0)));
        }
    });

    it("他人の読書記録の参照を拒否する", async () => {
        const firstUserId = await createUser();
        const secondUserId = await createUser();
        const [record] = await createRecords(secondUserId, await createBooks(1));

        await expect(
            db.insert(profileBooks).values({
                userId: firstUserId,
                readingRecordId: record.id,
                position: 1,
            }),
        ).rejects.toMatchObject({
            cause: { code: "23503", constraint: "profile_books_reading_record_fk" },
        });
    });

    it("読書記録を削除すると対応する名刺登録だけが消え、欠番が残る", async () => {
        const userId = await createUser();
        const otherUserId = await createUser();
        const fixtureBooks = await createBooks(3);
        const records = await createRecords(userId, fixtureBooks);
        const [otherRecord] = await createRecords(otherUserId, [fixtureBooks[1]]);
        const ownProfiles = records.map(({ id }, index) => ({
            userId,
            readingRecordId: id,
            position: index + 1,
        }));
        const otherProfile = {
            userId: otherUserId,
            readingRecordId: otherRecord.id,
            position: 2,
        };
        await db.insert(profileBooks).values([...ownProfiles, otherProfile]);

        // 同じBookを参照していても、CASCADEの対象は削除したReadingRecordに対応する名刺だけ。
        await db.delete(readingRecords).where(eq(readingRecords.id, records[1].id));

        const profiles = await db
            .select()
            .from(profileBooks)
            .where(inArray(profileBooks.userId, [userId, otherUserId]))
            .orderBy(asc(profileBooks.position));
        expect(profiles).toEqual([ownProfiles[0], otherProfile, ownProfiles[2]]);

        const remainingRecords = await db
            .select()
            .from(readingRecords)
            .where(inArray(readingRecords.userId, [userId, otherUserId]));
        expect(remainingRecords).toHaveLength(3);
        expect(remainingRecords).toEqual(
            expect.arrayContaining([records[0], records[2], otherRecord]),
        );

        const remainingBooks = await db
            .select()
            .from(books)
            .where(inArray(books.id, createdBookIds));
        expect(remainingBooks).toHaveLength(3);
        expect(remainingBooks).toEqual(expect.arrayContaining(fixtureBooks));
    });

    it("位置が異なっても本人の同じ読書記録を再登録できない", async () => {
        const userId = await createUser();
        const [record] = await createRecords(userId, await createBooks(1));
        await db.insert(profileBooks).values({ userId, readingRecordId: record.id, position: 1 });

        await expect(
            db.insert(profileBooks).values({ userId, readingRecordId: record.id, position: 2 }),
        ).rejects.toMatchObject({
            cause: { code: "23505", constraint: "profile_books_user_id_reading_record_id_pk" },
        });
    });

    it("位置1から10を使い切っても別ユーザーは同じ位置を使え、本人の11冊目は拒否される", async () => {
        const userId = await createUser();
        const otherUserId = await createUser();
        const fixtureBooks = await createBooks(11);
        const records = await createRecords(userId, fixtureBooks);
        const [otherRecord] = await createRecords(otherUserId, [fixtureBooks[0]]);
        const positions = records.slice(0, 10).map(({ id }, index) => ({
            userId,
            readingRecordId: id,
            position: index + 1,
        }));
        const otherProfile = { userId: otherUserId, readingRecordId: otherRecord.id, position: 1 };
        await db.insert(profileBooks).values([...positions, otherProfile]);

        // 11冊目には範囲外の位置か、本人がすでに使用中の位置しか指定できない。
        await expect(
            db
                .insert(profileBooks)
                .values({ userId, readingRecordId: records[10].id, position: 1 }),
        ).rejects.toMatchObject({
            cause: { code: "23505", constraint: "profile_books_user_position_unique" },
        });
        await expect(
            db
                .insert(profileBooks)
                .values({ userId, readingRecordId: records[10].id, position: 11 }),
        ).rejects.toMatchObject({
            cause: { code: "23514", constraint: "profile_books_position_range" },
        });

        expect(
            await db
                .select()
                .from(profileBooks)
                .where(eq(profileBooks.userId, userId))
                .orderBy(asc(profileBooks.position)),
        ).toEqual(positions);
        expect(
            await db.select().from(profileBooks).where(eq(profileBooks.userId, otherUserId)),
        ).toEqual([otherProfile]);
    });

    it("下限より小さい位置0を拒否する", async () => {
        const userId = await createUser();
        const [record] = await createRecords(userId, await createBooks(1));

        await expect(
            db.insert(profileBooks).values({ userId, readingRecordId: record.id, position: 0 }),
        ).rejects.toMatchObject({
            cause: { code: "23514", constraint: "profile_books_position_range" },
        });
    });

    it.each(["user_id", "reading_record_id", "position"] as const)(
        "%sへのNULLを拒否する",
        async (column) => {
            const userId = await createUser();
            const [record] = await createRecords(userId, await createBooks(1));

            // Drizzleの型が拒否するNULLをSQLで送信し、PostgreSQL自体が拒否することを確認する。
            await expect(
                db.execute(sql`
            INSERT INTO ${profileBooks} ("user_id", "reading_record_id", "position")
            VALUES (${column === "user_id" ? null : userId},
                    ${column === "reading_record_id" ? null : record.id},
                    ${column === "position" ? null : 1})
        `),
            ).rejects.toMatchObject({ cause: { code: "23502", column } });
        },
    );
});
