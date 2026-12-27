import { useId, useState, type ReactNode, type Ref } from "react";
import { ChevronDownIcon, ChevronUpIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { BookCover } from "@/features/books/components/book-cover.tsx";
import "./book-selection-panel.css";

type SelectedBook = {
    id: string;
    title: string;
    authors: readonly string[];
    thumbnailUrl: string | null;
    notice?: ReactNode;
};

type SelectedBooksPanelProps = {
    panelRef?: Ref<HTMLElement>;
    books: readonly SelectedBook[];
    onRemove: (id: string) => void;
    onClear: () => void;
    isInteractionDisabled?: boolean;
    limitMessage?: string;
    notices?: ReactNode;
    collapsedNotice?: ReactNode;
    confirmLabel: string;
    onConfirm?: () => void;
    isConfirmDisabled?: boolean;
    isConfirmLoading?: boolean;
    confirmLoadingLabel?: string;
};

export function SelectedBooksPanel({
    panelRef,
    books,
    onRemove,
    onClear,
    isInteractionDisabled,
    limitMessage,
    notices,
    collapsedNotice,
    confirmLabel,
    onConfirm,
    isConfirmDisabled,
    isConfirmLoading,
    confirmLoadingLabel,
}: SelectedBooksPanelProps) {
    const [isOpen, setIsOpen] = useState(false);
    const contentId = useId();

    return (
        <section
            ref={panelRef}
            tabIndex={-1}
            aria-label="選択中の本"
            data-expanded={isOpen}
            className="book-selection-panel mt-auto flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-floating sm:p-4"
        >
            <div className="book-selection-panel-body contents">
                <Button
                    variant="ghost"
                    className="w-full justify-between px-2 font-medium"
                    onClick={() => setIsOpen((prev) => !prev)}
                    aria-expanded={isOpen}
                    aria-controls={contentId}
                    type="button"
                >
                    <span>選択中の本（{books.length}冊）</span>
                    {isOpen ? (
                        <ChevronDownIcon aria-hidden="true" />
                    ) : (
                        <ChevronUpIcon aria-hidden="true" />
                    )}
                </Button>

                <div id={contentId} className="book-selection-details" hidden={!isOpen}>
                    {books.length === 0 ? (
                        <p className="py-3 text-center text-(length:--text-small) text-muted-foreground">
                            選択中の本はありません
                        </p>
                    ) : (
                        <ul className="book-selection-list divide-y divide-border-subtle overflow-y-auto overscroll-contain">
                            {books.map((book) => (
                                <li
                                    key={book.id}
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
                                        {book.notice}
                                    </div>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        type="button"
                                        aria-label={`${book.title}の選択を解除`}
                                        onClick={() => onRemove(book.id)}
                                        disabled={isInteractionDisabled}
                                    >
                                        <XIcon aria-hidden="true" />
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    )}
                    <div className="book-selection-clear flex justify-end">
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={onClear}
                            type="button"
                            disabled={books.length === 0 || isInteractionDisabled}
                        >
                            すべて解除
                        </Button>
                    </div>
                </div>

                {limitMessage && (
                    <p className="text-center text-(length:--text-caption) text-muted-foreground">
                        {limitMessage}
                    </p>
                )}

                {notices}
                {!isOpen && collapsedNotice}
            </div>

            <Button
                type="button"
                onClick={onConfirm}
                disabled={!onConfirm || isConfirmDisabled}
                loading={isConfirmLoading}
                loadingLabel={confirmLoadingLabel}
                className="w-full"
            >
                {confirmLabel}
            </Button>
        </section>
    );
}
