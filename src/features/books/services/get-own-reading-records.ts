import { db } from "@/db/client.ts";
import { books, readingRecords } from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { OwnReadingRecord } from "@/features/books/types";

/**
 * 指定された書籍に対応する本人の読書記録を一括取得する。
 *
 * 呼び出し元で認証済みの本人IDを渡すこと。
 * 読書記録が存在しない書籍はMapに含めない。
 *
 * @param userId - 認証済みユーザーのID
 * @param googleVolumeIds - 取得対象のGoogle Volume ID一覧
 * @returns Google Volume IDをキーとする読書記録のMap
 * @throws DB照会に失敗した場合、または不正な読書状態を検出した場合
 */
export async function getOwnReadingRecords(
    userId: string,
    googleVolumeIds: string[],
): Promise<Map<string, OwnReadingRecord>> {
    if (googleVolumeIds.length === 0) {
        return new Map<string, OwnReadingRecord>();
    }

    const results = await db
        .select({
            googleVolumeId: books.googleVolumeId,
            readingRecordId: readingRecords.id,
            readingStatus: readingRecords.status,
        })
        .from(books)
        .innerJoin(readingRecords, eq(books.id, readingRecords.bookId))
        .where(
            and(eq(readingRecords.userId, userId), inArray(books.googleVolumeId, googleVolumeIds)),
        );

    const ownReadingRecordMap = new Map<string, OwnReadingRecord>();

    for (const result of results) {
        if (result.readingStatus !== "want_to_read" && result.readingStatus !== "finished") {
            throw new Error("Unexpected reading record status");
        }
        ownReadingRecordMap.set(result.googleVolumeId, {
            readingStatus: result.readingStatus,
            readingRecordId: result.readingRecordId,
        });
    }

    return ownReadingRecordMap;
}
