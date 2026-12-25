import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, use } from "react";
import { requireCompletedUser } from "@/features/auth/lib/require-completed-user";
import {
    getBooksForDisplay,
    type GetBooksForDisplayResult,
} from "@/features/books/services/get-books-for-display";
import {
    ReadingRecordDetailLayout,
    ReadingRecordDetailScreen,
    ReadingRecordDetailSkeleton,
} from "@/features/reading/components/reading-record-detail-screen";
import { getReadingRecordDetail } from "@/features/reading/services/get-reading-record-detail";
import type { ReadingRecordSummary } from "@/features/reading/types";

// 即時遷移の検証を無効にする。プリレンダリング自体は実行され得る。
export const instant = false;

export default async function ReadingRecordDetailPage({
    params,
}: {
    params: Promise<{ recordId: string }>;
}) {
    // URLで指定された値ではなく、認証済みの本人IDをクエリへ渡す。
    const user = await requireCompletedUser();
    const { recordId } = await params;

    const readingRecord = await getReadingRecordDetail({ userId: user.id, recordId });

    // 不正ID・不存在・他人所有を同じNOT_FOUNDとして扱い、書誌取得も行わない。
    if (readingRecord === null) {
        notFound();
    }

    // プリレンダリング・先読みでは利用枠を消費しない。
    // headers()だけではランタイムプリレンダリングを止められないため、実リクエストを待つ。
    await connection();

    // 本人の記録を確認した後にだけ、書誌通信を開始する。
    // 戻る導線・読書状態を先に表示するため、ここではPromiseの解決を待たない。
    const booksPromise = getBooksForDisplay({
        userId: user.id,
        googleVolumeIds: [readingRecord.googleVolumeId],
    });

    return (
        <ReadingRecordDetailLayout readingRecord={readingRecord}>
            <Suspense
                key={readingRecord.recordId}
                fallback={<ReadingRecordDetailSkeleton readingRecord={readingRecord} />}
            >
                <ReadingRecordDetailContent
                    readingRecord={readingRecord}
                    booksPromise={booksPromise}
                />
            </Suspense>
        </ReadingRecordDetailLayout>
    );
}

function ReadingRecordDetailContent({
    readingRecord,
    booksPromise,
}: {
    readingRecord: ReadingRecordSummary;
    booksPromise: Promise<GetBooksForDisplayResult>;
}) {
    // Suspense内で同じPromiseを待つため、再レンダリングで書誌通信を重複させない。
    const result = use(booksPromise);
    const book =
        result.status === "completed"
            ? (result.booksByVolumeId.get(readingRecord.googleVolumeId) ?? null)
            : null;

    return (
        <ReadingRecordDetailScreen
            readingRecord={readingRecord}
            book={book}
            bookFetchStatus={result.status}
        />
    );
}
