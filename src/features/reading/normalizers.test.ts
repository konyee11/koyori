import { describe, expect, it } from "vitest";

import { toReadingRecordSummary } from "./normalizers";

describe("toReadingRecordSummary", () => {
    const row = {
        recordId: "reading-record",
        googleVolumeId: "volume-id",
        status: "want_to_read",
        finishedAt: null,
        sourceLetterId: null,
    };

    it("未読了記録の表示用属性だけを返す", () => {
        expect(toReadingRecordSummary(row)).toEqual({
            recordId: row.recordId,
            googleVolumeId: row.googleVolumeId,
            status: "want_to_read",
            finishedAt: null,
            hasSourceLetter: false,
        });
    });

    it("読了日時と推薦元の有無を返し、追加の非公開属性は返さない", () => {
        const finishedAt = new Date("2026-12-24T01:00:00Z");
        const finished = {
            ...row,
            status: "finished",
            finishedAt,
            sourceLetterId: "private-source-id",
            userId: "private-user-id",
        };

        expect(toReadingRecordSummary(finished)).toEqual({
            recordId: row.recordId,
            googleVolumeId: row.googleVolumeId,
            status: "finished",
            finishedAt,
            hasSourceLetter: true,
        });
    });

    it("不正なDB読書状態をそのまま返さない", () => {
        expect(() => toReadingRecordSummary({ ...row, status: "unknown" })).toThrow(
            "Unexpected reading record status",
        );
    });
});
