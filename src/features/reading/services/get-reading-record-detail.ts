import type {
    GetReadingRecordDetailInput,
    ReadingRecordSummary,
} from "@/features/reading/types.ts";
import { db } from "@/db/client.ts";
import { books, readingRecords } from "@/db/schema.ts";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { toReadingRecordSummary } from "@/features/reading/normalizers.ts";

/**
 * 認証・初回設定完了済みの本人IDを受け取り、指定した読書記録を取得する。
 * 不正ID・他人所有・不存在は同じnullで返し、DB障害は呼び出し元へ伝える。
 * 外部書誌の取得は行わず、外部APIの障害から読書記録を独立させる。
 */
export async function getReadingRecordDetail(
    input: GetReadingRecordDetailInput,
): Promise<ReadingRecordSummary | null> {
    // UUID形式を先に検証し、不正なURLがDBの型エラーになるのを防ぐ。
    const parsedRecordId = z.uuid().safeParse(input.recordId);
    if (!parsedRecordId.success) {
        return null;
    }

    const [record] = await db
        .select({
            recordId: readingRecords.id,
            googleVolumeId: books.googleVolumeId,
            status: readingRecords.status,
            finishedAt: readingRecords.finishedAt,
            sourceLetterId: readingRecords.sourceLetterId,
        })
        .from(readingRecords)
        .innerJoin(books, eq(readingRecords.bookId, books.id))
        // 記録IDと本人IDを同じSQLで絞り、他人の記録の存在を開示しない。
        .where(
            and(
                eq(readingRecords.userId, input.userId),
                eq(readingRecords.id, parsedRecordId.data),
            ),
        )
        .limit(1);

    if (record === undefined) {
        return null;
    }

    return toReadingRecordSummary(record);
}
