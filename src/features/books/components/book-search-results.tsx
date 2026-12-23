import type { BookSearchResponse } from "@/features/books/types";
import { BookSearchResultItem } from "./book-search-result-item";

type BookSearchResultsProps = {
    items: BookSearchResponse["items"];
    isSelected: (volumeId: string) => boolean;
    onToggle: (book: BookSearchResponse["items"][number]) => void;
    isSelectionFull: boolean;
};

/**
 * 検索結果を書籍ごとの行コンポーネントとして一覧表示する。
 */
export function BookSearchResults({
    items,
    isSelected,
    onToggle,
    isSelectionFull,
}: BookSearchResultsProps) {
    return (
        <ul className="divide-y divide-border-subtle">
            {items.map((item) => {
                const selected = isSelected(item.googleVolumeId);

                const selectionDisabled =
                    item.readingRecordId !== null || (isSelectionFull && !selected);

                return (
                    <BookSearchResultItem
                        key={item.googleVolumeId}
                        item={item}
                        selected={selected}
                        selectionDisabled={selectionDisabled}
                        onToggle={() => onToggle(item)}
                    />
                );
            })}
        </ul>
    );
}
