import type { db } from "@/db/client.ts";
import type { RegisteredFinishedBook } from "@/features/books/types.ts";
import { books, readingRecords } from "@/db/schema.ts";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
    BookAlreadyRegisteredError,
    isReadingRecordRegistrationConflict,
} from "@/features/books/errors.ts";

// 実際のDBクライアントからトランザクションの型を導出する。
type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * 呼び出し元のトランザクション内で、複数の書籍を読了本として一括登録する。
 *
 * 呼び出し元で本人User行のロック、進捗確認、入力検証、
 * 書誌検証が完了していることを前提とする。
 *
 * 自らトランザクションの開始・コミットは行わず、
 * 通常登録とオンボーディングSTEP 1で共通利用できるようにする。
 *
 * @param tx - 呼び出し元の業務トランザクション
 * @param userId - 認証済み本人のユーザーID
 * @param volumeIds - 検証済みの登録対象Volume ID一覧（重複のない1〜10件）
 * @returns 新規登録された読了本の成功結果DTO（コミット前）
 * @throws 既登録の書籍が含まれる場合、またはDB処理・結果の整合性確認に失敗した場合
 */
export async function registerBooksAsFinishedInTransaction(
    tx: DbTransaction,
    userId: string,
    volumeIds: string[],
): Promise<RegisteredFinishedBook[]> {
    // 1. 本人User行のロック取得後、対象書籍の既登録を再確認する。
    // 既登録が1件でも存在すれば全件拒否するため、最大1件だけ取得する。
    const existingRecords = await tx
        .select({
            id: readingRecords.id,
        })
        .from(readingRecords)
        .innerJoin(books, eq(books.id, readingRecords.bookId))
        .where(and(eq(readingRecords.userId, userId), inArray(books.googleVolumeId, volumeIds)))
        .limit(1);

    if (existingRecords.length) {
        throw new BookAlreadyRegisteredError();
    }

    // 2. Bookを一括作成する。
    // 挿入順序を統一して、並行登録時のデッドロック発生リスクを低減する。
    const sortedVolumeIds = [...volumeIds].sort();

    // Volume IDの重複だけを無視し、既存のBookを再利用する。
    await tx
        .insert(books)
        .values(sortedVolumeIds.map((volumeId) => ({ googleVolumeId: volumeId })))
        .onConflictDoNothing({ target: books.googleVolumeId });

    // 3. 新規作成分だけでなく、既存分を含む全Book IDを取得する。
    // INSERT RETURNINGでは競合によって挿入されなかったBookを取得できないため、
    // 別のSELECTで登録対象全冊のBook IDを解決する。
    const resolvedBooks = await tx
        .select({
            id: books.id,
            googleVolumeId: books.googleVolumeId,
        })
        .from(books)
        .where(inArray(books.googleVolumeId, volumeIds));

    if (resolvedBooks.length !== volumeIds.length) {
        throw new Error("Failed to resolve all requested books");
    }

    try {
        // 4. 全書籍のReadingRecordを読了済みとして一括登録する。
        // 推薦元は設定せず、読了日時にはDBのトランザクション開始時刻を使用する。
        // ReadingRecordの競合は無視せず、例外を呼び出し元へ伝播させる。
        const registeredRecords = await tx
            .insert(readingRecords)
            .values(
                resolvedBooks.map((book) => ({
                    userId,
                    bookId: book.id,
                    status: "finished",
                    sourceLetterId: null,
                    finishedAt: sql`now()`,
                })),
            )
            .returning({
                id: readingRecords.id,
                bookId: readingRecords.bookId,
            });

        // 全冊の登録結果が取得できたことを確認する。
        if (resolvedBooks.length !== registeredRecords.length) {
            throw new Error("Failed to register all books");
        }

        // 5. Book IDからGoogle Volume IDを取得するためのMapを作成する。
        // SQLの返却順序に依存せず、Book IDを基準に登録結果と照合する。
        const volumeIdByBookId = new Map(
            resolvedBooks.map((book) => [book.id, book.googleVolumeId]),
        );

        // 6. INSERT RETURNINGで取得した新規記録から成功DTOを構築する。
        // 呼び出し元がコミット成功を確認してからクライアントへ返す。
        return registeredRecords.map((record) => {
            const volumeId = volumeIdByBookId.get(record.bookId);

            if (volumeId === undefined) {
                throw new Error("Volume ID not found for registered reading record");
            }

            return {
                volumeId,
                readingRecordId: record.id,
                readingStatus: "finished",
            };
        });
    } catch (error) {
        if (isReadingRecordRegistrationConflict(error)) {
            throw new BookAlreadyRegisteredError();
        }
        throw error;
    }
}
