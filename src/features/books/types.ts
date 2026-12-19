export type BookSearchItem = {
    googleVolumeId: string;
    title: string;
    authors: string[];
    publisher: string | null;
    publishedDate: string | null;
    thumbnailUrl: string | null;
};

export type BookSearchResult = {
    items: BookSearchItem[];
    startIndex: number;
    nextStartIndex: number | null;
};

export type BookDetail = BookSearchItem & {
    isbn10: string | null;
    isbn13: string | null;
    descriptionText: string | null;
};

export type OwnReadingRecord =
    | { readingStatus: null; readingRecordId: null }
    | { readingStatus: "want_to_read" | "finished"; readingRecordId: string };

export type BookSearchResponse = Omit<BookSearchResult, "items"> & {
    items: Array<BookSearchItem & OwnReadingRecord>;
};

export type BookDetailResponse = BookDetail & OwnReadingRecord;
