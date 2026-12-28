import { db } from "@/db/client.ts";
import { books, readingRecords } from "@/db/schema.ts";
import { and, eq, inArray } from "drizzle-orm";
import { Step2ReadingRecord } from "@/features/onboarding/types.ts";

export async function getStep2ReadingRecords(
    userId: string,
    readingRecordIds?: string[],
): Promise<Step2ReadingRecord[]> {
    // 本人の読了済み読書記録を取得する

    return await db
        .select({
            readingRecordId: readingRecords.id,
            googleVolumeId: books.googleVolumeId,
        })
        .from(readingRecords)
        .innerJoin(books, eq(readingRecords.bookId, books.id))
        .where(
            and(
                eq(readingRecords.userId, userId),
                eq(readingRecords.status, "finished"),
                readingRecordIds === undefined
                    ? undefined
                    : inArray(readingRecords.id, readingRecordIds),
            ),
        );
}
