import type { BookDetail } from "@/features/books/types.ts";

export type ReadingRecordSummary = {
    recordId: string;
    googleVolumeId: string;
    status: "want_to_read" | "finished";
    finishedAt: Date | null;
    hasSourceLetter: boolean;
};

export type GetReadingRecordsInput = {
    userId: string;
    status: "want_to_read" | "finished";
    source: "all" | "letter";
    page: number;
};

export type GetReadingRecordsResult = {
    items: ReadingRecordSummary[];
    hasNextPage: boolean;
    hasRecordsInTab: boolean;
};

export type GetReadingRecordDetailInput = {
    userId: string;
    recordId: string;
};

export type LibraryItem = ReadingRecordSummary & {
    book: BookDetail | null;
};
