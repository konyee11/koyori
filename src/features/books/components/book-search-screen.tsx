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
import { skipOnboardingStep1Action } from "@/features/onboarding/actions/skip-step1.ts";
import { OnboardingBottomActions } from "@/features/onboarding/components/onboarding-bottom-actions.tsx";
import { OnboardingProgress } from "@/features/onboarding/components/onboarding-progress.tsx";
import { SkipStep1Button } from "@/features/onboarding/components/skip-step1-button.tsx";
import { getOnboardingStatusAction } from "@/features/onboarding/actions/get-onboarding-status.ts";

type BookSearchScreenProps = {
    mode?: "normal" | "onboarding";
};

export function BookSearchScreen({ mode = "normal" }: BookSearchScreenProps) {
    const [visit, setVisit] = useState(0);

    useLayoutEffect(() => {
        // Next.jsは離脱した画面をActivityで保持する。戻った際に破棄済みの選択や中断した通信を復元しない。
        return () => setVisit((previous) => previous + 1);
    }, []);

    useEffect(() => {
        if (mode !== "onboarding") return;

        function handlePageShow(event: PageTransitionEvent) {
            // BFCacheはサーバーの進捗判定を通らず古いSTEP 1を復元する。
            // 復元時だけ再読み込みし、現在のセッションとDB進捗で表示先を決め直す。
            if (event.persisted) window.location.reload();
        }

        window.addEventListener("pageshow", handlePageShow);
        return () => window.removeEventListener("pageshow", handlePageShow);
    }, [mode]);

    return <BookSearchSession key={visit} mode={mode} />;
}

/** 読了本の検索・選択・登録を、画面に滞在している間だけ保持する。 */
function BookSearchSession({ mode }: Required<BookSearchScreenProps>) {
    type Operation = "register" | "skip" | "recheck";
    type ActiveOperation = { navigating: boolean };
    const [pending, setPending] = useState<Operation | "navigating" | null>(null);
    // stateはボタン表示用。refなら再描画前の連続操作も止められ、応答が今の操作のものかも判定できる。
    const activeOperation = useRef<ActiveOperation | null>(null);
    const [isOnboardingStatusUnconfirmed, setIsOnboardingStatusUnconfirmed] = useState(false);
    const onboardingStatusUnconfirmed = useRef(false);
    const [skipError, setSkipError] = useState<string | null>(null);

    const isOperationPending = pending !== null;

    useLayoutEffect(() => {
        return () => {
            // Activityで隠れた場合も、送信済みActionの遅延応答でこの画面を更新・遷移させない。
            activeOperation.current = null;
        };
    }, []);

    async function runOperation(
        kind: Operation,
        run: (operation: ActiveOperation) => Promise<void>,
    ): Promise<void> {
        if (activeOperation.current) return;

        // 最初のawaitより前にロックし、登録・スキップ・再確認が互いに割り込めないようにする。
        const operation: ActiveOperation = { navigating: false };
        activeOperation.current = operation;
        setPending(kind);
        try {
            await run(operation);
        } finally {
            // 早期returnや例外でも解除する。遷移中は画面が切り替わるまで再送・選択変更を防ぐ。
            if (activeOperation.current === operation && !operation.navigating) {
                activeOperation.current = null;
                setPending(null);
            }
        }
    }

    function navigateAfterOperation(
        operation: ActiveOperation,
        path: "/onboarding" | "/receive" | "/login",
    ): void {
        // /onboardingへの同一URL遷移でも、サーバーが最新の進捗を読み直すようにする。
        window.location.replace(path);
        operation.navigating = true;
        setPending("navigating");
    }

    async function recheckOnboardingStatus(operation: ActiveOperation): Promise<void> {
        const result = await getOnboardingStatusAction().catch(() => null);
        if (activeOperation.current !== operation) return;

        if (result?.success) {
            // 取得できたのは現在の進捗。別タブの更新もあり得るため、今回の成功扱いや自動再送はしない。
            if (result.data === "step2") {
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

        // step1と確認できるまで、古い画面から更新を再送できないようにする。
        // 再描画前にロックが解けても、イベントハンドラはrefで最新の確認結果を参照する。
        const isUnconfirmed = !result?.success;
        onboardingStatusUnconfirmed.current = isUnconfirmed;
        setIsOnboardingStatusUnconfirmed(isUnconfirmed);
        if (!isUnconfirmed && document.activeElement === recheckButtonRef.current) {
            // 再確認ボタンが消えるため、キーボード操作を続けられる位置へフォーカスを移す。
            registrationPanelRef.current?.focus({ preventScroll: true });
        }
    }

    async function handleRecheckOnboardingStatus(): Promise<void> {
        if (mode !== "onboarding" || !onboardingStatusUnconfirmed.current) return;

        await runOperation("recheck", recheckOnboardingStatus);
    }

    async function handleSkip(): Promise<void> {
        if (mode !== "onboarding" || onboardingStatusUnconfirmed.current) return;

        await runOperation("skip", async (operation) => {
            setSkipError(null);

            // 応答を受け取れなくてもコミット済みの場合があるので、更新を繰り返さず進捗を読み直す。
            const result = await skipOnboardingStep1Action().catch(() => null);
            if (activeOperation.current !== operation) return;

            if (result?.success) {
                clearSelection();
                navigateAfterOperation(operation, "/receive");
                return;
            }

            if (result?.error.code === "UNAUTHENTICATED") {
                navigateAfterOperation(operation, "/login");
                return;
            }

            if (
                !result ||
                result.error.code === "CONFLICT" ||
                result.error.code === "INTERNAL_ERROR"
            ) {
                setSkipError("スキップ結果を確認できませんでした。");
                await recheckOnboardingStatus(operation);
                return;
            }

            setSkipError(result.error.message);
        });
    }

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
    const recheckButtonRef = useRef<HTMLButtonElement>(null);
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
        isRetryBlocked ||
        isOperationPending ||
        isOnboardingStatusUnconfirmed;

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
        if (isRegistrationDisabled || onboardingStatusUnconfirmed.current) return;

        await runOperation("register", async (operation) => {
            setRegistrationError(null);
            const outcome = await registerBooks({
                books: selectedBooks.map((book) => ({
                    volumeId: book.googleVolumeId,
                    registrationProof: book.registrationProof,
                })),
            });
            if (outcome === null || activeOperation.current !== operation) return;

            if (outcome.kind === "success") {
                clearSelection();
                if (mode === "onboarding") {
                    navigateAfterOperation(operation, "/onboarding");
                } else {
                    // コミット確認済みのDTOで該当行を同期し、成功確認のための再取得を省く。
                    applyReadingRecordUpdates(outcome.books);
                    switchRegistrationPanel(outcome.books.length);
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

            if (mode === "onboarding") {
                if (outcome.code === "UNAUTHENTICATED") {
                    navigateAfterOperation(operation, "/login");
                } else if (
                    outcome.code === "CONFLICT" ||
                    outcome.code === "INTERNAL_ERROR" ||
                    outcome.code === "ONBOARDING_REQUIRED"
                ) {
                    // 書籍の再照会は各冊の登録可否を、進捗再確認はSTEP 1の操作可否と遷移先を判定する。
                    await recheckOnboardingStatus(operation);
                }
            }
        });
    }

    function handleRetrySearch(): void {
        if (!activeOperation.current) void retry();
    }

    function handleToggleSelection(book: BookSearchEntry) {
        if (
            activeOperation.current ||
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

    const registrationPanel =
        registeredCount === null ? (
            <BookSelectionPanel
                panelRef={registrationPanelRef}
                selectedBooks={selectedBooks}
                onRemove={(volumeId) => {
                    if (activeOperation.current) return;
                    removeSelection(volumeId);
                    setRegistrationError(null);
                }}
                onClear={() => {
                    if (activeOperation.current) return;
                    clearSelection();
                    setRegistrationError(null);
                }}
                registrationError={registrationError}
                isSubmitting={isSubmitting}
                unconfirmedVolumeIds={unconfirmedVolumeIds}
                onRegister={handleRegister}
                isRegistrationDisabled={isRegistrationDisabled}
                isInteractionDisabled={isOperationPending}
            />
        ) : (
            <BookRegistrationSuccessPanel
                panelRef={registrationPanelRef}
                registeredCount={registeredCount}
                onClose={() => switchRegistrationPanel(null)}
            />
        );

    return (
        <div className="book-selection-screen mx-auto flex w-full min-w-0 max-w-(--container-reading) flex-1 flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-6 sm:py-10">
            {mode === "onboarding" && <OnboardingProgress step={1} />}
            <h1 className="font-heading text-(length:--text-page-title-mobile) leading-(--leading-heading) tracking-(--tracking-heading) sm:text-(length:--text-page-title)">
                {mode === "onboarding" ? "読み終わった本を登録" : "読了本を登録する"}
            </h1>

            <BookSearchForm
                query={inputQuery}
                onQueryChange={(query) => {
                    if (!activeOperation.current) setInputQuery(query);
                }}
                onSearch={(query) => {
                    if (!activeOperation.current) void search(query);
                }}
                isSearching={status === "searching"}
                isRetryBlocked={isRetryBlocked}
                isSubmitting={isOperationPending}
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
                    <Button
                        onClick={handleRetrySearch}
                        disabled={isRetryBlocked || isOperationPending}
                    >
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
                        isSubmitting={isOperationPending}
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
                    onClick={() => {
                        if (!activeOperation.current) void loadMore();
                    }}
                    disabled={isRetryBlocked || isOperationPending}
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
                    <Button
                        onClick={handleRetrySearch}
                        disabled={isRetryBlocked || isOperationPending}
                    >
                        もう一度試す
                    </Button>
                </InlineNotice>
            )}

            {mode === "onboarding" && isOnboardingStatusUnconfirmed && (
                <InlineNotice
                    variant="error"
                    heading="初回設定の進捗を確認できませんでした"
                    role="alert"
                >
                    <Button
                        ref={recheckButtonRef}
                        onClick={handleRecheckOnboardingStatus}
                        disabled={isOperationPending}
                        loading={pending === "recheck"}
                        loadingLabel="進捗を確認しています..."
                    >
                        進捗を再確認する
                    </Button>
                </InlineNotice>
            )}

            {mode === "onboarding" ? (
                <OnboardingBottomActions>
                    {registrationPanel}
                    <SkipStep1Button
                        onSkip={handleSkip}
                        disabled={isOperationPending || isOnboardingStatusUnconfirmed}
                        isSkipping={pending === "skip"}
                        errorMessage={skipError}
                    />
                </OnboardingBottomActions>
            ) : (
                registrationPanel
            )}
        </div>
    );
}
