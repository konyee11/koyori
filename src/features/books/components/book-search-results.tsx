import type { BookSearchEntry } from "@/features/books/types";
import { BookSearchResultItem } from "./book-search-result-item";

type BookSearchResultsProps = {
    items: BookSearchEntry[];
    isSelected: (volumeId: string) => boolean;
    onToggle: (book: BookSearchEntry) => void;
    isSelectionFull: boolean;
    isSubmitting: boolean;
    unconfirmedVolumeIds?: ReadonlySet<string>;
    showReadingRecordLink?: boolean;
};

/**
 * 検索結果を書籍ごとの行コンポーネントとして一覧表示する。
 */
export function BookSearchResults({
    items,
    isSelected,
    onToggle,
    isSelectionFull,
    isSubmitting,
    unconfirmedVolumeIds,
    showReadingRecordLink,
}: BookSearchResultsProps) {
    return (
        <ul aria-label="検索結果" className="divide-y divide-border-subtle">
            {items.map((item) => {
                const selected = isSelected(item.googleVolumeId);
                const isUnconfirmed = unconfirmedVolumeIds?.has(item.googleVolumeId) ?? false;

                const selectionDisabled =
                    item.readingRecordId !== null ||
                    ((isSelectionFull || isUnconfirmed) && !selected) ||
                    isSubmitting;

                return (
                    <BookSearchResultItem
                        key={item.googleVolumeId}
                        item={item}
                        selected={selected}
                        selectionDisabled={selectionDisabled}
                        isUnconfirmed={isUnconfirmed}
                        onToggle={() => onToggle(item)}
                        showReadingRecordLink={showReadingRecordLink}
                    />
                );
            })}
        </ul>
    );
}
