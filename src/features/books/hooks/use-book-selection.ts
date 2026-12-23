"use client";

import { useState } from "react";
import type { BookSearchResponse } from "@/features/books/types";

type SelectedBook = BookSearchResponse["items"][number];

export function useBookSelection() {
    const [selectedBooks, setSelectedBooks] = useState<SelectedBook[]>([]);

    // 選択・解除の処理
    function toggleSelection(book: SelectedBook): void {
        setSelectedBooks((prev) => {
            // 選択済みなら解除する
            if (prev.some((v) => v.googleVolumeId === book.googleVolumeId)) {
                return prev.filter((v) => v.googleVolumeId !== book.googleVolumeId);
            }

            // 登録済み、または上限に達している場合は変更しない
            if (book.readingRecordId !== null || prev.length >= 10) {
                return prev;
            }

            // 未選択の本を末尾に追加する
            return [...prev, book];
        });
    }

    // 個別解除の処理
    function removeSelection(volumeId: string) {
        setSelectedBooks((prev) => {
            return prev.filter((v) => v.googleVolumeId !== volumeId);
        });
    }

    // 全解除の処理
    function clearSelection() {
        setSelectedBooks([]);
    }

    // 選択済みの判定
    function isSelected(volumeId: string): boolean {
        return selectedBooks.some((v) => v.googleVolumeId === volumeId);
    }

    // 必要な状態と関数を返す
    return {
        selectedBooks,
        toggleSelection,
        removeSelection,
        clearSelection,
        isSelected,
    };
}
