"use client";

import { useId, useState, type Ref } from "react";
import { ChevronDownIcon, ChevronUpIcon, CircleAlertIcon, XIcon } from "lucide-react";
import type { BookSearchEntry } from "@/features/books/types";
import { BOOK_SELECTION_LIMIT } from "@/features/books/hooks/use-book-selection.ts";
import { BookCover } from "@/features/books/components/book-cover.tsx";
import { Button } from "@/components/ui/button.tsx";
import { InlineNotice } from "@/components/ui/inline-notice.tsx";
import "./book-selection-panel.css";

type BookSelectionPanelProps = {
    panelRef?: Ref<HTMLElement>;
    selectedBooks: BookSearchEntry[];
    onRemove: (volumeId: string) => void;
    onClear: () => void;
    registrationError: string | null;
    isSubmitting: boolean;
    unconfirmedVolumeIds: ReadonlySet<string>;
    onRegister: () => void;
    isRegistrationDisabled: boolean;
    isInteractionDisabled: boolean;
};

export function BookSelectionPanel({
    panelRef,
    selectedBooks,
    onRemove,
    onClear,
    registrationError,
    isSubmitting,
    unconfirmedVolumeIds,
    onRegister,
    isRegistrationDisabled,
    isInteractionDisabled,
}: BookSelectionPanelProps) {
    const [isOpen, setIsOpen] = useState(false);
    const contentId = useId();
    const hasUnconfirmed = selectedBooks.some((book) =>
        unconfirmedVolumeIds.has(book.googleVolumeId),
    );
    const hasRegistered = selectedBooks.some((book) => book.readingRecordId !== null);

    return (
        <section
            ref={panelRef}
            tabIndex={-1}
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
                                        {book.readingRecordId !== null && (
                                            <p className="mt-1.5 flex items-start gap-1.5 text-(length:--text-caption) leading-(--leading-label) text-error">
                                                <CircleAlertIcon
                                                    aria-hidden="true"
                                                    className="mt-[calc((1lh-0.875rem)/2)] size-3.5 shrink-0"
                                                />
                                                <span>登録済みです。選択を解除してください。</span>
                                            </p>
                                        )}
                                        {unconfirmedVolumeIds.has(book.googleVolumeId) && (
                                            <p className="mt-1.5 flex items-start gap-1.5 text-(length:--text-caption) leading-(--leading-label) text-warning">
                                                <CircleAlertIcon
                                                    aria-hidden="true"
                                                    className="mt-[calc((1lh-0.875rem)/2)] size-3.5 shrink-0"
                                                />
                                                <span>登録状況を確認できませんでした。</span>
                                            </p>
                                        )}
                                    </div>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        type="button"
                                        aria-label={`${book.title}の選択を解除`}
                                        onClick={() => onRemove(book.googleVolumeId)}
                                        disabled={isInteractionDisabled}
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
                        disabled={selectedBooks.length === 0 || isInteractionDisabled}
                    >
                        すべて解除
                    </Button>
                </div>
            </div>

            {selectedBooks.length >= BOOK_SELECTION_LIMIT && (
                <p className="text-center text-(length:--text-caption) text-muted-foreground">
                    一度に登録できる本は{BOOK_SELECTION_LIMIT}冊までです。
                </p>
            )}

            {registrationError && (
                <InlineNotice variant="error" heading={registrationError} role="alert" compact />
            )}

            {hasUnconfirmed && (
                <InlineNotice
                    variant="warning"
                    heading="登録状況が未確認の本は、再検索して確認するか、選択を解除してください。"
                    compact
                />
            )}
            {!isOpen && hasRegistered && (
                <InlineNotice
                    variant="warning"
                    heading="パネルを開いて、登録済みの本の選択を解除してください。"
                    compact
                />
            )}

            <Button
                type="button"
                onClick={onRegister}
                disabled={isRegistrationDisabled}
                loading={isSubmitting}
                loadingLabel="登録状況を確認しています..."
                className="w-full"
            >
                {selectedBooks.length}冊をまとめて登録する
            </Button>
        </section>
    );
}
