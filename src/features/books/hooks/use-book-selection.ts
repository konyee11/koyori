"use client";

import { useState } from "react";
import type { BookSearchEntry } from "@/features/books/types";

export const BOOK_SELECTION_LIMIT = 10;

export function useBookSelection() {
    const [selectedBooks, setSelectedBooks] = useState<BookSearchEntry[]>([]);

    function toggleSelection(book: BookSearchEntry): void {
        setSelectedBooks((previous) => {
            if (previous.some((selected) => selected.googleVolumeId === book.googleVolumeId)) {
                return previous.filter(
                    (selected) => selected.googleVolumeId !== book.googleVolumeId,
                );
            }

            if (book.readingRecordId !== null || previous.length >= BOOK_SELECTION_LIMIT) {
                return previous;
            }

            return [...previous, book];
        });
    }

    function removeSelection(volumeId: string): void {
        setSelectedBooks((previous) => previous.filter((book) => book.googleVolumeId !== volumeId));
    }

    function clearSelection(): void {
        setSelectedBooks([]);
    }

    function isSelected(volumeId: string): boolean {
        return selectedBooks.some((book) => book.googleVolumeId === volumeId);
    }

    function refreshSelectedBooks(books: BookSearchEntry[]): void {
        if (books.length === 0) return;

        const byVolumeId = new Map(books.map((book) => [book.googleVolumeId, book]));
        // 競合した本も選択に残し、対象と理由を確認してから個別に解除できるようにする。
        setSelectedBooks((previous) =>
            previous.map((book) => byVolumeId.get(book.googleVolumeId) ?? book),
        );
    }

    return {
        selectedBooks,
        toggleSelection,
        removeSelection,
        clearSelection,
        isSelected,
        refreshSelectedBooks,
    };
}
