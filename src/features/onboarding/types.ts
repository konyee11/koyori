import type { BookDetail } from "@/features/books/types";

export type Step2ReadingRecord = {
    readingRecordId: string;
    googleVolumeId: string;
};

export type Step2BookCandidate = Step2ReadingRecord & {
    book: BookDetail | null;
};

export type Step2Result =
    | { onboardingStatus: "step1" | "step2" }
    | { onboardingStatus: "completed"; readingRecordIds: string[] };

export type Step2BookRefreshResult =
    | { status: "completed"; books: Step2BookCandidate[] }
    | { status: "rate_limited" | "quota_error" };
