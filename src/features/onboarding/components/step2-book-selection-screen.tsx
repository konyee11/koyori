"use client";

import { CheckIcon, RefreshCwIcon } from "lucide-react";
import { OnboardingBottomActions } from "./onboarding-bottom-actions";
import { OnboardingProgress } from "./onboarding-progress";
import { SelectedBooksPanel } from "@/features/books/components/selected-books-panel.tsx";
import { BOOK_API_REQUEST_LIMIT } from "@/features/books/limits.ts";
import type { GetBooksForDisplayResult } from "@/features/books/services/get-books-for-display.ts";
import type { Step2BookCandidate } from "@/features/onboarding/types.ts";
import {
    BOOK_SELECTION_LIMIT,
    useStep2BookSelection,
} from "@/features/onboarding/hooks/use-step2-book-selection.ts";
import { LibraryBookCover } from "@/features/reading/components/library-book-cover.tsx";
import { useLayoutEffect, useRef, useState } from "react";
import type { completeOnboardingStep2Action } from "@/features/onboarding/actions/complete-step2.ts";
import type { skipOnboardingStep2Action } from "@/features/onboarding/actions/skip-step2.ts";
import { Button } from "@/components/ui/button.tsx";
import { InlineNotice } from "@/components/ui/inline-notice.tsx";
import type { getStep2ResultAction } from "@/features/onboarding/actions/get-step2-result.ts";
import type { refreshStep2BooksAction } from "@/features/onboarding/actions/refresh-step2-books.ts";

type Step2BookSelectionScreenProps = {
    books: Step2BookCandidate[];
    bookFetchStatus: GetBooksForDisplayResult["status"];
    completeOnboardingStep2Action: typeof completeOnboardingStep2Action;
    skipOnboardingStep2Action: typeof skipOnboardingStep2Action;
    getStep2ResultAction: typeof getStep2ResultAction;
    refreshStep2BooksAction: typeof refreshStep2BooksAction;
};

export function Step2BookSelectionScreen(props: Step2BookSelectionScreenProps) {
    const [visit, setVisit] = useState(0);

    useLayoutEffect(() => {
        function handlePageShow(event: PageTransitionEvent) {
            // BFCache復元時も、サーバーの進捗判定を通して未保存の選択を破棄する。
            if (event.persisted) window.location.reload();
        }

        window.addEventListener("pageshow", handlePageShow);
        return () => {
            window.removeEventListener("pageshow", handlePageShow);
            // Next.jsがActivityで画面を保持しても、離脱前の選択は復元しない。
            setVisit((previous) => previous + 1);
        };
    }, []);

    return <Step2BookSelectionSession key={visit} {...props} />;
}

function Step2BookSelectionSession({
    books: initialBooks,
    bookFetchStatus: initialBookFetchStatus,
    completeOnboardingStep2Action,
    skipOnboardingStep2Action,
    getStep2ResultAction,
    refreshStep2BooksAction,
}: Step2BookSelectionScreenProps) {
    const [books, setBooks] = useState(initialBooks);
    const [bookFetchStatus, setBookFetchStatus] = useState(initialBookFetchStatus);
    const { selectedBooks, toggleSelection, removeSelection, clearSelection, isSelected } =
        useStep2BookSelection(books);
    const isSelectionFull = selectedBooks.length >= BOOK_SELECTION_LIMIT;
    const bookTitles = new Map(
        books.map(({ readingRecordId, book }, index) => [
            readingRecordId,
            book?.title ?? `書誌情報未取得の本 ${index + 1}`,
        ]),
    );

    type Operation = "save" | "skip" | "recheck" | "refresh";
    type ActiveOperation = { navigating: boolean; completed: boolean };

    const activeOperationRef = useRef<ActiveOperation | null>(null);
    const submittedIdsRef = useRef<string[]>([]);
    const unconfirmedRef = useRef(false);
    const panelRef = useRef<HTMLElement>(null);
    const recheckButtonRef = useRef<HTMLButtonElement>(null);
    const refreshButtonRef = useRef<HTMLButtonElement>(null);
    const nextRefreshIndexRef = useRef(0);
    const completionRef = useRef<HTMLHeadingElement>(null);
    const [operationError, setOperationError] = useState<string | null>(null);
    const [bookRefreshError, setBookRefreshError] = useState<string | null>(null);
    const [differentCompletion, setDifferentCompletion] = useState<string[] | null>(null);
    const [isUnconfirmed, setIsUnconfirmed] = useState(false);
    const [pending, setPending] = useState<Operation | "navigating" | null>(null);

    useLayoutEffect(() => {
        function invalidateOperation() {
            activeOperationRef.current = null;
        }

        window.addEventListener("pagehide", invalidateOperation);
        return () => {
            window.removeEventListener("pagehide", invalidateOperation);
            // Activityで隠れた場合も、古いActionの応答で更新・遷移しない。
            invalidateOperation();
        };
    }, []);

    useLayoutEffect(() => {
        if (differentCompletion) completionRef.current?.focus();
    }, [differentCompletion]);

    function navigateAfterOperation(
        operation: ActiveOperation,
        path: "/receive" | "/onboarding" | "/login",
    ) {
        window.location.replace(path);
        operation.navigating = true;
        setPending("navigating");
    }

    async function runOperation(kind: Operation) {
        if (activeOperationRef.current) return;
        if (kind === "recheck" ? !unconfirmedRef.current : unconfirmedRef.current) return;

        const operation = { navigating: false, completed: false };
        activeOperationRef.current = operation;
        setPending(kind);

        try {
            if (kind === "recheck") {
                await recheckOnboardingStatus(operation);
                return;
            }
            if (kind === "refresh") {
                await refreshMissingBooks(operation);
                return;
            }

            setOperationError(null);
            // 再確認までに選択が変わっても、送信時の順序と照合する。スキップの期待値は空配列。
            const submittedIds =
                kind === "save" ? selectedBooks.map(({ readingRecordId }) => readingRecordId) : [];
            submittedIdsRef.current = submittedIds;
            const result = await (
                kind === "save"
                    ? completeOnboardingStep2Action(submittedIds)
                    : skipOnboardingStep2Action()
            ).catch(() => null);

            if (activeOperationRef.current !== operation) return;

            if (result?.success) {
                if (kind === "skip") clearSelection();
                navigateAfterOperation(operation, "/receive");
                return;
            }

            if (result?.error.code === "UNAUTHENTICATED") {
                navigateAfterOperation(operation, "/login");
                return;
            }

            setOperationError(
                !result || result.error.code === "INTERNAL_ERROR"
                    ? "処理結果を確認できませんでした。"
                    : result.error.message,
            );

            if (
                !result ||
                result.error.code === "CONFLICT" ||
                result.error.code === "INTERNAL_ERROR"
            ) {
                // 更新を再送せず、進捗と確定済みの内容を読み直す。
                await recheckOnboardingStatus(operation);
            }
        } finally {
            if (
                activeOperationRef.current === operation &&
                !operation.navigating &&
                !operation.completed
            ) {
                activeOperationRef.current = null;
                setPending(null);
            }
        }
    }

    async function recheckOnboardingStatus(operation: ActiveOperation) {
        const result = await getStep2ResultAction().catch(() => null);
        if (activeOperationRef.current !== operation) return;

        if (result?.success) {
            if (result.data.onboardingStatus === "step1") {
                navigateAfterOperation(operation, "/onboarding");
                return;
            }
            if (result.data.onboardingStatus === "completed") {
                const savedIds = result.data.readingRecordIds;
                const submittedIds = submittedIdsRef.current;
                const matches =
                    savedIds.length === submittedIds.length &&
                    savedIds.every((id, index) => id === submittedIds[index]);
                if (matches) {
                    navigateAfterOperation(operation, "/receive");
                } else {
                    operation.completed = true;
                    setDifferentCompletion(savedIds);
                }
                return;
            }
        } else if (result?.error.code === "UNAUTHENTICATED") {
            navigateAfterOperation(operation, "/login");
            return;
        }

        unconfirmedRef.current = !result?.success;
        setIsUnconfirmed(unconfirmedRef.current);
        if (!unconfirmedRef.current && document.activeElement === recheckButtonRef.current) {
            panelRef.current?.focus({ preventScroll: true });
        }
    }

    const isSaving = pending === "save";
    const isSkipping = pending === "skip";
    const isRefreshingBooks = pending === "refresh";
    const isPending = pending !== null;
    const isUpdateBlocked = isPending || isUnconfirmed;

    async function handleSave() {
        if (isUpdateBlocked || selectedBooks.length === 0) return;

        await runOperation("save");
    }

    async function handleSkip() {
        if (isUpdateBlocked) return;

        await runOperation("skip");
    }

    async function refreshMissingBooks(operation: ActiveOperation) {
        // 利用枠を超える候補がある場合も、同じ取得失敗だけで次の候補が待ち続けないようにする。
        const start = nextRefreshIndexRef.current;
        const candidates = [...books.slice(start), ...books.slice(0, start)];
        const missingIds = candidates
            .filter(({ book }) => book === null)
            .slice(0, BOOK_API_REQUEST_LIMIT)
            .map(({ readingRecordId }) => readingRecordId);
        if (missingIds.length === 0) return;

        setBookRefreshError(null);
        const result = await refreshStep2BooksAction(missingIds).catch(() => null);
        if (activeOperationRef.current !== operation) return;

        if (!result?.success) {
            if (result?.error.code === "UNAUTHENTICATED") {
                navigateAfterOperation(operation, "/login");
            } else if (result?.error.code === "CONFLICT") {
                navigateAfterOperation(operation, "/onboarding");
            } else {
                setBookRefreshError(result?.error.message ?? "書誌情報を再取得できませんでした。");
            }
            return;
        }

        setBookFetchStatus(result.data.status);
        if (result.data.status === "completed") {
            const fetchedBooks = new Map(
                result.data.books.map(({ readingRecordId, book }) => [readingRecordId, book]),
            );
            const lastRequestedId = missingIds.at(-1);
            nextRefreshIndexRef.current =
                books.findIndex(({ readingRecordId }) => readingRecordId === lastRequestedId) + 1;
            if (
                document.activeElement === refreshButtonRef.current &&
                books.every(
                    ({ book, readingRecordId }) =>
                        book !== null || fetchedBooks.get(readingRecordId),
                )
            ) {
                panelRef.current?.focus({ preventScroll: true });
            }
            setBooks((previous) =>
                previous.map((candidate) => {
                    const book = fetchedBooks.get(candidate.readingRecordId);
                    return candidate.book === null && book ? { ...candidate, book } : candidate;
                }),
            );
        }
    }

    const missingBooks = books.filter(({ book }) => book === null).length;
    const bookFetchNotice =
        bookFetchStatus === "rate_limited"
            ? "書誌情報の取得上限に達しました"
            : bookFetchStatus === "quota_error"
              ? "書誌情報の取得を開始できませんでした"
              : missingBooks === 0
                ? null
                : missingBooks === books.length
                  ? "書誌情報を取得できませんでした"
                  : "一部の書誌情報を取得できませんでした";

    if (differentCompletion !== null) {
        return (
            <div className="mx-auto flex w-full max-w-(--container-reading) flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
                <h1 ref={completionRef} tabIndex={-1} className="font-heading text-xl">
                    初回設定は完了しています
                </h1>
                <InlineNotice
                    variant="warning"
                    heading="送信した内容と、確定した名刺の内容が異なります。"
                >
                    {differentCompletion.length === 0 ? (
                        <p>現在、名刺に登録されている本はありません。</p>
                    ) : (
                        <>
                            <p>現在の名刺（保存順）</p>
                            <ol className="list-decimal ps-5">
                                {differentCompletion.map((id) => (
                                    <li key={id}>{bookTitles.get(id) ?? "書名を確認できない本"}</li>
                                ))}
                            </ol>
                        </>
                    )}
                </InlineNotice>
                <Button type="button" onClick={() => window.location.replace("/receive")}>
                    利用をはじめる
                </Button>
            </div>
        );
    }

    return (
        <div className="book-selection-screen onboarding-step2-screen mx-auto flex w-full min-w-0 max-w-(--container-reading) flex-1 flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-6 sm:py-10">
            <OnboardingProgress step={2} />
            <h1 className="font-heading text-(length:--text-page-title-mobile) leading-(--leading-heading) tracking-(--tracking-heading) sm:text-(length:--text-page-title)">
                心に残った本を選ぶ
            </h1>
            <p className="text-(length:--text-small) text-muted-foreground">
                登録したい本がほかにもある場合は、利用開始後に読書リストから追加できます。
            </p>

            {bookFetchNotice && (
                <InlineNotice variant="warning" heading={bookFetchNotice} role="status">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p>
                            {bookFetchStatus === "rate_limited" &&
                                "少し時間をおいてから再取得してください。"}
                            書誌情報が未取得の本も選択できます。
                        </p>
                        <Button
                            ref={refreshButtonRef}
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void runOperation("refresh")}
                            disabled={isUpdateBlocked}
                            loading={isRefreshingBooks}
                            loadingLabel="再取得中"
                        >
                            <RefreshCwIcon aria-hidden="true" />
                            再取得
                        </Button>
                    </div>
                </InlineNotice>
            )}
            {bookRefreshError && (
                <InlineNotice variant="error" heading={bookRefreshError} role="alert" compact />
            )}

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
                                    onClick={() => toggleSelection(readingRecordId)}
                                    aria-pressed={selected}
                                    disabled={isPending || (isSelectionFull && !selected)}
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

            <OnboardingBottomActions>
                <SelectedBooksPanel
                    panelRef={panelRef}
                    books={selectedBooks.map(({ readingRecordId, book }) => ({
                        id: readingRecordId,
                        title: bookTitles.get(readingRecordId) ?? "書誌情報未取得の本",
                        authors: book?.authors ?? [],
                        thumbnailUrl: book?.thumbnailUrl ?? null,
                    }))}
                    onRemove={removeSelection}
                    onClear={clearSelection}
                    notices={
                        <>
                            {operationError && (
                                <InlineNotice
                                    variant="error"
                                    heading={operationError}
                                    role="alert"
                                    compact
                                />
                            )}
                            {isUnconfirmed && (
                                <InlineNotice
                                    variant="warning"
                                    heading="初回設定の進捗を確認できませんでした。"
                                    role="status"
                                    compact
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p>保存やスキップを行う前に、進捗を再確認してください。</p>
                                        <Button
                                            ref={recheckButtonRef}
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => void runOperation("recheck")}
                                            disabled={isPending}
                                            loading={pending === "recheck"}
                                            loadingLabel="進捗を確認しています..."
                                        >
                                            進捗を再確認する
                                        </Button>
                                    </div>
                                </InlineNotice>
                            )}
                        </>
                    }
                    limitMessage={
                        isSelectionFull
                            ? `選択できる本は${BOOK_SELECTION_LIMIT}冊までです。`
                            : undefined
                    }
                    confirmLabel={`この${selectedBooks.length}冊を登録してはじめる`}
                    onConfirm={handleSave}
                    isConfirmDisabled={isUpdateBlocked || selectedBooks.length === 0}
                    isConfirmLoading={isSaving}
                    confirmLoadingLabel="選択した本を保存しています..."
                    isInteractionDisabled={isPending}
                />

                <Button
                    type="button"
                    variant="ghost"
                    onClick={handleSkip}
                    className="mx-auto font-normal text-muted-foreground"
                    disabled={isUpdateBlocked}
                    loading={isSkipping}
                    loadingLabel="スキップしています..."
                >
                    後で設定する
                </Button>
            </OnboardingBottomActions>
        </div>
    );
}
