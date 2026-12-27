import type { BookDetail } from "@/features/books/types";

export type Step2ReadingRecord = {
    readingRecordId: string;
    googleVolumeId: string;
};

export type Step2BookCandidate = Step2ReadingRecord & {
    book: BookDetail | null;
};
