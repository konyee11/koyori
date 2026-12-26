import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    NavigationGuardProvider,
    useConfirmNavigation,
} from "@/components/providers/navigation-guard-provider.tsx";
import { registerBooksAsFinishedAction } from "@/features/books/actions/register-books-as-finished.ts";
import type { BookDetailResponse, BookSearchEntry, BookSearchResponse } from "../types";
import { BookSearchScreen } from "./book-search-screen";

vi.mock("@/features/books/actions/register-books-as-finished.ts", () => ({
    registerBooksAsFinishedAction: vi.fn(),
}));
vi.mock("@/features/onboarding/actions/register-step1-books.ts", () => ({
    registerOnboardingStep1BooksAction: vi.fn(),
}));

const mockRegisterBooksAsFinishedAction = vi.mocked(registerBooksAsFinishedAction);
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

function renderScreen() {
    const user = userEvent.setup();
    render(
        <NavigationGuardProvider>
            <BookSearchScreen />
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
        expect(mockRegisterBooksAsFinishedAction).not.toHaveBeenCalled();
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
            Promise.withResolvers<Awaited<ReturnType<typeof mockRegisterBooksAsFinishedAction>>>();
        mockRegisterBooksAsFinishedAction.mockReturnValueOnce(action.promise);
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
        expect(mockRegisterBooksAsFinishedAction).toHaveBeenCalledExactlyOnceWith({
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
        mockRegisterBooksAsFinishedAction.mockResolvedValueOnce({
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
        mockRegisterBooksAsFinishedAction.mockResolvedValueOnce({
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
        mockRegisterBooksAsFinishedAction.mockResolvedValueOnce({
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

        mockRegisterBooksAsFinishedAction.mockResolvedValueOnce({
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
        expect(mockRegisterBooksAsFinishedAction).toHaveBeenLastCalledWith({
            books: [{ volumeId: "evening", registrationProof: "fresh-evening" }],
        });
        expect(screen.getByRole("status")).toHaveTextContent("1冊を登録しました。");
    });

    it("INTERNAL_ERROR後、照会で登録済みと確認しても今回の成功は表示しない", async () => {
        const user = renderScreen();
        await selectBooks(user, [morning]);
        mockRegisterBooksAsFinishedAction.mockResolvedValueOnce({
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
        expect(mockRegisterBooksAsFinishedAction).toHaveBeenCalledOnce();
    });

    it("Actionの通信例外と照会の部分失敗を扱い、全結果を待ってから未確認の再送を制限する", async () => {
        const user = renderScreen();
        await selectBooks(user, [morning, evening]);
        mockRegisterBooksAsFinishedAction.mockRejectedValueOnce(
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
        expect(mockRegisterBooksAsFinishedAction).toHaveBeenCalledOnce();
        expect(screen.queryByRole("region", { name: "登録完了" })).not.toBeInTheDocument();
    });

    it("照会が全件失敗すると全冊を未確認のまま保持し、検索で確認できた本だけを解除する", async () => {
        const user = renderScreen();
        await selectBooks(user, [morning, evening]);
        await openSelectionPanel(user, 2);
        mockRegisterBooksAsFinishedAction.mockResolvedValueOnce({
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
        expect(mockRegisterBooksAsFinishedAction).toHaveBeenCalledOnce();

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
        expect(mockRegisterBooksAsFinishedAction).toHaveBeenCalledOnce();
        mockRegisterBooksAsFinishedAction.mockResolvedValueOnce({
            success: true,
            data: [savedMorning],
        });
        await user.click(registerButton(1));
        expect(mockRegisterBooksAsFinishedAction).toHaveBeenLastCalledWith({
            books: [{ volumeId: "morning", registrationProof: "fresh-morning" }],
        });
    });
});
