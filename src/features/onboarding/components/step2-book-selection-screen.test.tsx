import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Activity, type ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Step2BookCandidate } from "@/features/onboarding/types.ts";
import { BOOK_API_REQUEST_LIMIT } from "@/features/books/limits.ts";
import { Step2BookSelectionScreen } from "./step2-book-selection-screen";

type Step2Props = ComponentProps<typeof Step2BookSelectionScreen>;
type UpdateResult = Awaited<ReturnType<Step2Props["completeOnboardingStep2Action"]>>;
type ProgressResult = Awaited<ReturnType<Step2Props["getStep2ResultAction"]>>;
const save = vi.fn<Step2Props["completeOnboardingStep2Action"]>();
const skip = vi.fn<Step2Props["skipOnboardingStep2Action"]>();
const getProgress = vi.fn<Step2Props["getStep2ResultAction"]>();
type RefreshResult = Awaited<ReturnType<Step2Props["refreshStep2BooksAction"]>>;
const refresh = vi.fn<Step2Props["refreshStep2BooksAction"]>();

const updateSucceeded: UpdateResult = { success: true, data: null };
const progressUnconfirmed: ProgressResult = {
    success: false,
    error: { code: "INTERNAL_ERROR", message: "初回設定の進捗を取得できませんでした。" },
};

beforeEach(() => vi.resetAllMocks());
afterEach(() => vi.unstubAllGlobals());

function step2Screen(
    books: Step2BookCandidate[],
    bookFetchStatus: Step2Props["bookFetchStatus"] = "completed",
) {
    return (
        <Step2BookSelectionScreen
            books={books}
            bookFetchStatus={bookFetchStatus}
            completeOnboardingStep2Action={save}
            skipOnboardingStep2Action={skip}
            getStep2ResultAction={getProgress}
            refreshStep2BooksAction={refresh}
        />
    );
}

function mockLocationReplace() {
    const replace = vi.fn<Location["replace"]>();
    vi.stubGlobal(
        "window",
        new Proxy(window, {
            get(target, key) {
                return key === "location" ? { replace } : Reflect.get(target, key, target);
            },
        }),
    );
    return replace;
}

function createCandidate(number: number): Step2BookCandidate {
    const googleVolumeId = `volume-${number}`;
    return {
        readingRecordId: `record-${number}`,
        googleVolumeId,
        book: {
            googleVolumeId,
            title: `本 ${number}`,
            authors: [`著者 ${number}`],
            publisher: null,
            publishedDate: null,
            thumbnailUrl: null,
            isbn10: null,
            isbn13: null,
            descriptionText: null,
        },
    };
}

function selectionPanel() {
    return within(screen.getByRole("region", { name: "選択中の本" }));
}

function removalLabels() {
    return selectionPanel()
        .getAllByRole("listitem")
        .map((row) => within(row).getByRole("button").getAttribute("aria-label"));
}

function saveButton(count = 1) {
    return selectionPanel().getByRole("button", { name: `この${count}冊を登録してはじめる` });
}

function skipButton() {
    return screen.getByRole("button", { name: "後で設定する" });
}

describe("オンボーディングSTEP 2の選択パネル", () => {
    it("開閉しても選択順を保持し、個別解除した本の再選択は末尾に追加する", async () => {
        const user = userEvent.setup();
        render(step2Screen([createCandidate(1), createCandidate(2)]));

        const first = screen.getByRole("button", { name: "本 1" });
        const second = screen.getByRole("button", { name: "本 2" });
        const panel = selectionPanel();
        expect(panel.getByRole("button", { name: "この0冊を登録してはじめる" })).toBeDisabled();

        second.focus();
        await user.keyboard(" ");
        await user.click(first);
        expect(first).toHaveAttribute("aria-pressed", "true");
        expect(second).toHaveAttribute("aria-pressed", "true");
        expect(saveButton(2)).toBeEnabled();

        const disclosure = panel.getByRole("button", { name: "選択中の本（2冊）" });
        expect(disclosure).toHaveAttribute("aria-expanded", "false");
        await user.click(disclosure);
        expect(removalLabels()).toEqual(["本 2の選択を解除", "本 1の選択を解除"]);
        await user.click(disclosure);
        expect(panel.queryByRole("list")).not.toBeInTheDocument();
        await user.click(disclosure);
        expect(removalLabels()).toEqual(["本 2の選択を解除", "本 1の選択を解除"]);

        await user.click(panel.getByRole("button", { name: "本 2の選択を解除" }));
        expect(second).toHaveAttribute("aria-pressed", "false");
        expect(removalLabels()).toEqual(["本 1の選択を解除"]);
        await user.click(second);
        expect(removalLabels()).toEqual(["本 1の選択を解除", "本 2の選択を解除"]);
    });

    it("10冊では未選択の本だけを無効にし、候補からの解除とパネルでの全解除ができる", async () => {
        const user = userEvent.setup();
        const books = Array.from({ length: 11 }, (_, index) => createCandidate(index + 1));
        render(step2Screen(books));

        const first = screen.getByRole("button", { name: "本 1" });
        const eleventh = screen.getByRole("button", { name: "本 11" });
        const panel = selectionPanel();
        for (let number = 1; number <= 10; number++) {
            await user.click(screen.getByRole("button", { name: `本 ${number}` }));
        }

        expect(eleventh).toBeDisabled();
        await user.click(eleventh);
        expect(eleventh).toHaveAttribute("aria-pressed", "false");
        expect(first).toBeEnabled();
        expect(panel.getByText("選択できる本は10冊までです。")).toBeVisible();
        await user.click(first);
        expect(eleventh).toBeEnabled();
        expect(panel.queryByText("選択できる本は10冊までです。")).not.toBeInTheDocument();
        await user.click(eleventh);

        await user.click(panel.getByRole("button", { name: "選択中の本（10冊）" }));
        expect(removalLabels()).toHaveLength(10);
        expect(removalLabels().at(-1)).toBe("本 11の選択を解除");
        await user.click(panel.getByRole("button", { name: "すべて解除" }));

        expect(panel.getByRole("button", { name: "選択中の本（0冊）" })).toHaveAttribute(
            "aria-expanded",
            "true",
        );
        expect(panel.getByText("選択中の本はありません")).toBeVisible();
        expect(panel.getByRole("button", { name: "すべて解除" })).toBeDisabled();
        for (let number = 1; number <= 11; number++) {
            const candidate = screen.getByRole("button", { name: `本 ${number}` });
            expect(candidate).toHaveAttribute("aria-pressed", "false");
            expect(candidate).toBeEnabled();
        }
    });

    it("書誌未取得でも読書記録ごとに選択・解除でき、パネルにも代替表示を出す", async () => {
        const user = userEvent.setup();
        const available = createCandidate(1);
        const missing = { ...available, readingRecordId: "record-2", book: null };
        render(step2Screen([available, missing]));

        const first = screen.getByRole("button", { name: "本 1" });
        const fallback = screen.getByRole("button", { name: "書誌情報未取得の本 2" });
        expect(screen.queryByRole("search")).not.toBeInTheDocument();
        expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
        expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
        expect(within(fallback).getByText("書誌情報未取得")).toBeVisible();
        await user.click(fallback);
        await user.click(first);
        const panel = selectionPanel();
        await user.click(panel.getByRole("button", { name: "選択中の本（2冊）" }));

        expect(panel.getByText("書誌情報未取得の本 2")).toBeVisible();
        expect(panel.getByText("著者不明")).toBeVisible();
        expect(removalLabels()).toEqual(["書誌情報未取得の本 2の選択を解除", "本 1の選択を解除"]);
        await user.click(panel.getByRole("button", { name: "書誌情報未取得の本 2の選択を解除" }));
        expect(fallback).toHaveAttribute("aria-pressed", "false");
        expect(first).toHaveAttribute("aria-pressed", "true");
    });

    it("読了本が0冊のときは空状態を表示し、確定操作を提供しない", () => {
        render(step2Screen([]));

        expect(screen.getByText("読み終わった本はありません")).toBeVisible();
        expect(
            selectionPanel().getByRole("button", { name: "この0冊を登録してはじめる" }),
        ).toBeDisabled();
        expect(skipButton()).toBeEnabled();
    });
});

describe("オンボーディングSTEP 2の保存・スキップ", () => {
    it.each(["保存", "スキップ"] as const)(
        "%sの連打と相互の割り込みを防ぎ、確定後は受信画面へ遷移する",
        async (operation) => {
            const user = userEvent.setup();
            const response = Promise.withResolvers<UpdateResult>();
            const isSave = operation === "保存";
            const action = isSave ? save : skip;
            action.mockReturnValueOnce(response.promise);
            const replace = mockLocationReplace();
            render(step2Screen([createCandidate(1), createCandidate(2)]));

            await user.click(screen.getByRole("button", { name: "本 2" }));
            await user.click(screen.getByRole("button", { name: "本 1" }));
            const register = saveButton(2);
            const defer = skipButton();
            const active = isSave ? register : defer;
            act(() => {
                active.click();
                active.click();
                (isSave ? defer : register).click();
            });

            expect(action).toHaveBeenCalledOnce();
            if (isSave) {
                expect(save).toHaveBeenCalledWith(["record-2", "record-1"]);
                expect(skip).not.toHaveBeenCalled();
            } else {
                expect(save).not.toHaveBeenCalled();
            }
            expect(active).toHaveAttribute("aria-busy", "true");
            expect(isSave ? defer : register).toBeDisabled();
            expect(screen.getByRole("button", { name: "本 1" })).toBeDisabled();
            expect(replace).not.toHaveBeenCalled();

            await act(async () => response.resolve(updateSucceeded));
            expect(replace).toHaveBeenCalledExactlyOnceWith("/receive");
            expect(getProgress).not.toHaveBeenCalled();
            expect(register).toBeDisabled();
            expect(defer).toBeDisabled();
            if (!isSave) expect(saveButton(0)).toBeDisabled();
        },
    );

    it("保存が明示的に拒否された場合は理由を表示し、選択を保持する", async () => {
        save.mockResolvedValueOnce({
            success: false,
            error: { code: "NOT_FOUND", message: "対象の読書記録が見つかりません。" },
        });
        const replace = mockLocationReplace();
        const user = userEvent.setup();
        render(step2Screen([createCandidate(1)]));

        await user.click(screen.getByRole("button", { name: "本 1" }));
        await user.click(saveButton());

        expect(screen.getByRole("alert")).toHaveTextContent("対象の読書記録が見つかりません。");
        expect(screen.getByRole("button", { name: "本 1", pressed: true })).toBeVisible();
        expect(saveButton()).toBeEnabled();
        expect(skipButton()).toBeEnabled();
        expect(getProgress).not.toHaveBeenCalled();
        expect(replace).not.toHaveBeenCalled();
    });

    it("スキップで内部エラーが返り、進捗がSTEP 2なら選択を残してロックを解除する", async () => {
        skip.mockResolvedValueOnce({
            success: false,
            error: { code: "INTERNAL_ERROR", message: "内部エラー" },
        });
        getProgress.mockResolvedValueOnce({ success: true, data: { onboardingStatus: "step2" } });
        const replace = mockLocationReplace();
        const user = userEvent.setup();
        render(step2Screen([createCandidate(1)]));

        await user.click(screen.getByRole("button", { name: "本 1" }));
        await user.click(skipButton());

        expect(getProgress).toHaveBeenCalledOnce();
        expect(skip).toHaveBeenCalledOnce();
        expect(screen.getByRole("alert")).toHaveTextContent("処理結果を確認できませんでした。");
        expect(screen.getByRole("button", { name: "本 1", pressed: true })).toBeVisible();
        expect(saveButton()).toBeEnabled();
        expect(skipButton()).toBeEnabled();
        expect(replace).not.toHaveBeenCalled();
    });

    it.each([
        [
            { success: true, data: { onboardingStatus: "completed", readingRecordIds: [] } },
            "/receive",
        ],
        [{ success: true, data: { onboardingStatus: "step1" } }, "/onboarding"],
        [
            { success: false, error: { code: "UNAUTHENTICATED", message: "ログインが必要です。" } },
            "/login",
        ],
    ] satisfies [ProgressResult, string][])(
        "競合後は進捗の照会結果 %o に従い %s へ遷移する",
        async (progress, path) => {
            skip.mockResolvedValueOnce({
                success: false,
                error: { code: "CONFLICT", message: "初回設定の状態が変更されています。" },
            });
            getProgress.mockResolvedValueOnce(progress);
            const replace = mockLocationReplace();
            const user = userEvent.setup();
            render(step2Screen([createCandidate(1)]));

            await user.click(screen.getByRole("button", { name: "本 1" }));
            await user.click(skipButton());

            expect(replace).toHaveBeenCalledExactlyOnceWith(path);
            expect(screen.getByRole("button", { name: "本 1", pressed: true })).toBeVisible();
            expect(skip).toHaveBeenCalledOnce();
            expect(save).not.toHaveBeenCalled();
        },
    );

    it("結果不明時は進捗を確認できるまで更新を禁止し、明示的な再確認後も自動再送しない", async () => {
        const user = userEvent.setup();
        const replace = mockLocationReplace();
        const retry = Promise.withResolvers<ProgressResult>();
        save.mockRejectedValueOnce(new Error("通信切断"));
        getProgress
            .mockResolvedValueOnce(progressUnconfirmed)
            .mockReturnValueOnce(retry.promise)
            .mockResolvedValueOnce({ success: true, data: { onboardingStatus: "step2" } });
        render(step2Screen([createCandidate(1), createCandidate(2)]));
        await user.click(screen.getByRole("button", { name: "本 2" }));
        await user.click(screen.getByRole("button", { name: "本 1" }));
        await user.click(selectionPanel().getByRole("button", { name: "選択中の本（2冊）" }));
        await user.click(saveButton(2));

        expect(saveButton(2)).toBeDisabled();
        expect(skipButton()).toBeDisabled();
        expect(screen.getByText("初回設定の進捗を確認できませんでした。")).toBeVisible();
        const recheck = screen.getByRole("button", { name: "進捗を再確認する" });
        act(() => {
            recheck.click();
            recheck.click();
        });
        expect(getProgress).toHaveBeenCalledTimes(2);
        expect(recheck).toHaveAttribute("aria-busy", "true");
        await act(async () => retry.reject(new Error("再確認中の通信切断")));
        expect(saveButton(2)).toBeDisabled();
        expect(skipButton()).toBeDisabled();
        expect(recheck).toBeEnabled();

        await user.click(recheck);
        expect(getProgress).toHaveBeenCalledTimes(3);
        expect(recheck).not.toBeInTheDocument();
        expect(screen.getByRole("region", { name: "選択中の本" })).toHaveFocus();
        expect(saveButton(2)).toBeEnabled();
        expect(skipButton()).toBeEnabled();
        expect(removalLabels()).toEqual(["本 2の選択を解除", "本 1の選択を解除"]);
        expect(save).toHaveBeenCalledOnce();
        expect(skip).not.toHaveBeenCalled();
        expect(replace).not.toHaveBeenCalled();
    });

    it("未確認中に編集しても、保存済みの順序と送信時の順序が一致すれば受信画面へ進む", async () => {
        const user = userEvent.setup();
        const replace = mockLocationReplace();
        save.mockRejectedValueOnce(new Error("通信切断"));
        getProgress.mockResolvedValueOnce(progressUnconfirmed).mockResolvedValueOnce({
            success: true,
            data: { onboardingStatus: "completed", readingRecordIds: ["record-2", "record-1"] },
        });
        render(step2Screen([createCandidate(1), createCandidate(2)]));
        const second = screen.getByRole("button", { name: "本 2" });
        await user.click(second);
        await user.click(screen.getByRole("button", { name: "本 1" }));
        await user.click(saveButton(2));
        await user.click(second);
        expect(saveButton()).toBeDisabled();
        await user.click(screen.getByRole("button", { name: "進捗を再確認する" }));

        expect(save).toHaveBeenCalledExactlyOnceWith(["record-2", "record-1"]);
        expect(replace).toHaveBeenCalledExactlyOnceWith("/receive");
        expect(
            screen.queryByText("送信した内容と、確定した名刺の内容が異なります。"),
        ).not.toBeInTheDocument();
    });

    it.each([
        {
            operation: "save" as const,
            savedIds: ["record-1", "record-2"],
            titles: ["本 1", "本 2"],
        },
        { operation: "save" as const, savedIds: [], titles: [] },
        {
            operation: "skip" as const,
            savedIds: ["record-2", "not-displayed"],
            titles: ["本 2", "書名を確認できない本"],
        },
    ])(
        "$operation の送信と異なる確定内容 $savedIds を保存順で案内する",
        async ({ operation, savedIds, titles }) => {
            const user = userEvent.setup();
            const replace = mockLocationReplace();
            const submit = operation === "save" ? save : skip;
            submit.mockResolvedValueOnce({
                success: false,
                error: { code: "CONFLICT", message: "初回設定の状態が変更されています。" },
            });
            getProgress.mockResolvedValueOnce({
                success: true,
                data: { onboardingStatus: "completed", readingRecordIds: savedIds },
            });
            render(step2Screen([createCandidate(1), createCandidate(2)]));
            await user.click(screen.getByRole("button", { name: "本 2" }));
            await user.click(screen.getByRole("button", { name: "本 1" }));
            await user.click(operation === "save" ? saveButton(2) : skipButton());

            expect(replace).not.toHaveBeenCalled();
            expect(screen.getByRole("heading", { name: "初回設定は完了しています" })).toHaveFocus();
            expect(
                screen.getByText("送信した内容と、確定した名刺の内容が異なります。"),
            ).toBeVisible();
            if (titles.length === 0) {
                expect(
                    screen.getByText("現在、名刺に登録されている本はありません。"),
                ).toBeVisible();
            } else {
                expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual(
                    titles,
                );
            }
            expect(screen.queryByRole("button", { name: "後で設定する" })).not.toBeInTheDocument();
            expect(
                screen.queryByRole("button", { name: /冊を登録してはじめる/ }),
            ).not.toBeInTheDocument();
            expect(submit).toHaveBeenCalledOnce();
            await user.click(screen.getByRole("button", { name: "利用をはじめる" }));
            expect(replace).toHaveBeenCalledExactlyOnceWith("/receive");
        },
    );

    it.each(["保存", "スキップ", "進捗確認"] as const)(
        "%sの応答前に離脱すると古い応答で遷移せず、再訪時に選択を復元しない",
        async (operation) => {
            const user = userEvent.setup();
            const update = Promise.withResolvers<UpdateResult>();
            const progress = Promise.withResolvers<ProgressResult>();
            if (operation === "進捗確認") {
                skip.mockRejectedValueOnce(new Error("通信切断"));
                getProgress.mockReturnValueOnce(progress.promise);
            } else {
                (operation === "保存" ? save : skip).mockReturnValueOnce(update.promise);
            }

            const books = [createCandidate(1)];
            const view = (mode: "visible" | "hidden") => (
                <Activity mode={mode}>{step2Screen(books)}</Activity>
            );
            const replace = mockLocationReplace();
            const { rerender } = render(view("visible"));
            await user.click(screen.getByRole("button", { name: "本 1" }));
            await user.click(operation === "保存" ? saveButton() : skipButton());
            expect(getProgress).toHaveBeenCalledTimes(operation === "進捗確認" ? 1 : 0);
            rerender(view("hidden"));
            await act(async () => {
                update.resolve(updateSucceeded);
                progress.resolve({
                    success: true,
                    data: { onboardingStatus: "completed", readingRecordIds: [] },
                });
            });
            expect(replace).not.toHaveBeenCalled();

            rerender(view("visible"));
            expect(saveButton(0)).toBeDisabled();
            expect(skipButton()).toBeEnabled();
            expect(screen.getByRole("button", { name: "本 1", pressed: false })).toBeEnabled();
            expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        },
    );
});

describe("オンボーディングSTEP 2の書誌再取得", () => {
    it.each([
        ["rate_limited", "書誌情報の取得上限に達しました"],
        ["quota_error", "書誌情報の取得を開始できませんでした"],
        ["completed", "書誌情報を取得できませんでした"],
    ] satisfies [Step2Props["bookFetchStatus"], string][])(
        "%sでは専用の案内と再取得を表示し、書誌欠損の候補も選択できる",
        async (status, message) => {
            const user = userEvent.setup();
            render(step2Screen([{ ...createCandidate(1), book: null }], status));

            expect(screen.getByRole("status")).toHaveTextContent(message);
            if (status === "rate_limited") {
                expect(screen.getByRole("status")).toHaveTextContent(
                    "少し時間をおいてから再取得してください。",
                );
            }
            expect(screen.getByRole("button", { name: "再取得" })).toBeEnabled();
            await user.click(screen.getByRole("button", { name: "書誌情報未取得の本 1" }));
            expect(saveButton()).toBeEnabled();
            expect(skipButton()).toBeEnabled();
            expect(refresh).not.toHaveBeenCalled();
        },
    );

    it("個別取得失敗から再取得し、選択順を保持して表紙グリッドとパネルの書誌を更新する", async () => {
        const user = userEvent.setup();
        const first = createCandidate(1);
        const second = createCandidate(2);
        const third = createCandidate(3);
        const pendingRefresh = Promise.withResolvers<RefreshResult>();
        refresh.mockReturnValueOnce(pendingRefresh.promise);
        render(step2Screen([first, { ...second, book: null }, third]));

        expect(screen.getByRole("status")).toHaveTextContent(
            "一部の書誌情報を取得できませんでした",
        );
        await user.click(screen.getByRole("button", { name: "書誌情報未取得の本 2" }));
        await user.click(screen.getByRole("button", { name: "本 1" }));
        await user.click(selectionPanel().getByRole("button", { name: "選択中の本（2冊）" }));
        const retry = screen.getByRole("button", { name: "再取得" });
        retry.focus();
        act(() => {
            retry.click();
            retry.click();
            saveButton(2).click();
        });

        expect(refresh).toHaveBeenCalledExactlyOnceWith(["record-2"]);
        expect(retry).toHaveAttribute("aria-busy", "true");
        expect(saveButton(2)).toBeDisabled();
        expect(skipButton()).toBeDisabled();
        expect(save).not.toHaveBeenCalled();
        expect(removalLabels()).toEqual(["書誌情報未取得の本 2の選択を解除", "本 1の選択を解除"]);

        await act(async () =>
            pendingRefresh.resolve({
                success: true,
                data: { status: "completed", books: [second] },
            }),
        );
        expect(screen.queryByRole("button", { name: "再取得" })).not.toBeInTheDocument();
        expect(screen.getByRole("region", { name: "選択中の本" })).toHaveFocus();
        expect(screen.getByRole("button", { name: "本 2", pressed: true })).toBeVisible();
        expect(selectionPanel().getByText("著者 2")).toBeVisible();
        expect(removalLabels()).toEqual(["本 2の選択を解除", "本 1の選択を解除"]);
        expect(saveButton(2)).toBeEnabled();
        save.mockResolvedValueOnce({
            success: false,
            error: { code: "VALIDATION_ERROR", message: "選択を確認してください。" },
        });
        await user.click(saveButton(2));
        expect(save).toHaveBeenCalledExactlyOnceWith(["record-2", "record-1"]);
    });

    it("一部を取得済みにした後は残る欠損分だけを再取得し、利用枠不足や通信断でも表示を保持する", async () => {
        const user = userEvent.setup();
        const first = createCandidate(1);
        const second = createCandidate(2);
        const third = { ...createCandidate(3), book: null };
        refresh
            .mockResolvedValueOnce({
                success: true,
                data: { status: "completed", books: [second, third] },
            })
            .mockResolvedValueOnce({ success: true, data: { status: "rate_limited" } })
            .mockRejectedValueOnce(new Error("通信切断"));
        render(step2Screen([first, { ...second, book: null }, third]));
        await user.click(screen.getByRole("button", { name: "書誌情報未取得の本 2" }));
        await user.click(screen.getByRole("button", { name: "本 1" }));
        await user.click(selectionPanel().getByRole("button", { name: "選択中の本（2冊）" }));
        const retry = screen.getByRole("button", { name: "再取得" });

        await user.click(retry);
        expect(refresh).toHaveBeenNthCalledWith(1, ["record-2", "record-3"]);
        await user.click(retry);
        expect(refresh).toHaveBeenNthCalledWith(2, ["record-3"]);
        expect(screen.getByRole("status")).toHaveTextContent("書誌情報の取得上限に達しました");
        await user.click(retry);
        expect(refresh).toHaveBeenNthCalledWith(3, ["record-3"]);
        expect(screen.getByRole("alert")).toHaveTextContent("書誌情報を再取得できませんでした。");
        expect(retry).toBeEnabled();
        expect(removalLabels()).toEqual(["本 2の選択を解除", "本 1の選択を解除"]);
        expect(screen.getByRole("button", { name: "書誌情報未取得の本 3" })).toBeEnabled();
    });

    it("欠損本が1回の利用枠を超えても、次の再取得では未試行の本を先に送る", async () => {
        const user = userEvent.setup();
        const books = Array.from({ length: BOOK_API_REQUEST_LIMIT + 1 }, (_, index) => ({
            ...createCandidate(index + 1),
            book: null,
        }));
        refresh.mockResolvedValue({ success: true, data: { status: "completed", books: [] } });
        render(step2Screen(books));
        const retry = screen.getByRole("button", { name: "再取得" });

        await user.click(retry);
        expect(refresh).toHaveBeenNthCalledWith(
            1,
            books.slice(0, BOOK_API_REQUEST_LIMIT).map(({ readingRecordId }) => readingRecordId),
        );
        await user.click(retry);
        expect(refresh).toHaveBeenNthCalledWith(2, [
            books[BOOK_API_REQUEST_LIMIT].readingRecordId,
            ...books
                .slice(0, BOOK_API_REQUEST_LIMIT - 1)
                .map(({ readingRecordId }) => readingRecordId),
        ]);
    });
});
