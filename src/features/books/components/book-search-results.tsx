import type { BookSearchResponse } from "@/features/books/types";
import { BookSearchResultItem } from "./book-search-result-item";

type BookSearchResultsProps = {
    items: BookSearchResponse["items"];
};

/**
 * 検索結果を書籍ごとの行コンポーネントとして一覧表示する。
 */
export function BookSearchResults({ items }: BookSearchResultsProps) {
    return (
        <ul className="divide-y divide-border">
            {items.map((item) => (
                <BookSearchResultItem key={item.googleVolumeId} item={item} />
            ))}
        </ul>
    );
}
