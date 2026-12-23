"use client";

import { useId, useState } from "react";
import { ChevronDownIcon, ChevronUpIcon, XIcon } from "lucide-react";
import type { BookSearchResponse } from "@/features/books/types";
import { BookCover } from "@/features/books/components/book-cover.tsx";
import { Button } from "@/components/ui/button.tsx";
import "./book-selection-panel.css";

type BookSelectionPanelProps = {
    selectedBooks: BookSearchResponse["items"];
    onRemove: (volumeId: string) => void;
    onClear: () => void;
};

export function BookSelectionPanel({ selectedBooks, onRemove, onClear }: BookSelectionPanelProps) {
    const [isOpen, setIsOpen] = useState(false);
    const contentId = useId();

    return (
        <section
            aria-label="選択中の本"
            data-expanded={isOpen}
            className="book-selection-panel mt-auto flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-floating sm:p-4"
        >
            <Button
                variant="ghost"
                className="w-full justify-between px-2 font-medium"
                onClick={() => setIsOpen((prev) => !prev)}
                aria-expanded={isOpen}
                aria-controls={contentId}
                type="button"
            >
                <span>選択中の本（{selectedBooks.length}冊）</span>
                {isOpen ? (
                    <ChevronDownIcon aria-hidden="true" />
                ) : (
                    <ChevronUpIcon aria-hidden="true" />
                )}
            </Button>

            <div id={contentId} hidden={!isOpen}>
                {selectedBooks.length === 0 ? (
                    <p className="py-3 text-center text-(length:--text-small) text-muted-foreground">
                        選択中の本はありません
                    </p>
                ) : (
                    <ul className="book-selection-list divide-y divide-border-subtle overflow-y-auto overscroll-contain">
                        {selectedBooks.map((book) => {
                            return (
                                <li
                                    key={book.googleVolumeId}
                                    className="flex min-w-0 items-center gap-3 px-2 py-2"
                                >
                                    <BookCover thumbnailUrl={book.thumbnailUrl} className="w-10" />
                                    <div className="min-w-0 flex-1 wrap-anywhere">
                                        <p className="text-(length:--text-small) font-medium">
                                            {book.title}
                                        </p>
                                        <p className="text-(length:--text-caption) text-muted-foreground">
                                            {book.authors.length > 0
                                                ? book.authors.join("、")
                                                : "著者不明"}
                                        </p>
                                    </div>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        type="button"
                                        aria-label={`${book.title}の選択を解除`}
                                        onClick={() => onRemove(book.googleVolumeId)}
                                    >
                                        <XIcon aria-hidden="true" />
                                    </Button>
                                </li>
                            );
                        })}
                    </ul>
                )}
                <div className="flex justify-end">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onClear}
                        type="button"
                        disabled={selectedBooks.length === 0}
                    >
                        すべて解除
                    </Button>
                </div>
            </div>

            {selectedBooks.length >= 10 && (
                <p className="text-center text-(length:--text-caption) text-muted-foreground">
                    一度に登録できる本は10冊までです。
                </p>
            )}
            {/* 一括登録Actionは次のTASKで接続する。 */}
            <Button type="button" disabled className="w-full">
                {selectedBooks.length}冊をまとめて登録する
            </Button>
        </section>
    );
}
