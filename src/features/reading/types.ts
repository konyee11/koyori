export type ReadingRecordListItem = {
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
    items: ReadingRecordListItem[];
    hasNextPage: boolean;
    hasRecordsInTab: boolean;
};
