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
