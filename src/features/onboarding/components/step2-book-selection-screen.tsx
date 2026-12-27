"use client";

import { CheckIcon } from "lucide-react";
import { SelectedBooksPanel } from "@/features/books/components/selected-books-panel.tsx";
import type { Step2BookCandidate } from "@/features/onboarding/types.ts";
import {
    BOOK_SELECTION_LIMIT,
    useStep2BookSelection,
} from "@/features/onboarding/hooks/use-step2-book-selection.ts";
import { LibraryBookCover } from "@/features/reading/components/library-book-cover.tsx";

type Step2BookSelectionScreenProps = {
    books: Step2BookCandidate[];
};

export function Step2BookSelectionScreen({ books }: Step2BookSelectionScreenProps) {
    const { selectedBooks, toggleSelection, removeSelection, clearSelection, isSelected } =
        useStep2BookSelection();
    const isSelectionFull = selectedBooks.length >= BOOK_SELECTION_LIMIT;
    const bookTitles = new Map(
        books.map(({ readingRecordId, book }, index) => [
            readingRecordId,
            book?.title ?? `書誌情報未取得の本 ${index + 1}`,
        ]),
    );

    return (
        <div className="book-selection-screen mx-auto flex w-full min-w-0 max-w-(--container-reading) flex-1 flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-6 sm:py-10">
            <h1 className="font-heading text-(length:--text-page-title-mobile) leading-(--leading-heading) tracking-(--tracking-heading) sm:text-(length:--text-page-title)">
                心に残った本を選ぶ
            </h1>
            <p className="text-(length:--text-small) text-muted-foreground">
                登録したい本がほかにもある場合は、利用開始後に読書リストから追加できます。
            </p>

            {books.length === 0 ? (
                <p className="py-8 text-center text-muted-foreground">読み終わった本はありません</p>
            ) : (
                <ul className="grid grid-cols-2 gap-3 min-[420px]:grid-cols-3 sm:grid-cols-4 sm:gap-4">
                    {books.map((candidate) => {
                        const { readingRecordId, book } = candidate;
                        const selected = isSelected(readingRecordId);

                        return (
                            <li key={readingRecordId} className="min-w-0">
                                <button
                                    type="button"
                                    aria-label={bookTitles.get(readingRecordId)}
                                    onClick={() => toggleSelection(candidate)}
                                    aria-pressed={selected}
                                    disabled={isSelectionFull && !selected}
                                    className="relative block w-full rounded-md border border-transparent p-2 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 disabled:hover:bg-transparent aria-pressed:border-primary"
                                >
                                    <LibraryBookCover book={book} hasSourceLetter={false} />
                                    {selected && (
                                        <span className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full border border-card bg-primary text-primary-foreground">
                                            <CheckIcon aria-hidden="true" className="size-4" />
                                        </span>
                                    )}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}

            <SelectedBooksPanel
                books={selectedBooks.map(({ readingRecordId, book }) => ({
                    id: readingRecordId,
                    title: bookTitles.get(readingRecordId) ?? "書誌情報未取得の本",
                    authors: book?.authors ?? [],
                    thumbnailUrl: book?.thumbnailUrl ?? null,
                }))}
                onRemove={removeSelection}
                onClear={clearSelection}
                limitMessage={
                    isSelectionFull
                        ? `選択できる本は${BOOK_SELECTION_LIMIT}冊までです。`
                        : undefined
                }
                confirmLabel={`この${selectedBooks.length}冊を登録してはじめる`}
            />
        </div>
    );
}
