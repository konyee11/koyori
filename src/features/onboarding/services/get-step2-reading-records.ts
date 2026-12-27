import { db } from "@/db/client.ts";
import { books, readingRecords } from "@/db/schema.ts";
import { and, eq } from "drizzle-orm";

type Step2ReadingRecord = {
    readingRecordId: string;
    googleVolumeId: string;
};

export async function getStep2ReadingRecords(userId: string): Promise<Step2ReadingRecord[]> {
    // 本人の読了済み読書記録を取得する

    return await db
        .select({
            readingRecordId: readingRecords.id,
            googleVolumeId: books.googleVolumeId,
        })
        .from(readingRecords)
        .innerJoin(books, eq(readingRecords.bookId, books.id))
        .where(and(eq(readingRecords.userId, userId), eq(readingRecords.status, "finished")));
}
