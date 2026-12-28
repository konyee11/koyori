import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    NavigationGuardProvider,
    useConfirmNavigation,
} from "@/components/providers/navigation-guard-provider.tsx";
import { registerBooksAsFinishedAction } from "@/features/books/actions/register-books-as-finished.ts";
import type { BookDetailResponse, BookSearchEntry, BookSearchResponse } from "../types";
import { BookSearchScreen } from "./book-search-screen";
import { skipOnboardingStep1Action } from "@/features/onboarding/actions/skip-step1.ts";
import { getOnboardingStatusAction } from "@/features/onboarding/actions/get-onboarding-status.ts";
import { registerOnboardingStep1BooksAction } from "@/features/onboarding/actions/register-step1-books.ts";

vi.mock("@/features/books/actions/register-books-as-finished.ts", () => ({
    registerBooksAsFinishedAction: vi.fn(),
}));
vi.mock("@/features/onboarding/actions/register-step1-books.ts", () => ({
    registerOnboardingStep1BooksAction: vi.fn(),
}));
vi.mock("@/features/onboarding/actions/skip-step1.ts", () => ({
    skipOnboardingStep1Action: vi.fn(),
}));
vi.mock("@/features/onboarding/actions/get-onboarding-status.ts", () => ({
    getOnboardingStatusAction: vi.fn(),
}));

const mockedRegisterBooksAsFinishedAction = vi.mocked(registerBooksAsFinishedAction);
const mockedRegisterStep1BooksAction = vi.mocked(registerOnboardingStep1BooksAction);
const mockedSkipOnboardingStep1Action = vi.mocked(skipOnboardingStep1Action);
const mockedGetOnboardingStatusAction = vi.mocked(getOnboardingStatusAction);

type RegistrationResult = Awaited<ReturnType<typeof registerOnboardingStep1BooksAction>>;
type SkipResult = Awaited<ReturnType<typeof skipOnboardingStep1Action>>;
type ProgressResult = Awaited<ReturnType<typeof getOnboardingStatusAction>>;

const fetchMock = vi.fn<typeof fetch>();
const leave = vi.fn();

function book(id: string, title: string): BookSearchEntry {
    return {
        googleVolumeId: id,
        title,
        authors: [],
        publisher: null,
        publishedDate: null,
        thumbnailUrl: null,
        registrationProof: `proof-${id}`,
        readingStatus: null,
        readingRecordId: null,
    };
}

const morning = book("morning", "紙縒りの朝");
const evening = book("evening", "紙縒りの夕べ");

function page(items: BookSearchEntry[], nextStartIndex: number | null = null, startIndex = 0) {
    return Response.json({ items, nextStartIndex, startIndex } satisfies BookSearchResponse);
}

function detail(entry: BookSearchEntry) {
    return Response.json({
        ...entry,
        isbn10: null,
        isbn13: null,
        descriptionText: "書誌詳細の紹介文",
    } satisfies BookDetailResponse);
}

function LeaveButton() {
    const confirmNavigation = useConfirmNavigation();
    return (
        <button type="button" onClick={() => confirmNavigation() && leave()}>
            画面を離れる
        </button>
    );
}

function renderScreen(mode: "normal" | "onboarding" = "normal") {
    const user = userEvent.setup();
    render(
        <NavigationGuardProvider>
            <BookSearchScreen mode={mode} />
            <LeaveButton />
        </NavigationGuardProvider>,
    );
    return user;
}

function searchInput() {
    return screen.getByRole("textbox", { name: "書籍の検索語" });
}

function selectionButton(title: string) {
    return within(screen.getByRole("list", { name: "検索結果" })).getByRole("button", {
        name: new RegExp(title),
    });
}

function registerButton(count: number) {
    return screen.getByRole("button", { name: `${count}冊をまとめて登録する` });
}

function skipButton() {
    return screen.getByRole("button", { name: "後で登録する（スキップ）" });
}

function recheckButton() {
    return screen.getByRole("button", { name: "進捗を再確認する" });
}

function mockLocationReplace() {
    const replace = vi.fn<Location["replace"]>();
    // jsdomでは実際のページ遷移ができないため、遷移要求の行き先を検証する。
    vi.stubGlobal(
        "window",
        new Proxy(window, {
            get(target, key) {
                if (key === "location") return { replace };
                return Reflect.get(target, key, target);
            },
        }),
    );
    return replace;
}

function selectionPanel() {
    return screen.getByRole("region", { name: "選択中の本" });
}

async function searchBooks(user: ReturnType<typeof userEvent.setup>, query: string) {
    await user.clear(searchInput());
    await user.type(searchInput(), query);
    await user.click(screen.getByRole("button", { name: "検索" }));
}

async function selectBooks(user: ReturnType<typeof userEvent.setup>, entries: BookSearchEntry[]) {
    fetchMock.mockResolvedValueOnce(page(entries));
    await searchBooks(user, "紙縒り");
    for (const entry of entries) await user.click(selectionButton(entry.title));
}

async function openSelectionPanel(user: ReturnType<typeof userEvent.setup>, count: number) {
    await user.click(screen.getByRole("button", { name: `選択中の本（${count}冊）` }));
}

beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.resetAllMocks();
    fetchMock.mockReset().mockRejectedValue(new Error("Unexpected test request"));
    leave.mockReset();
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("書籍検索と書誌詳細", () => {
    it("入力やIME変換確定Enterでは検索せず、通常のEnterで検索する", async () => {
        const user = renderScreen();
        await user.type(searchInput(), "紙縒り");
        expect(fetchMock).not.toHaveBeenCalled();

        expect(fireEvent.keyDown(searchInput(), { key: "Enter", isComposing: true })).toBe(false);
        expect(
            fireEvent.keyDown(searchInput(), { key: "Enter", isComposing: false, keyCode: 229 }),
        ).toBe(false);
        expect(fetchMock).not.toHaveBeenCalled();

        fetchMock.mockResolvedValueOnce(page([morning]));
        await user.keyboard("{Enter}");
        expect(selectionButton(morning.title)).toBeEnabled();
        expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
            `/api/books/search?${new URLSearchParams({ q: "紙縒り", startIndex: "0" })}`,
            { signal: expect.any(AbortSignal) },
        );
    });

    it("初回通信失敗と終端での0件を区別し、入力欄を変更しても実行済みの語で再試行する", async () => {
        const user = renderScreen();
        await searchBooks(user, "紙縒り");
        expect(screen.getByRole("alert")).toHaveTextContent("書籍を検索できませんでした");
        expect(screen.queryByText("該当する本が見つかりませんでした")).not.toBeInTheDocument();

        await user.clear(searchInput());
        await user.type(searchInput(), "別の語");
        fetchMock.mockResolvedValueOnce(page([]));
        await user.click(screen.getByRole("button", { name: "もう一度試す" }));

        expect(fetchMock.mock.calls[1][0]).toBe(fetchMock.mock.calls[0][0]);
        expect(screen.getByText("該当する本が見つかりませんでした")).toBeVisible();
        expect(screen.queryByRole("button", { name: "もっと見る" })).not.toBeInTheDocument();
    });

    it("表示0件からも追加取得し、失敗した位置から再試行してVolume IDの重複を除外する", async () => {
        const user = renderScreen();
        fetchMock
            .mockResolvedValueOnce(page([], 10))
            .mockResolvedValueOnce(page([morning], 20, 10))
            .mockRejectedValueOnce(new Error("接続が切断された"))
            .mockResolvedValueOnce(page([morning, evening, evening], null, 20));

        await searchBooks(user, "紙縒り");
        expect(screen.getByText("表示できる本がありませんでした")).toBeVisible();

        await user.click(screen.getByRole("button", { name: "もっと見る" }));
        await user.click(selectionButton(morning.title));
        await user.click(screen.getByRole("button", { name: "もっと見る" }));
        expect(screen.getByRole("alert")).toHaveTextContent("追加取得できませんでした");
        expect(selectionButton(morning.title)).toHaveAttribute("aria-pressed", "true");

        await user.click(screen.getByRole("button", { name: "もう一度試す" }));
        expect(screen.getAllByRole("listitem")).toHaveLength(2);
        expect(selectionButton(morning.title)).toHaveAttribute("aria-pressed", "true");
        expect(selectionButton(evening.title)).toBeEnabled();
        expect(
            fetchMock.mock.calls.map(([url]) =>
                new URL(String(url), "https://test.invalid").searchParams.get("startIndex"),
            ),
        ).toEqual(["0", "10", "20", "20"]);
    });

    it.each(["success", "error"] as const)(
        "新しい検索が優先され、キャンセルした追加取得の遅延応答（%s）を捨てる",
        async (lateResponse) => {
            const user = renderScreen();
            const oldPage = Promise.withResolvers<Response>();
            fetchMock
                .mockResolvedValueOnce(page([morning], 10))
                .mockReturnValueOnce(oldPage.promise);
            await searchBooks(user, "朝");
            await user.click(screen.getByRole("button", { name: "もっと見る" }));
            expect(screen.getByText("書籍を追加取得しています...")).toBeVisible();
            const oldSignal = fetchMock.mock.calls[1][1]?.signal;

            const sunset = book("sunset", "夕焼け");
            fetchMock.mockResolvedValueOnce(page([sunset]));
            await searchBooks(user, "夕焼け");
            expect(oldSignal?.aborted).toBe(true);

            // fetchのモックはabort後も解決できる。世代照合がなければ古い結果が混ざる。
            await act(async () => {
                if (lateResponse === "success") oldPage.resolve(page([evening], 20, 10));
                else oldPage.resolve(new Response(null, { status: 503 }));
            });

            expect(selectionButton(sunset.title)).toBeEnabled();
            expect(screen.queryByRole("button", { name: /紙縒りの夕べ/ })).not.toBeInTheDocument();
            expect(screen.queryByText("追加取得できませんでした")).not.toBeInTheDocument();
            expect(screen.queryByRole("button", { name: "もっと見る" })).not.toBeInTheDocument();
            expect(screen.getByRole("button", { name: "検索" })).toBeEnabled();
        },
    );

    it.each([
        { status: 429, retryAfter: "2", waitMs: 2000 },
        { status: 429, retryAfter: "invalid", waitMs: 60_000 },
        { status: 503, retryAfter: null, waitMs: 5000 },
    ])(
        "HTTP $status の待機中は検索と再試行を制限し、満了後に手動操作で再試行できる",
        async ({ status, retryAfter, waitMs }) => {
            renderScreen();
            vi.useFakeTimers();
            fetchMock.mockResolvedValueOnce(
                new Response(null, {
                    status,
                    headers: retryAfter === null ? undefined : { "Retry-After": retryAfter },
                }),
            );
            fireEvent.change(searchInput(), { target: { value: "紙縒り" } });
            const form = searchInput().closest("form")!;
            await act(async () => {
                fireEvent.submit(form);
            });

            const search = screen.getByRole("button", { name: "検索" });
            const retry = screen.getByRole("button", { name: "もう一度試す" });
            expect(search).toBeDisabled();
            expect(retry).toBeDisabled();
            await act(async () => {
                fireEvent.submit(form);
                await vi.advanceTimersByTimeAsync(waitMs - 1);
            });
            expect(retry).toBeDisabled();

            await act(async () => vi.advanceTimersByTimeAsync(1));
            expect(search).toBeEnabled();
            expect(retry).toBeEnabled();
            expect(fetchMock).toHaveBeenCalledOnce();
            fetchMock.mockResolvedValueOnce(page([morning]));
            await act(async () => {
                fireEvent.click(retry);
            });
            expect(selectionButton(morning.title)).toBeEnabled();
        },
    );

    it("詳細の取得・閉鎖は選択を変更せず、開いたボタンへフォーカスを戻す", async () => {
        const user = renderScreen();
        await selectBooks(user, [morning]);
        fetchMock.mockResolvedValueOnce(detail(morning));

        const trigger = screen.getByRole("button", { name: "詳細" });
        await user.click(trigger);
        const dialog = screen.getByRole("dialog", { name: "書籍詳細" });
        expect(await within(dialog).findByText("書誌詳細の紹介文")).toBeVisible();
        expect(within(dialog).queryByRole("button", { pressed: true })).not.toBeInTheDocument();

        await user.keyboard("{Escape}");
        await waitFor(() => expect(trigger).toHaveFocus());
        expect(selectionButton(morning.title)).toHaveAttribute("aria-pressed", "true");
        expect(searchInput()).toHaveValue("紙縒り");
        expect(fetchMock.mock.calls[1][0]).toBe("/api/books/volumes/morning");
    });

    it("詳細を閉じて開き直した際に、中断済みの古い書誌応答を捨てる", async () => {
        const user = renderScreen();
        await selectBooks(user, [morning]);
        const oldDetail = Promise.withResolvers<Response>();
        fetchMock.mockReturnValueOnce(oldDetail.promise);

        const trigger = screen.getByRole("button", { name: "詳細" });
        await user.click(trigger);
        expect(screen.getByText("書誌情報を取得しています...")).toBeVisible();
        const oldSignal = fetchMock.mock.calls[1][1]?.signal;
        await user.keyboard("{Escape}");
        await waitFor(() => expect(trigger).toHaveFocus());
        expect(oldSignal?.aborted).toBe(true);

        fetchMock.mockResolvedValueOnce(detail({ ...morning, title: "現在の書誌タイトル" }));
        await user.click(trigger);
        const dialog = screen.getByRole("dialog", { name: "書籍詳細" });
        expect(await within(dialog).findByText("現在の書誌タイトル")).toBeVisible();

        await act(async () => oldDetail.resolve(detail({ ...morning, title: "古い書誌タイトル" })));
        expect(within(dialog).getByText("現在の書誌タイトル")).toBeVisible();
        expect(within(dialog).queryByText("古い書誌タイトル")).not.toBeInTheDocument();
    });

    it("詳細取得の制限中は再試行できず、待機後の手動再試行で書誌を表示する", async () => {
        const user = renderScreen();
        await selectBooks(user, [morning]);
        const pending = Promise.withResolvers<Response>();
        fetchMock.mockReturnValueOnce(pending.promise);
        await user.click(screen.getByRole("button", { name: "詳細" }));

        vi.useFakeTimers();
        await act(async () => {
            pending.resolve(new Response(null, { status: 429, headers: { "Retry-After": "2" } }));
        });
        const dialog = within(screen.getByRole("dialog", { name: "書籍詳細" }));
        const retry = dialog.getByRole("button", { name: "もう一度試す" });
        expect(retry).toBeDisabled();
        await act(async () => vi.advanceTimersByTimeAsync(2000));
        expect(retry).toBeEnabled();
        expect(fetchMock).toHaveBeenCalledTimes(2);

        fetchMock.mockResolvedValueOnce(detail(morning));
        await act(async () => {
            fireEvent.click(retry);
        });
        expect(dialog.getByText("書誌詳細の紹介文")).toBeVisible();
    });
});

describe("選択パネル", () => {
    it("0冊では登録不可、1〜10冊を選択でき、個別・全解除後も展開を保持する", async () => {
        const user = renderScreen();
        expect(registerButton(0)).toBeDisabled();

        const candidates = Array.from({ length: 11 }, (_, i) =>
            book(`v-${i}`, `試験の本 ${i + 10}`),
        );
        fetchMock
            .mockResolvedValueOnce(page(candidates.slice(0, 10), 10))
            .mockResolvedValueOnce(page(candidates.slice(10), null, 10));
        await searchBooks(user, "候補");
        await user.click(screen.getByRole("button", { name: "もっと見る" }));

        await user.click(selectionButton(candidates[0].title));
        expect(registerButton(1)).toBeEnabled();
        for (const candidate of candidates.slice(1, 10))
            await user.click(selectionButton(candidate.title));
        expect(registerButton(10)).toBeEnabled();
        expect(selectionButton(candidates[10].title)).toBeDisabled();

        await openSelectionPanel(user, 10);
        await user.click(
            screen.getByRole("button", { name: `${candidates[0].title}の選択を解除` }),
        );
        expect(registerButton(9)).toBeEnabled();
        expect(selectionButton(candidates[10].title)).toBeEnabled();
        await user.click(screen.getByRole("button", { name: "すべて解除" }));
        expect(registerButton(0)).toBeDisabled();
        expect(screen.getByRole("button", { name: "選択中の本（0冊）" })).toHaveAttribute(
            "aria-expanded",
            "true",
        );
    });

    it("再検索と離脱確認のキャンセルをまたいで選択を保持し、全解除で離脱確認を解除する", async () => {
        const user = renderScreen();
        await selectBooks(user, [morning]);

        fetchMock.mockResolvedValueOnce(page([evening]));
        await searchBooks(user, "夕方");
        expect(registerButton(1)).toBeEnabled();

        const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
        const leaveButton = screen.getByRole("button", { name: "画面を離れる" });
        await user.click(leaveButton);
        expect(confirm).toHaveBeenCalledOnce();
        expect(leave).not.toHaveBeenCalled();

        await openSelectionPanel(user, 1);
        expect(within(selectionPanel()).getByText(morning.title)).toBeVisible();
        await user.click(screen.getByRole("button", { name: "すべて解除" }));
        await user.click(leaveButton);
        expect(confirm).toHaveBeenCalledOnce();
        expect(leave).toHaveBeenCalledOnce();
    });

    it("検索で本人記録の変更を確認した本を選択内に残し、再登録を止める", async () => {
        const user = renderScreen();
        await selectBooks(user, [morning]);
        fetchMock.mockResolvedValueOnce(
            page([{ ...morning, readingStatus: "want_to_read", readingRecordId: "latest-record" }]),
        );
        await searchBooks(user, "朝");

        expect(screen.getByRole("link", { name: /読んでみる/ })).toHaveAttribute(
            "href",
            "/library/latest-record",
        );
        expect(registerButton(1)).toBeDisabled();
        await openSelectionPanel(user, 1);
        expect(
            within(selectionPanel()).getByText("登録済みです。選択を解除してください。"),
        ).toBeVisible();
        expect(mockedRegisterBooksAsFinishedAction).not.toHaveBeenCalled();
    });
});

describe("読了本の一括登録", () => {
    const savedMorning = {
        volumeId: "morning",
        readingRecordId: "saved-morning",
        readingStatus: "finished",
    } as const;

    it("登録中は検索と選択を制限し、成功DTOで行を同期して本棚導線を出す", async () => {
        const user = renderScreen();
        fetchMock.mockResolvedValueOnce(page([morning, evening], 10));
        await searchBooks(user, "紙縒り");
        await user.click(selectionButton(morning.title));
        await openSelectionPanel(user, 1);

        const action =
            Promise.withResolvers<
                Awaited<ReturnType<typeof mockedRegisterBooksAsFinishedAction>>
            >();
        mockedRegisterBooksAsFinishedAction.mockReturnValueOnce(action.promise);
        await user.dblClick(registerButton(1));
        const pending = screen.getByRole("button", { name: "登録状況を確認しています..." });
        expect(pending).toHaveAttribute("aria-disabled", "true");
        expect(pending).toHaveAttribute("aria-busy", "true");
        expect(searchInput()).toBeDisabled();
        expect(screen.getByRole("button", { name: "検索" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "検索語をクリア" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "もっと見る" })).toBeDisabled();
        expect(selectionButton(evening.title)).toBeDisabled();
        expect(screen.getByRole("button", { name: `${morning.title}の選択を解除` })).toBeDisabled();
        expect(screen.getByRole("button", { name: "すべて解除" })).toBeDisabled();
        expect(mockedRegisterBooksAsFinishedAction).toHaveBeenCalledExactlyOnceWith({
            books: [{ volumeId: "morning", registrationProof: "proof-morning" }],
        });

        await act(async () => action.resolve({ success: true, data: [savedMorning] }));
        expect(screen.getByRole("status")).toHaveTextContent("1冊を登録しました。");
        expect(screen.getByRole("region", { name: "登録完了" })).toHaveFocus();
        expect(screen.getByRole("link", { name: "本棚を見る" })).toHaveAttribute(
            "href",
            "/library?tab=finished",
        );
        expect(screen.getByRole("link", { name: /読み終わった.*紙縒りの朝/ })).toHaveAttribute(
            "href",
            "/library/saved-morning",
        );
        expect(screen.queryByRole("button", { name: /紙縒りの朝/ })).not.toBeInTheDocument();
        expect(searchInput()).toHaveValue("紙縒り");
        expect(fetchMock).toHaveBeenCalledOnce();

        await user.click(screen.getByRole("button", { name: "登録完了のお知らせを閉じる" }));
        expect(screen.queryByRole("region", { name: "登録完了" })).not.toBeInTheDocument();
        expect(selectionPanel()).toHaveFocus();
        expect(registerButton(0)).toBeDisabled();
        expect(screen.getByRole("button", { name: "選択中の本（0冊）" })).toHaveAttribute(
            "aria-expanded",
            "false",
        );
    });

    it("成功表示の後、新しい本を選ぶと選択パネルへ切り替わる", async () => {
        const user = renderScreen();
        fetchMock.mockResolvedValueOnce(page([morning, evening]));
        await searchBooks(user, "紙縒り");
        await user.click(selectionButton(morning.title));
        mockedRegisterBooksAsFinishedAction.mockResolvedValueOnce({
            success: true,
            data: [savedMorning],
        });
        await user.click(registerButton(1));
        expect(screen.getByRole("region", { name: "登録完了" })).toBeVisible();

        await user.click(selectionButton(evening.title));
        expect(screen.queryByRole("region", { name: "登録完了" })).not.toBeInTheDocument();
        expect(registerButton(1)).toBeEnabled();
        expect(selectionButton(evening.title)).toHaveAttribute("aria-pressed", "true");
    });

    it("通常エラーでは選択と検索結果を保持し、詳細GETを実行しない", async () => {
        const user = renderScreen();
        await selectBooks(user, [morning]);
        mockedRegisterBooksAsFinishedAction.mockResolvedValueOnce({
            success: false,
            error: { code: "UPSTREAM_UNAVAILABLE", message: "時間をおいてお試しください。" },
        });

        await user.click(registerButton(1));
        expect(screen.getByRole("alert")).toHaveTextContent("時間をおいてお試しください。");
        expect(registerButton(1)).toBeEnabled();
        expect(selectionButton(morning.title)).toHaveAttribute("aria-pressed", "true");
        expect(screen.queryByRole("region", { name: "登録完了" })).not.toBeInTheDocument();
        expect(fetchMock).toHaveBeenCalledOnce();
    });

    it("CONFLICTで全冊の状態を照会し、登録済みの本を解除すると残りだけを再登録できる", async () => {
        const user = renderScreen();
        await selectBooks(user, [morning, evening]);
        mockedRegisterBooksAsFinishedAction.mockResolvedValueOnce({
            success: false,
            error: { code: "CONFLICT", message: "既に登録されている書籍が含まれています。" },
        });
        fetchMock
            .mockResolvedValueOnce(
                detail({ ...morning, readingStatus: "want_to_read", readingRecordId: "existing" }),
            )
            .mockResolvedValueOnce(detail({ ...evening, registrationProof: "fresh-evening" }));

        await user.click(registerButton(2));
        expect(fetchMock.mock.calls.slice(1).map(([url]) => url)).toEqual([
            "/api/books/volumes/morning",
            "/api/books/volumes/evening",
        ]);
        expect(screen.getByRole("link", { name: /読んでみる/ })).toHaveAttribute(
            "href",
            "/library/existing",
        );
        expect(registerButton(2)).toBeDisabled();
        expect(screen.queryByRole("region", { name: "登録完了" })).not.toBeInTheDocument();

        await openSelectionPanel(user, 2);
        expect(
            within(selectionPanel()).getByText("登録済みです。選択を解除してください。"),
        ).toBeVisible();
        await user.click(screen.getByRole("button", { name: `${morning.title}の選択を解除` }));

        mockedRegisterBooksAsFinishedAction.mockResolvedValueOnce({
            success: true,
            data: [
                {
                    volumeId: "evening",
                    readingStatus: "finished",
                    readingRecordId: "saved-evening",
                },
            ],
        });
        await user.click(registerButton(1));
        expect(mockedRegisterBooksAsFinishedAction).toHaveBeenLastCalledWith({
            books: [{ volumeId: "evening", registrationProof: "fresh-evening" }],
        });
        expect(screen.getByRole("status")).toHaveTextContent("1冊を登録しました。");
    });

    it("INTERNAL_ERROR後、照会で登録済みと確認しても今回の成功は表示しない", async () => {
        const user = renderScreen();
        await selectBooks(user, [morning]);
        mockedRegisterBooksAsFinishedAction.mockResolvedValueOnce({
            success: false,
            error: { code: "INTERNAL_ERROR", message: "登録状況を確認してください。" },
        });
        fetchMock.mockResolvedValueOnce(
            detail({ ...morning, readingStatus: "finished", readingRecordId: "confirmed" }),
        );

        await user.click(registerButton(1));
        expect(screen.getByRole("alert")).toHaveTextContent("登録状況を確認してください。");
        expect(screen.getByRole("link", { name: /読み終わった/ })).toHaveAttribute(
            "href",
            "/library/confirmed",
        );
        expect(screen.queryByRole("region", { name: "登録完了" })).not.toBeInTheDocument();
        expect(registerButton(1)).toBeDisabled();
        const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
        await user.click(screen.getByRole("button", { name: "画面を離れる" }));
        expect(confirm).not.toHaveBeenCalled();
        expect(mockedRegisterBooksAsFinishedAction).toHaveBeenCalledOnce();
    });

    it("Actionの通信例外と照会の部分失敗を扱い、全結果を待ってから未確認の再送を制限する", async () => {
        const user = renderScreen();
        await selectBooks(user, [morning, evening]);
        mockedRegisterBooksAsFinishedAction.mockRejectedValueOnce(
            new Error("Actionの応答を受信できませんでした"),
        );
        const pendingDetail = Promise.withResolvers<Response>();
        fetchMock
            .mockReturnValueOnce(pendingDetail.promise)
            .mockResolvedValueOnce(new Response(null, { status: 503 }));

        await user.click(registerButton(2));
        expect(screen.getByRole("button", { name: "登録状況を確認しています..." })).toHaveAttribute(
            "aria-disabled",
            "true",
        );
        expect(searchInput()).toBeDisabled();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();

        await act(async () =>
            pendingDetail.resolve(
                detail({ ...morning, readingStatus: "finished", readingRecordId: "confirmed" }),
            ),
        );
        expect(screen.getByRole("alert")).toHaveTextContent("登録結果を確認できませんでした。");
        expect(screen.getByRole("link", { name: /読み終わった/ })).toHaveAttribute(
            "href",
            "/library/confirmed",
        );
        expect(registerButton(2)).toBeDisabled();
        expect(searchInput()).toBeEnabled();

        await openSelectionPanel(user, 2);
        expect(
            within(selectionPanel()).getByText("登録状況を確認できませんでした。"),
        ).toBeVisible();
        await user.click(screen.getByRole("button", { name: `${morning.title}の選択を解除` }));
        expect(registerButton(1)).toBeDisabled();
        expect(selectionButton(evening.title)).toHaveAttribute("aria-pressed", "true");
        await user.click(selectionButton(evening.title));
        expect(selectionButton(evening.title)).toBeDisabled();
        expect(registerButton(0)).toBeDisabled();
        expect(mockedRegisterBooksAsFinishedAction).toHaveBeenCalledOnce();
        expect(screen.queryByRole("region", { name: "登録完了" })).not.toBeInTheDocument();
    });

    it("照会が全件失敗すると全冊を未確認のまま保持し、検索で確認できた本だけを解除する", async () => {
        const user = renderScreen();
        await selectBooks(user, [morning, evening]);
        await openSelectionPanel(user, 2);
        mockedRegisterBooksAsFinishedAction.mockResolvedValueOnce({
            success: false,
            error: { code: "INTERNAL_ERROR", message: "登録状況を確認してください。" },
        });
        fetchMock
            .mockRejectedValueOnce(new Error("照会の通信が途切れた"))
            .mockResolvedValueOnce(detail(morning)); // 別Volume IDの200も夕べの確認には使えない。

        await user.click(registerButton(2));
        expect(
            within(selectionPanel()).getAllByText("登録状況を確認できませんでした。"),
        ).toHaveLength(2);
        expect(registerButton(2)).toBeDisabled();
        expect(screen.queryByRole("link", { name: /読書記録を見る/ })).not.toBeInTheDocument();
        expect(screen.queryByRole("region", { name: "登録完了" })).not.toBeInTheDocument();
        expect(mockedRegisterBooksAsFinishedAction).toHaveBeenCalledOnce();

        fetchMock.mockResolvedValueOnce(page([{ ...morning, registrationProof: "fresh-morning" }]));
        await searchBooks(user, "朝");
        expect(screen.getByRole("button", { name: "選択中の本（2冊）" })).toHaveAttribute(
            "aria-expanded",
            "true",
        );
        expect(
            within(selectionPanel()).getAllByText("登録状況を確認できませんでした。"),
        ).toHaveLength(1);
        expect(registerButton(2)).toBeDisabled();

        await user.click(screen.getByRole("button", { name: `${evening.title}の選択を解除` }));
        expect(registerButton(1)).toBeEnabled();
        expect(mockedRegisterBooksAsFinishedAction).toHaveBeenCalledOnce();
        mockedRegisterBooksAsFinishedAction.mockResolvedValueOnce({
            success: true,
            data: [savedMorning],
        });
        await user.click(registerButton(1));
        expect(mockedRegisterBooksAsFinishedAction).toHaveBeenLastCalledWith({
            books: [{ volumeId: "morning", registrationProof: "fresh-morning" }],
        });
    });
});

describe("オンボーディングSTEP 1", () => {
    it("進捗を確認できない場合は登録とスキップを制限する", async () => {
        mockedSkipOnboardingStep1Action.mockResolvedValueOnce({
            success: false,
            error: {
                code: "CONFLICT",
                message: "初回設定の状態が変更されています。ページを再読み込みしてください。",
            },
        });
        mockedGetOnboardingStatusAction.mockResolvedValueOnce({
            success: false,
            error: {
                code: "INTERNAL_ERROR",
                message: "初回設定の進捗を取得できませんでした。",
            },
        });

        const user = renderScreen("onboarding");

        await selectBooks(user, [morning]);

        await user.click(screen.getByRole("button", { name: "後で登録する（スキップ）" }));

        expect(screen.getByRole("button", { name: "1冊をまとめて登録する" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "後で登録する（スキップ）" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "進捗を再確認する" })).toBeVisible();
        expect(screen.getByRole("button", { name: "進捗を再確認する" })).toBeEnabled();
    });

    it("STEP 1の進捗を再確認できた場合は選択を維持して操作制限を解除する", async () => {
        mockedSkipOnboardingStep1Action.mockResolvedValueOnce({
            success: false,
            error: {
                code: "CONFLICT",
                message: "初回設定の状態が変更されています。",
            },
        });
        mockedGetOnboardingStatusAction
            .mockResolvedValueOnce({
                success: false,
                error: {
                    code: "INTERNAL_ERROR",
                    message: "初回設定の進捗を取得できませんでした。",
                },
            })
            .mockRejectedValueOnce(new Error("進捗確認中の通信切断"))
            .mockResolvedValueOnce({
                success: true,
                data: "step1",
            });

        const user = renderScreen("onboarding");
        await selectBooks(user, [morning]);
        await user.click(skipButton());
        await user.click(recheckButton());

        expect(registerButton(1)).toBeDisabled();
        expect(skipButton()).toBeDisabled();
        expect(recheckButton()).toBeEnabled();
        expect(selectionButton(morning.title)).toHaveAttribute("aria-pressed", "true");

        await user.click(recheckButton());

        expect(screen.queryByRole("button", { name: "進捗を再確認する" })).not.toBeInTheDocument();
        expect(registerButton(1)).toBeEnabled();
        expect(skipButton()).toBeEnabled();
        expect(selectionPanel()).toHaveFocus();
        expect(selectionButton(morning.title)).toHaveAttribute("aria-pressed", "true");
        expect(mockedSkipOnboardingStep1Action).toHaveBeenCalledOnce();
        expect(mockedRegisterStep1BooksAction).not.toHaveBeenCalled();
        expect(mockedGetOnboardingStatusAction).toHaveBeenCalledTimes(3);
    });

    it.each(["登録", "スキップ"] as const)(
        "%sを先に押すと再描画前の二重送信と競合操作を止め、処理中の検索と選択変更を防ぐ",
        async (first) => {
            const registration = Promise.withResolvers<RegistrationResult>();
            const skip = Promise.withResolvers<SkipResult>();
            mockedRegisterStep1BooksAction.mockReturnValueOnce(registration.promise);
            mockedSkipOnboardingStep1Action.mockReturnValueOnce(skip.promise);
            mockedGetOnboardingStatusAction.mockResolvedValueOnce({ success: true, data: "step1" });

            const user = renderScreen("onboarding");
            fetchMock.mockResolvedValueOnce(page([morning, evening], 10));
            await searchBooks(user, "紙縒り");
            await user.click(selectionButton(morning.title));
            await openSelectionPanel(user, 1);

            const register = registerButton(1);
            const skipControl = skipButton();
            const remove = screen.getByRole("button", { name: `${morning.title}の選択を解除` });
            const clear = screen.getByRole("button", { name: "すべて解除" });
            const more = screen.getByRole("button", { name: "もっと見る" });
            const [firstButton, otherButton] =
                first === "登録" ? [register, skipControl] : [skipControl, register];
            act(() => {
                firstButton.click();
                firstButton.click();
                otherButton.click();
                more.click();
                remove.click();
                clear.click();
            });

            expect(mockedRegisterStep1BooksAction).toHaveBeenCalledTimes(first === "登録" ? 1 : 0);
            expect(mockedSkipOnboardingStep1Action).toHaveBeenCalledTimes(
                first === "スキップ" ? 1 : 0,
            );
            expect(mockedRegisterBooksAsFinishedAction).not.toHaveBeenCalled();
            expect(fetchMock).toHaveBeenCalledOnce();
            expect(searchInput()).toBeDisabled();
            expect(more).toBeDisabled();
            expect(remove).toBeDisabled();
            expect(clear).toBeDisabled();
            expect(selectionButton(evening.title)).toBeDisabled();
            expect(selectionButton(morning.title)).toHaveAttribute("aria-pressed", "true");
            expect(
                screen.queryByRole("button", { name: "登録状況を確認しています..." }) !== null,
            ).toBe(first === "登録");

            await act(async () => {
                if (first === "登録") {
                    registration.resolve({
                        success: false,
                        error: { code: "VALIDATION_ERROR", message: "登録できませんでした。" },
                    });
                } else {
                    skip.reject(new Error("スキップの応答を受信できませんでした"));
                }
            });

            expect(registerButton(1)).toBeEnabled();
            expect(skipButton()).toBeEnabled();
            expect(selectionButton(morning.title)).toHaveAttribute("aria-pressed", "true");
            expect(mockedGetOnboardingStatusAction).toHaveBeenCalledTimes(
                first === "スキップ" ? 1 : 0,
            );
        },
    );

    it.each([
        { failure: "CONFLICT", result: { success: true, data: "completed" }, path: "/receive" },
        {
            failure: "ONBOARDING_REQUIRED",
            result: { success: true, data: "step2" },
            path: "/onboarding",
        },
        { failure: "通信例外", result: { success: true, data: "step2" }, path: "/onboarding" },
        {
            failure: "INTERNAL_ERROR",
            result: {
                success: false,
                error: { code: "UNAUTHENTICATED", message: "ログインしてください。" },
            },
            path: "/login",
        },
    ] as const satisfies readonly { failure: string; result: ProgressResult; path: string }[])(
        "登録の$failure後は再確認で得た進捗・認証状態に従って$pathへ遷移する",
        async ({ failure, result, path }) => {
            const progress = Promise.withResolvers<ProgressResult>();
            mockedGetOnboardingStatusAction.mockReturnValueOnce(progress.promise);

            if (failure === "通信例外") {
                mockedRegisterStep1BooksAction.mockRejectedValueOnce(
                    new Error("登録の応答を受信できませんでした"),
                );
            } else {
                mockedRegisterStep1BooksAction.mockResolvedValueOnce({
                    success: false,
                    error: { code: failure, message: "現在の状態を確認してください。" },
                });
            }

            const user = renderScreen("onboarding");
            await selectBooks(user, [morning]);
            if (failure !== "ONBOARDING_REQUIRED") fetchMock.mockResolvedValueOnce(detail(morning));

            await user.click(registerButton(1));
            expect(mockedGetOnboardingStatusAction).toHaveBeenCalledOnce();
            expect(fetchMock).toHaveBeenCalledTimes(failure === "ONBOARDING_REQUIRED" ? 1 : 2);
            expect(registerButton(1)).toBeDisabled();
            expect(skipButton()).toBeDisabled();
            expect(searchInput()).toBeDisabled();

            const replace = mockLocationReplace();
            await act(async () => progress.resolve(result));

            expect(replace).toHaveBeenCalledExactlyOnceWith(path);
            expect(screen.queryByRole("region", { name: "登録完了" })).not.toBeInTheDocument();
            expect(registerButton(1)).toBeDisabled();
            expect(skipButton()).toBeDisabled();
            expect(selectionButton(morning.title)).toBeDisabled();
            expect(mockedRegisterStep1BooksAction).toHaveBeenCalledOnce();
            expect(mockedSkipOnboardingStep1Action).not.toHaveBeenCalled();
        },
    );

    it("STEP 1に復旧しても、未確認の書籍は再検索で確認できるまで登録を制限する", async () => {
        mockedRegisterStep1BooksAction.mockRejectedValueOnce(new Error("登録の応答を失った"));
        mockedGetOnboardingStatusAction
            .mockRejectedValueOnce(new Error("進捗を確認できなかった"))
            .mockResolvedValueOnce({ success: true, data: "step1" });

        const user = renderScreen("onboarding");
        await selectBooks(user, [morning]);
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 }));
        await user.click(registerButton(1));

        expect(registerButton(1)).toBeDisabled();
        expect(skipButton()).toBeDisabled();
        await user.click(recheckButton());

        expect(registerButton(1)).toBeDisabled();
        expect(skipButton()).toBeEnabled();
        expect(selectionButton(morning.title)).toHaveAttribute("aria-pressed", "true");
        expect(mockedRegisterStep1BooksAction).toHaveBeenCalledOnce();
        expect(mockedSkipOnboardingStep1Action).not.toHaveBeenCalled();

        fetchMock.mockResolvedValueOnce(page([morning]));
        await searchBooks(user, "紙縒り");
        expect(registerButton(1)).toBeEnabled();
        expect(selectionButton(morning.title)).toHaveAttribute("aria-pressed", "true");
        expect(mockedRegisterStep1BooksAction).toHaveBeenCalledOnce();
    });

    it.each(["登録", "スキップ"] as const)(
        "%sの確定成功時は選択を破棄し、対応する画面へ遷移する",
        async (operation) => {
            const registration = Promise.withResolvers<RegistrationResult>();
            const skip = Promise.withResolvers<SkipResult>();
            mockedRegisterStep1BooksAction.mockReturnValueOnce(registration.promise);
            mockedSkipOnboardingStep1Action.mockReturnValueOnce(skip.promise);
            const user = renderScreen("onboarding");
            await selectBooks(user, [morning]);
            await user.click(operation === "登録" ? registerButton(1) : skipButton());

            const replace = mockLocationReplace();
            await act(async () => {
                if (operation === "登録") {
                    registration.resolve({
                        success: true,
                        data: [
                            {
                                volumeId: morning.googleVolumeId,
                                readingRecordId: "new-record",
                                readingStatus: "finished",
                            },
                        ],
                    });
                } else {
                    skip.resolve({ success: true, data: null });
                }
            });

            expect(replace).toHaveBeenCalledExactlyOnceWith(
                operation === "登録" ? "/onboarding" : "/receive",
            );
            expect(selectionButton(morning.title)).toHaveAttribute("aria-pressed", "false");
            expect(registerButton(0)).toBeDisabled();
            expect(skipButton()).toBeDisabled();
            expect(mockedGetOnboardingStatusAction).not.toHaveBeenCalled();
            expect(mockedRegisterBooksAsFinishedAction).not.toHaveBeenCalled();
        },
    );

    it("再確認の連打と再確認中の登録・スキップを止める", async () => {
        mockedSkipOnboardingStep1Action.mockRejectedValueOnce(new Error("通信切断"));
        const progress = Promise.withResolvers<ProgressResult>();
        mockedGetOnboardingStatusAction
            .mockRejectedValueOnce(new Error("確認できませんでした"))
            .mockReturnValueOnce(progress.promise);
        const user = renderScreen("onboarding");
        await selectBooks(user, [morning]);
        await user.click(skipButton());

        const recheck = recheckButton();
        act(() => {
            recheck.click();
            recheck.click();
        });

        expect(mockedGetOnboardingStatusAction).toHaveBeenCalledTimes(2);
        expect(registerButton(1)).toBeDisabled();
        expect(skipButton()).toBeDisabled();
        expect(searchInput()).toBeDisabled();
        expect(screen.getByRole("button", { name: "進捗を確認しています..." })).toHaveAttribute(
            "aria-busy",
            "true",
        );

        await act(async () => progress.resolve({ success: true, data: "step1" }));
        expect(registerButton(1)).toBeEnabled();
        expect(mockedRegisterStep1BooksAction).not.toHaveBeenCalled();
        expect(mockedSkipOnboardingStep1Action).toHaveBeenCalledOnce();
    });

    it.each(["スキップ", "進捗確認"] as const)(
        "%sの応答前に画面を離れると古い応答による遷移を防ぐ",
        async (operation) => {
            const skip = Promise.withResolvers<SkipResult>();
            const progress = Promise.withResolvers<ProgressResult>();
            mockedGetOnboardingStatusAction.mockReturnValueOnce(progress.promise);
            if (operation === "スキップ") {
                mockedSkipOnboardingStep1Action.mockReturnValueOnce(skip.promise);
            } else {
                mockedSkipOnboardingStep1Action.mockRejectedValueOnce(new Error("通信切断"));
            }
            const user = userEvent.setup();
            const view = (activityMode: "visible" | "hidden") => (
                <NavigationGuardProvider>
                    <Activity mode={activityMode}>
                        <BookSearchScreen mode="onboarding" />
                    </Activity>
                </NavigationGuardProvider>
            );
            const { rerender } = render(view("visible"));
            await selectBooks(user, [morning]);
            await user.click(skipButton());
            expect(mockedGetOnboardingStatusAction).toHaveBeenCalledTimes(
                operation === "スキップ" ? 0 : 1,
            );

            const replace = mockLocationReplace();
            rerender(view("hidden"));
            await act(async () => {
                skip.resolve({ success: true, data: null });
                progress.resolve({ success: true, data: "completed" });
            });
            expect(replace).not.toHaveBeenCalled();

            rerender(view("visible"));
            expect(registerButton(0)).toBeDisabled();
            expect(skipButton()).toBeEnabled();
            expect(screen.queryByRole("list", { name: "検索結果" })).not.toBeInTheDocument();
        },
    );
});
