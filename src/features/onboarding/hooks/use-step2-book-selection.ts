"use client";

import type { Step2BookCandidate } from "@/features/onboarding/types.ts";
import { useState } from "react";

export const BOOK_SELECTION_LIMIT = 10;

export function useStep2BookSelection(books: Step2BookCandidate[]) {
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const booksById = new Map(books.map((book) => [book.readingRecordId, book]));
    // 再取得後もIDの順序を保ち、現在の候補から最新の書誌を引く。
    const selectedBooks = selectedIds.flatMap((id) => booksById.get(id) ?? []);

    function toggleSelection(readingRecordId: string) {
        setSelectedIds((previous) => {
            const current = previous.filter((id) => booksById.has(id));
            if (current.includes(readingRecordId)) {
                return current.filter((id) => id !== readingRecordId);
            }

            if (!booksById.has(readingRecordId) || current.length >= BOOK_SELECTION_LIMIT) {
                return previous;
            }

            return [...current, readingRecordId];
        });
    }

    function removeSelection(readingRecordId: string) {
        setSelectedIds((previous) => previous.filter((id) => id !== readingRecordId));
    }

    function clearSelection() {
        setSelectedIds([]);
    }

    function isSelected(readingRecordId: string) {
        return selectedIds.includes(readingRecordId);
    }

    return {
        selectedBooks,
        toggleSelection,
        removeSelection,
        clearSelection,
        isSelected,
    };
}
