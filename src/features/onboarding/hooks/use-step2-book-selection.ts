"use client";

import type { Step2BookCandidate } from "@/features/onboarding/types.ts";
import { useState } from "react";

export const BOOK_SELECTION_LIMIT = 10;

export function useStep2BookSelection() {
    const [selectedBooks, setSelectedBooks] = useState<Step2BookCandidate[]>([]);

    function toggleSelection(book: Step2BookCandidate) {
        setSelectedBooks((previous) => {
            if (previous.some((selected) => selected.readingRecordId === book.readingRecordId)) {
                return previous.filter(
                    (selected) => selected.readingRecordId !== book.readingRecordId,
                );
            }

            if (previous.length >= BOOK_SELECTION_LIMIT) {
                return previous;
            }

            return [...previous, book];
        });
    }

    function removeSelection(readingRecordId: string) {
        setSelectedBooks((previous) =>
            previous.filter((book) => book.readingRecordId !== readingRecordId),
        );
    }

    function clearSelection() {
        setSelectedBooks([]);
    }

    function isSelected(readingRecordId: string) {
        return selectedBooks.some((book) => book.readingRecordId === readingRecordId);
    }

    return {
        selectedBooks,
        toggleSelection,
        removeSelection,
        clearSelection,
        isSelected,
    };
}
