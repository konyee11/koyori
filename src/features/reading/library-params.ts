import type { GetReadingRecordsInput } from "./types";

export const LIBRARY_PAGE_SIZE = 12;

export type LibrarySearchParams = {
    tab?: string | string[];
    source?: string | string[];
    page?: string | string[];
};

type LibraryQuery = Omit<GetReadingRecordsInput, "userId">;

/** URLの任意入力を、DB照会に渡せる安全な条件へ変換する。 */
export function parseLibrarySearchParams({ tab, source, page }: LibrarySearchParams): LibraryQuery {
    const parsedPage = typeof page === "string" && /^[0-9]+$/.test(page) ? Number(page) : NaN;
    const pageNumber =
        Number.isSafeInteger(parsedPage) &&
        parsedPage >= 1 &&
        Number.isSafeInteger(LIBRARY_PAGE_SIZE * (parsedPage - 1))
            ? parsedPage
            : 1;

    return {
        status: tab === "finished" ? "finished" : "want_to_read",
        source: source === "letter" ? "letter" : "all",
        page: pageNumber,
    };
}

/** 正規化済みの条件から遷移先を組み立て、画面間でURL形式を統一する。 */
export function getLibraryHref(
    status: LibraryQuery["status"],
    source: LibraryQuery["source"],
    page: number,
): string {
    const tab = status === "finished" ? "finished" : "want-to-read";
    return `/library?tab=${tab}&source=${source}&page=${page}`;
}
