import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";

import { user } from "@/db/auth-schema";
import { db } from "@/db/client";
import { validateLocalDatabaseUrl } from "@/db/connection-guard.mts";
import { bookApiRateLimits } from "@/db/schema";
import { getBook } from "@/features/books/services/get-book.ts";
import { getBooksForDisplay } from "@/features/books/services/get-books-for-display.ts";
import { reserveBookApiQuota } from "@/features/books/services/reserve-book-api-quota.ts";
import type { BookDetail } from "@/features/books/types.ts";

// 利用枠の予約は実PostgreSQLで検証し、Google Booksへの通信だけをモックする。
vi.mock("@/features/books/services/get-book.ts", () => ({ getBook: vi.fn() }));

validateLocalDatabaseUrl(process.env.DATABASE_URL, "koyori_test");

it("既存の利用枠を共有し、書誌取得失敗後も予約済みの枠を返却しない", async () => {
    const userId = `display-quota-${randomUUID()}`;
    const book: BookDetail = {
        googleVolumeId: "A",
        title: "テスト書籍",
        authors: [],
        publisher: null,
        publishedDate: null,
        thumbnailUrl: null,
        isbn10: null,
        isbn13: null,
        descriptionText: null,
    };
    const loadBook = vi.mocked(getBook);
    loadBook.mockReset();
    loadBook.mockImplementation(async ({ googleVolumeId }) => {
        if (googleVolumeId === "A") return book;
        throw new Error("UPSTREAM_ERROR");
    });

    await db
        .insert(user)
        .values({ id: userId, name: "表示書誌利用枠テスト", email: `${userId}@example.invalid` });
    try {
        const readLimit = async () => {
            const [limit] = await db
                .select()
                .from(bookApiRateLimits)
                .where(eq(bookApiRateLimits.userId, userId));
            return limit;
        };

        // 別の書籍操作で既に28枠を使用した状態を、同じ予約Serviceで準備する。
        expect(await reserveBookApiQuota(userId, 28)).toBe(true);
        const before = await readLimit();
        expect(before.requestCount).toBe(28);

        await expect(
            getBooksForDisplay({ userId, googleVolumeIds: ["A", "B", "A"] }),
        ).resolves.toEqual({
            status: "completed",
            booksByVolumeId: new Map<string, BookDetail | null>([
                ["A", book],
                ["B", null],
            ]),
        });
        const full = await readLimit();
        expect(full).toEqual({ ...before, requestCount: 30 });
        expect(loadBook).toHaveBeenCalledTimes(2);

        // 失敗した書誌の分も消費済みなので、追加の取得は拒否される。
        await expect(getBooksForDisplay({ userId, googleVolumeIds: ["C"] })).resolves.toEqual({
            status: "rate_limited",
        });
        expect(loadBook).toHaveBeenCalledTimes(2);
        expect(await readLimit()).toEqual(full);
    } finally {
        // テスト専用ユーザーの削除に伴い、利用枠も外部キーで削除される。
        await db.delete(user).where(eq(user.id, userId));
    }
});
