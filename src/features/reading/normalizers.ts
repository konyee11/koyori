import type { ReadingRecordSummary } from "@/features/reading/types.ts";

type ReadingRecordRow = {
    recordId: string;
    googleVolumeId: string;
    status: string;
    finishedAt: Date | null;
    sourceLetterId: string | null;
};

/**
 * DBの読書記録を一覧・詳細で共通利用できる表示用DTOへ変換する。
 * text型の読書状態は実行時に検証し、推薦元IDなどの非公開属性は返さない。
 */
export function toReadingRecordSummary(record: ReadingRecordRow): ReadingRecordSummary {
    const { recordId, googleVolumeId, status, finishedAt, sourceLetterId } = record;
    if (status !== "want_to_read" && status !== "finished") {
        throw new Error("Unexpected reading record status");
    }
    // 返却するプロパティを明示し、取得列が増えても不用意に情報を返さない。
    return {
        recordId,
        googleVolumeId,
        status,
        finishedAt,
        hasSourceLetter: sourceLetterId !== null,
    };
}
