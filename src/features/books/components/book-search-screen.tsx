"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BookSearchForm } from "@/features/books/components/book-search-form";
import { useBookSearch } from "@/features/books/hooks/use-book-search";
import { BookSearchResults } from "@/features/books/components/book-search-results.tsx";
import { InlineLoading } from "@/components/ui/inline-loading.tsx";
import { ErrorState } from "@/components/ui/error-state.tsx";
import { Button } from "@/components/ui/button";
import { InlineNotice } from "@/components/ui/inline-notice.tsx";
import {
    BOOK_SELECTION_LIMIT,
    useBookSelection,
} from "@/features/books/hooks/use-book-selection.ts";
import { BookSelectionPanel } from "@/features/books/components/book-selection-panel.tsx";
import { useNavigationGuard } from "@/components/providers/navigation-guard-provider.tsx";
import { useBookRegistration } from "@/features/books/hooks/use-book-registration.ts";
import { BookRegistrationSuccessPanel } from "@/features/books/components/book-registration-success-panel.tsx";
import type { BookSearchEntry } from "@/features/books/types.ts";
import { registerBooksAsFinishedAction } from "@/features/books/actions/register-books-as-finished.ts";
import { registerOnboardingStep1BooksAction } from "@/features/onboarding/actions/register-step1-books.ts";

type BookSearchScreenProps = {
    mode?: "normal" | "onboarding";
};

export function BookSearchScreen({ mode = "normal" }: BookSearchScreenProps) {
    const [visit, setVisit] = useState(0);

    useLayoutEffect(() => {
        // Next.jsは離脱した画面をActivityで保持する。戻った際に破棄済みの選択や中断した通信を復元しない。
        return () => setVisit((previous) => previous + 1);
    }, []);

    return <BookSearchSession key={visit} mode={mode} />;
}

/** 読了本の検索・選択・登録を、画面に滞在している間だけ保持する。 */
function BookSearchSession({ mode }: Required<BookSearchScreenProps>) {
    const [inputQuery, setInputQuery] = useState("");
    const [unconfirmedVolumeIds, setUnconfirmedVolumeIds] = useState<ReadonlySet<string>>(
        () => new Set(),
    );
    const {
        selectedBooks,
        toggleSelection,
        removeSelection,
        clearSelection,
        isSelected,
        refreshSelectedBooks,
    } = useBookSelection();
    const {
        items,
        nextStartIndex,
        status,
        error,
        search,
        loadMore,
        retry,
        applyReadingRecordUpdates,
        isRetryBlocked,
    } = useBookSearch(applyCurrentBooks);

    const registerAction =
        mode === "normal" ? registerBooksAsFinishedAction : registerOnboardingStep1BooksAction;
    const showReadingRecordLink = mode === "normal";

    const { isSubmitting, registerBooks } = useBookRegistration(registerAction);
    const [registrationError, setRegistrationError] = useState<string | null>(null);
    const [registeredCount, setRegisteredCount] = useState<number | null>(null);
    const registrationPanelRef = useRef<HTMLElement>(null);
    const shouldRestorePanelFocus = useRef(false);
    const isSearchBusy = status === "searching" || status === "loadingMore";
    const hasBlockedSelection = selectedBooks.some(
        (book) => book.readingRecordId !== null || unconfirmedVolumeIds.has(book.googleVolumeId),
    );
    const isRegistrationDisabled =
        selectedBooks.length === 0 ||
        isSubmitting ||
        isSearchBusy ||
        hasBlockedSelection ||
        isRetryBlocked;

    function applyCurrentBooks(books: BookSearchEntry[]): void {
        refreshSelectedBooks(books);
        // 検索・詳細GETで状態を確認できた本だけ、未確認の印を外す。
        setUnconfirmedVolumeIds((previous) => {
            if (!books.some((book) => previous.has(book.googleVolumeId))) return previous;

            const next = new Set(previous);
            for (const book of books) next.delete(book.googleVolumeId);
            return next;
        });
    }

    async function handleRegister(): Promise<void> {
        if (isRegistrationDisabled) return;

        setRegistrationError(null);
        const outcome = await registerBooks({
            books: selectedBooks.map((book) => ({
                volumeId: book.googleVolumeId,
                registrationProof: book.registrationProof,
            })),
        });
        if (outcome === null) return;

        if (outcome.kind === "success") {
            // コミット確認済みのDTOで該当行を同期し、成功確認のための再取得を省く。
            applyReadingRecordUpdates(outcome.books);
            clearSelection();
            if (mode === "normal") {
                switchRegistrationPanel(outcome.books.length);
            } else {
                window.location.replace("/onboarding");
            }
            return;
        }

        setRegistrationError(outcome.message);
        if (outcome.kind === "rechecked") {
            const { confirmed, unconfirmedVolumeIds } = outcome.recheck;
            applyCurrentBooks(confirmed);
            applyReadingRecordUpdates(
                confirmed.map(({ googleVolumeId: volumeId, readingStatus, readingRecordId }) =>
                    readingStatus === null
                        ? { volumeId, readingStatus: null, readingRecordId: null }
                        : { volumeId, readingStatus, readingRecordId },
                ),
            );
            if (unconfirmedVolumeIds.length > 0) {
                setUnconfirmedVolumeIds(
                    (previous) => new Set([...previous, ...unconfirmedVolumeIds]),
                );
            }
        }
    }

    function handleToggleSelection(book: BookSearchEntry) {
        if (
            isSubmitting ||
            (unconfirmedVolumeIds.has(book.googleVolumeId) && !isSelected(book.googleVolumeId))
        ) {
            return;
        }
        setRegisteredCount(null);
        setRegistrationError(null);
        toggleSelection(book);
    }

    function switchRegistrationPanel(count: number | null): void {
        // 登録・閉じる操作でパネルが入れ替わるときは、パネル内にあったフォーカスを引き継ぐ。
        shouldRestorePanelFocus.current =
            registrationPanelRef.current?.contains(document.activeElement) ?? false;
        setRegisteredCount(count);
    }

    useEffect(() => {
        if (!shouldRestorePanelFocus.current) return;
        registrationPanelRef.current?.focus({ preventScroll: true });
        shouldRestorePanelFocus.current = false;
    }, [registeredCount]);

    const { setIsBlocked } = useNavigationGuard();
    const hasUnsavedSelection = selectedBooks.some((book) => book.readingRecordId === null);

    useEffect(() => {
        setIsBlocked(hasUnsavedSelection);
        return () => setIsBlocked(false);
    }, [hasUnsavedSelection, setIsBlocked]);

    return (
        <div className="book-search-screen mx-auto flex w-full min-w-0 max-w-(--container-reading) flex-1 flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-6 sm:py-10">
            <h1 className="font-heading text-(length:--text-page-title-mobile) leading-(--leading-heading) tracking-(--tracking-heading) sm:text-(length:--text-page-title)">
                読了本を登録する
            </h1>

            <BookSearchForm
                query={inputQuery}
                onQueryChange={setInputQuery}
                onSearch={search}
                isSearching={status === "searching"}
                isRetryBlocked={isRetryBlocked}
                isSubmitting={isSubmitting}
            />

            {status === "idle" && (
                <p className="py-8 text-center text-muted-foreground">
                    読了した本を検索してください
                </p>
            )}

            {status === "searching" && (
                <InlineLoading role="status" label="書籍を検索しています..." />
            )}

            {status === "searchError" && (
                <ErrorState
                    className="mx-auto"
                    heading="書籍を検索できませんでした"
                    description={error}
                    role="alert"
                >
                    <Button onClick={retry} disabled={isRetryBlocked || isSubmitting}>
                        もう一度試す
                    </Button>
                </ErrorState>
            )}

            {(status === "success" || status === "loadingMore" || status === "loadMoreError") &&
                items.length > 0 && (
                    <BookSearchResults
                        items={items}
                        isSelected={isSelected}
                        onToggle={handleToggleSelection}
                        isSelectionFull={selectedBooks.length >= BOOK_SELECTION_LIMIT}
                        isSubmitting={isSubmitting}
                        unconfirmedVolumeIds={unconfirmedVolumeIds}
                        showReadingRecordLink={showReadingRecordLink}
                    />
                )}

            {status === "success" && items.length === 0 && nextStartIndex === null && (
                <div className="flex flex-col gap-2 py-8 text-center">
                    <p>該当する本が見つかりませんでした</p>
                    <p className="text-(length:--text-small) text-muted-foreground">
                        書名や著者名を変えて、もう一度検索してください
                    </p>
                </div>
            )}

            {status === "success" && items.length === 0 && nextStartIndex !== null && (
                <p className="py-8 text-center text-muted-foreground">
                    表示できる本がありませんでした
                </p>
            )}

            {status === "success" && nextStartIndex !== null && (
                <Button
                    className="self-center"
                    variant="outline"
                    onClick={loadMore}
                    disabled={isRetryBlocked || isSubmitting}
                >
                    もっと見る
                </Button>
            )}

            {status === "loadingMore" && (
                <InlineLoading role="status" label="書籍を追加取得しています..." />
            )}

            {status === "loadMoreError" && (
                <InlineNotice variant="error" heading="追加取得できませんでした" role="alert">
                    {error}
                    <Button onClick={retry} disabled={isRetryBlocked || isSubmitting}>
                        もう一度試す
                    </Button>
                </InlineNotice>
            )}

            {registeredCount === null ? (
                <BookSelectionPanel
                    panelRef={registrationPanelRef}
                    selectedBooks={selectedBooks}
                    onRemove={(volumeId) => {
                        removeSelection(volumeId);
                        setRegistrationError(null);
                    }}
                    onClear={() => {
                        clearSelection();
                        setRegistrationError(null);
                    }}
                    registrationError={registrationError}
                    isSubmitting={isSubmitting}
                    unconfirmedVolumeIds={unconfirmedVolumeIds}
                    onRegister={handleRegister}
                    isRegistrationDisabled={isRegistrationDisabled}
                />
            ) : (
                <BookRegistrationSuccessPanel
                    panelRef={registrationPanelRef}
                    registeredCount={registeredCount}
                    onClose={() => switchRegistrationPanel(null)}
                />
            )}
        </div>
    );
}
