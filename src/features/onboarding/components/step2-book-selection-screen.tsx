"use client";

import { CheckIcon, RefreshCwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { SelectedBooksPanel } from "@/features/books/components/selected-books-panel.tsx";
import type { GetBooksForDisplayResult } from "@/features/books/services/get-books-for-display.ts";
import type { Step2BookCandidate } from "@/features/onboarding/types.ts";
import {
    BOOK_SELECTION_LIMIT,
    useStep2BookSelection,
} from "@/features/onboarding/hooks/use-step2-book-selection.ts";
import { LibraryBookCover } from "@/features/reading/components/library-book-cover.tsx";
import { useLayoutEffect, useRef, useState, useTransition } from "react";
import type { completeOnboardingStep2Action } from "@/features/onboarding/actions/complete-step2.ts";
import type { skipOnboardingStep2Action } from "@/features/onboarding/actions/skip-step2.ts";
import { Button } from "@/components/ui/button.tsx";
import { InlineNotice } from "@/components/ui/inline-notice.tsx";
import type { getOnboardingStatusAction } from "@/features/onboarding/actions/get-onboarding-status.ts";

type Step2BookSelectionScreenProps = {
    books: Step2BookCandidate[];
    bookFetchStatus: GetBooksForDisplayResult["status"];
    completeOnboardingStep2Action: typeof completeOnboardingStep2Action;
    skipOnboardingStep2Action: typeof skipOnboardingStep2Action;
    getOnboardingStatusAction: typeof getOnboardingStatusAction;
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
    books,
    bookFetchStatus,
    completeOnboardingStep2Action,
    skipOnboardingStep2Action,
    getOnboardingStatusAction,
}: Step2BookSelectionScreenProps) {
    const { selectedBooks, toggleSelection, removeSelection, clearSelection, isSelected } =
        useStep2BookSelection(books);
    const isSelectionFull = selectedBooks.length >= BOOK_SELECTION_LIMIT;
    const bookTitles = new Map(
        books.map(({ readingRecordId, book }, index) => [
            readingRecordId,
            book?.title ?? `書誌情報未取得の本 ${index + 1}`,
        ]),
    );

    type Operation = "save" | "skip" | "recheck";
    type ActiveOperation = { navigating: boolean };

    const activeOperationRef = useRef<ActiveOperation | null>(null);
    const unconfirmedRef = useRef(false);
    const panelRef = useRef<HTMLElement>(null);
    const recheckButtonRef = useRef<HTMLButtonElement>(null);
    const [operationError, setOperationError] = useState<string | null>(null);
    const [isUnconfirmed, setIsUnconfirmed] = useState(false);
    const [pending, setPending] = useState<Operation | "navigating" | null>(null);
    const router = useRouter();
    const [isRefreshingBooks, startRefresh] = useTransition();
    const refreshingBooksRef = useRef(false);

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
        if (!isRefreshingBooks) refreshingBooksRef.current = false;
    }, [isRefreshingBooks]);

    function navigateAfterOperation(
        operation: ActiveOperation,
        path: "/receive" | "/onboarding" | "/login",
    ) {
        window.location.replace(path);
        operation.navigating = true;
        setPending("navigating");
    }

    async function runOperation(kind: Operation) {
        if (activeOperationRef.current || refreshingBooksRef.current) return;
        if (kind === "recheck" ? !unconfirmedRef.current : unconfirmedRef.current) return;

        const operation = { navigating: false };
        activeOperationRef.current = operation;
        setPending(kind);

        try {
            if (kind === "recheck") {
                await recheckOnboardingStatus(operation);
                return;
            }

            setOperationError(null);
            const result = await (
                kind === "save"
                    ? completeOnboardingStep2Action(
                          selectedBooks.map((book) => book.readingRecordId),
                      )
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
                // コミット済みの場合や別タブでの進行を考慮し、更新を再送せず進捗だけ読み直す。
                await recheckOnboardingStatus(operation);
            }
        } finally {
            if (activeOperationRef.current === operation && !operation.navigating) {
                activeOperationRef.current = null;
                setPending(null);
            }
        }
    }

    async function recheckOnboardingStatus(operation: ActiveOperation) {
        const result = await getOnboardingStatusAction().catch(() => null);
        if (activeOperationRef.current !== operation) return;

        if (result?.success) {
            if (result.data === "step1") {
                navigateAfterOperation(operation, "/onboarding");
                return;
            }
            if (result.data === "completed") {
                navigateAfterOperation(operation, "/receive");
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
    const isPending = pending !== null || isRefreshingBooks;
    const isUpdateBlocked = isPending || isUnconfirmed;

    async function handleSave() {
        if (isUpdateBlocked || selectedBooks.length === 0) return;

        await runOperation("save");
    }

    async function handleSkip() {
        if (isUpdateBlocked) return;

        await runOperation("skip");
    }

    function handleRefreshBooks() {
        if (activeOperationRef.current || refreshingBooksRef.current) return;

        refreshingBooksRef.current = true;
        startRefresh(() => router.refresh());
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

    return (
        <div className="book-selection-screen mx-auto flex w-full min-w-0 max-w-(--container-reading) flex-1 flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-6 sm:py-10">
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
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleRefreshBooks}
                            disabled={pending !== null}
                            loading={isRefreshingBooks}
                            loadingLabel="再取得中"
                        >
                            <RefreshCwIcon aria-hidden="true" />
                            再取得
                        </Button>
                    </div>
                </InlineNotice>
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
                disabled={isUpdateBlocked}
                loading={isSkipping}
                loadingLabel="スキップしています..."
            >
                後で設定する
            </Button>
        </div>
    );
}
