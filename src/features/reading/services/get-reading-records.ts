import type {
    GetReadingRecordsInput,
    GetReadingRecordsResult,
    ReadingRecordListItem,
} from "@/features/reading/types.ts";
import { db } from "@/db/client.ts";
import { books, readingRecords } from "@/db/schema.ts";
import { and, desc, eq, isNotNull } from "drizzle-orm";

const PAGE_SIZE = 12;

/**
 * 本人の本棚から、指定した読書状態・推薦元条件の1ページ分を取得する。
 *
 * userId は呼び出し元で認証・初回設定完了を確認した本人IDを渡す。
 * この処理はDB上の記録のみを取得し、書誌APIの障害とは切り離す。
 */
export async function getReadingRecords(
    input: GetReadingRecordsInput,
): Promise<GetReadingRecordsResult> {
    // ページが整数でも乗算結果が安全な整数とは限らないため、OFFSETも検証する。
    const offset = PAGE_SIZE * (input.page - 1);
    if (!Number.isSafeInteger(input.page) || input.page < 1 || !Number.isSafeInteger(offset)) {
        throw new Error("Invalid page number");
    }

    const results = await db
        .select({
            recordId: readingRecords.id,
            googleVolumeId: books.googleVolumeId,
            status: readingRecords.status,
            finishedAt: readingRecords.finishedAt,
            sourceLetterId: readingRecords.sourceLetterId,
        })
        .from(readingRecords)
        .innerJoin(books, eq(readingRecords.bookId, books.id))
        .where(
            and(
                eq(readingRecords.userId, input.userId),
                eq(readingRecords.status, input.status),
                input.source === "letter" ? isNotNull(readingRecords.sourceLetterId) : undefined,
            ),
        )
        // 同じ日時の記録でもページ境界の順序を安定させるため、IDを第2条件とする。
        .orderBy(
            input.status === "want_to_read"
                ? desc(readingRecords.createdAt)
                : desc(readingRecords.finishedAt),
            desc(readingRecords.id),
        )
        // 13件目は次ページの有無の判定専用。表示DTOには含めない。
        .limit(PAGE_SIZE + 1)
        .offset(offset);

    const items = results.slice(0, PAGE_SIZE).map<ReadingRecordListItem>((result) => {
        const { recordId, googleVolumeId, sourceLetterId, status, finishedAt } = result;

        // DB上はtext型のため、期待する状態へ絞り込んで型安全に返す。
        if (status !== "want_to_read" && status !== "finished") {
            throw new Error("Unexpected reading record status");
        }
        return {
            recordId,
            googleVolumeId,
            status,
            finishedAt,
            // 非公開の推薦元IDは返さず、封筒マークに必要な有無だけを公開する。
            hasSourceLetter: sourceLetterId !== null,
        };
    });

    const hasNextPage = results.length > PAGE_SIZE;

    // 非絞り込みの1ページ目が空なら、そのタブに記録がないことは確定している。
    // 絞り込み・ページ範囲外による0件の場合だけ存在確認を追加する。
    const needsExistenceCheck = input.source === "letter" || input.page > 1;
    const hasRecordsInTab =
        items.length > 0 || (needsExistenceCheck && (await hasReadingRecordsInTab(input)));

    return {
        items,
        hasNextPage,
        hasRecordsInTab,
    };
}

/** 推薦元やページ条件を外し、同じ本人・タブに記録が1件でも存在するかを確認する。 */
async function hasReadingRecordsInTab(
    input: Pick<GetReadingRecordsInput, "userId" | "status">,
): Promise<boolean> {
    const records = await db
        .select({ id: readingRecords.id })
        .from(readingRecords)
        .where(
            and(eq(readingRecords.userId, input.userId), eq(readingRecords.status, input.status)),
        )
        .limit(1);

    return records.length > 0;
}
