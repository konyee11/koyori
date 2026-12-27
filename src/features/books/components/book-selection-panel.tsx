"use client";

import type { Ref } from "react";
import { CircleAlertIcon } from "lucide-react";
import type { BookSearchEntry } from "@/features/books/types";
import { BOOK_SELECTION_LIMIT } from "@/features/books/hooks/use-book-selection.ts";
import { SelectedBooksPanel } from "@/features/books/components/selected-books-panel.tsx";
import { InlineNotice } from "@/components/ui/inline-notice.tsx";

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
    const hasUnconfirmed = selectedBooks.some((book) =>
        unconfirmedVolumeIds.has(book.googleVolumeId),
    );
    const hasRegistered = selectedBooks.some((book) => book.readingRecordId !== null);

    return (
        <SelectedBooksPanel
            panelRef={panelRef}
            books={selectedBooks.map((book) => ({
                id: book.googleVolumeId,
                title: book.title,
                authors: book.authors,
                thumbnailUrl: book.thumbnailUrl,
                notice: (
                    <>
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
                    </>
                ),
            }))}
            onRemove={onRemove}
            onClear={onClear}
            isInteractionDisabled={isInteractionDisabled}
            limitMessage={
                selectedBooks.length >= BOOK_SELECTION_LIMIT
                    ? `一度に登録できる本は${BOOK_SELECTION_LIMIT}冊までです。`
                    : undefined
            }
            notices={
                <>
                    {registrationError && (
                        <InlineNotice
                            variant="error"
                            heading={registrationError}
                            role="alert"
                            compact
                        />
                    )}
                    {hasUnconfirmed && (
                        <InlineNotice
                            variant="warning"
                            heading="登録状況が未確認の本は、再検索して確認するか、選択を解除してください。"
                            compact
                        />
                    )}
                </>
            }
            collapsedNotice={
                hasRegistered && (
                    <InlineNotice
                        variant="warning"
                        heading="パネルを開いて、登録済みの本の選択を解除してください。"
                        compact
                    />
                )
            }
            confirmLabel={`${selectedBooks.length}冊をまとめて登録する`}
            onConfirm={onRegister}
            isConfirmDisabled={isRegistrationDisabled}
            isConfirmLoading={isSubmitting}
            confirmLoadingLabel="登録状況を確認しています..."
        />
    );
}
