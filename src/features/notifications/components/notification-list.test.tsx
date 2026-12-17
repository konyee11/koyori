import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import type { NotificationListItem } from "../types";
import { NotificationList } from "./notification-list";

const item: NotificationListItem = {
    id: "one",
    type: "want_to_read",
    isRead: false,
    createdAt: "2026-03-01T01:00:00Z",
    actor: { id: "reader", name: "読者A", imageUrl: null },
    book: { title: "火車" },
    destination: { kind: "letter", letterId: "letter" },
};

const page = {
    status: "success" as const,
    items: [item, { ...item, id: "two", isRead: true }],
    nextCursor: "next",
    moreStatus: "idle" as const,
};

function actions() {
    return { onSelect: vi.fn(), onReload: vi.fn(), onLoadMore: vi.fn() };
}

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

it.each([
    ["want_to_read", "読者Aさんが『火車』に興味を持ちました。", "book-open"],
    ["finished", "読者Aさんが『火車』を読み終えました。", "book-check"],
    ["feedback_received", "読者Aさんから『火車』の感想が届きました。", "mail"],
] as const)("%s の文言・強調・種別アイコンを表示する", (type, message, icon) => {
    render(<NotificationList {...actions()} state={{ ...page, items: [{ ...item, type }] }} />);
    const row = screen.getByRole("listitem");
    expect(row).toHaveTextContent(message);
    expect([...row.querySelectorAll("strong")].map((node) => node.textContent)).toEqual([
        "読者Aさん",
        "火車",
    ]);
    expect(row.querySelector(`.lucide-${icon}`)).toHaveAttribute("aria-hidden", "true");
    expect(within(row).queryByRole("link")).toBeNull();
});

it("退会と書名欠損を個別に扱い、画像取得失敗でも既定アバターと種別を残す", () => {
    const image = new Image();
    vi.stubGlobal(
        "Image",
        class {
            constructor() {
                return image;
            }
        },
    );
    const items = [
        { ...item, actor: null },
        { ...item, id: "two", book: { title: null } },
        { ...item, id: "three", actor: null, book: { title: null } },
        { ...item, id: "four", actor: { id: "b", name: "読者B", imageUrl: "/missing.png" } },
    ];
    render(<NotificationList {...actions()} state={{ ...page, items }} />);
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("ある読者が『火車』に興味を持ちました。");
    expect(rows[1]).toHaveTextContent("読者Aさんがあなたの紹介した本に興味を持ちました。");
    expect(rows[2]).toHaveTextContent("ある読者があなたの紹介した本に興味を持ちました。");
    expect(image.src).toContain("/missing.png");
    fireEvent.error(image);
    expect(rows[3].querySelector("img")).toBeNull();
    expect(rows[3].querySelector(".lucide-user-round")).toBeInTheDocument();
    expect(rows[3].querySelector(".lucide-book-open")).toBeInTheDocument();
});

it("未読は遷移先がなくても選択でき、既読・遷移不可だけが閲覧専用になる", async () => {
    const user = userEvent.setup();
    const handlers = actions();
    const items = [
        ...page.items,
        { ...item, id: "three", destination: null },
        { ...item, id: "four", isRead: true, destination: null },
    ];
    render(<NotificationList {...handlers} state={{ ...page, items, nextCursor: null }} />);
    const rows = screen.getAllByRole("listitem");
    expect(screen.getAllByText("この内容は現在閲覧できません")).toHaveLength(2);
    expect(within(rows[3]).queryByRole("button")).toBeNull();
    expect(rows[3]).toHaveTextContent("既読");
    expect(handlers.onSelect).not.toHaveBeenCalled();
    for (const row of rows.slice(0, 3)) {
        await user.tab();
        expect(within(row).getByRole("button")).toHaveFocus();
        await user.keyboard("{Enter}");
    }
    await user.click(rows[3]);
    expect(handlers.onSelect.mock.calls).toEqual([["one"], ["two"], ["three"]]);
});

it("初回読込・失敗・再読み込み・空・全件既読を区別する", async () => {
    const user = userEvent.setup();
    const handlers = actions();
    const { rerender } = render(<NotificationList {...handlers} state={{ status: "loading" }} />);
    expect(screen.getByRole("status")).toHaveTextContent("通知を読み込んでいます");
    expect(screen.queryByText("まだ通知はありません")).toBeNull();
    rerender(<NotificationList {...handlers} state={{ status: "error" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("通知を読み込めませんでした");
    await user.click(screen.getByRole("button", { name: "再読み込み" }));
    expect(handlers.onReload).toHaveBeenCalledOnce();
    rerender(<NotificationList {...handlers} state={{ ...page, items: [], nextCursor: null }} />);
    expect(screen.getByRole("heading")).toHaveTextContent("まだ通知はありません");
    expect(
        screen.getByText("あなたが紹介した一冊が、誰かの読書につながる日を楽しみに。"),
    ).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
    rerender(
        <NotificationList
            {...handlers}
            state={{ ...page, items: [page.items[1]], nextCursor: null }}
        />,
    );
    expect(screen.queryByText("まだ通知はありません")).toBeNull();
    expect(screen.getByText("既読")).toBeInTheDocument();
});

it("追加読込の二重操作を抑止し、一覧を保って再試行・先頭更新・終端を切り替える", async () => {
    const user = userEvent.setup();
    const handlers = actions();
    const { rerender } = render(<NotificationList {...handlers} state={page} />);
    const list = screen.getByRole("list");
    await user.click(screen.getByRole("button", { name: "もっと見る" }));
    rerender(<NotificationList {...handlers} state={{ ...page, moreStatus: "loading" }} />);
    const loading = screen.getByRole("button", { busy: true });
    expect(loading).toHaveAccessibleName("読み込み中");
    await user.click(loading);
    await user.keyboard("{Enter}");
    expect(handlers.onLoadMore).toHaveBeenCalledOnce();
    rerender(<NotificationList {...handlers} state={{ ...page, moreStatus: "error" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("読み込めませんでした");
    await user.click(screen.getByRole("button", { name: "再試行" }));
    expect(handlers.onLoadMore).toHaveBeenCalledTimes(2);
    rerender(<NotificationList {...handlers} state={{ ...page, moreStatus: "invalid" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("通知一覧を更新する必要があります。");
    await user.click(screen.getByRole("button", { name: "一覧を更新" }));
    expect(handlers.onReload).toHaveBeenCalledOnce();
    rerender(<NotificationList {...handlers} state={{ ...page, nextCursor: null }} />);
    expect(screen.getByRole("list")).toBe(list);
    expect(screen.getAllByRole("button")).toHaveLength(2);
});

it("選択中は全行の再選択を抑止し、遅い処理だけスピナーに替え、失敗後も未読を保つ", async () => {
    vi.useFakeTimers();
    const request = Promise.withResolvers<void>();
    const handlers = actions();
    handlers.onSelect.mockReturnValueOnce(request.promise);
    const { rerender } = render(<NotificationList {...handlers} state={page} />);
    const [first, second] = screen.getAllByRole("button");
    first.focus();
    fireEvent.click(first);
    expect(first).toHaveFocus();
    expect(first).toHaveAttribute("aria-busy", "true");
    expect(second).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("status")).toHaveTextContent("通知を開いています");
    fireEvent.click(first);
    fireEvent.click(second);
    expect(handlers.onSelect).toHaveBeenCalledOnce();
    const row = screen.getAllByRole("listitem")[0];
    act(() => vi.advanceTimersByTime(299));
    expect(row.querySelector(".lucide-loader-circle")).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(row.querySelector(".lucide-loader-circle")).toBeInTheDocument();
    expect(first).toHaveTextContent("未読");
    await act(async () => request.reject(new Error("fixture")));
    expect(screen.getByRole("alert")).toHaveTextContent("通知を開けませんでした");
    expect(first).toHaveTextContent("未読");
    expect(second).toHaveAttribute("aria-disabled", "false");
    await act(async () => {
        fireEvent.click(first);
    });
    expect(handlers.onSelect).toHaveBeenCalledTimes(2);
    expect(first).toHaveTextContent("未読");
    expect(screen.queryByRole("alert")).toBeNull();
    rerender(
        <NotificationList
            {...handlers}
            state={{ ...page, items: [{ ...item, isRead: true }, page.items[1]] }}
        />,
    );
    expect(first).toHaveTextContent("既読");
});

it("一覧の時計は1つだけで、時刻更新後も順序を保ち、破棄時に選択待ちタイマーも解除する", () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse(item.createdAt) + 30_000);
    const handlers = actions();
    handlers.onSelect.mockReturnValueOnce(new Promise(() => {}));
    const { unmount } = render(<NotificationList {...handlers} state={page} />);
    expect(vi.getTimerCount()).toBe(1);
    expect(screen.getAllByText("今")).toHaveLength(2);
    const rows = screen.getAllByRole("listitem");
    act(() => vi.advanceTimersByTime(30_000));
    expect(screen.getAllByText("1分前")).toHaveLength(2);
    expect(screen.getAllByRole("listitem")[0]).toBe(rows[0]);
    fireEvent.click(within(rows[0]).getByRole("button"));
    expect(vi.getTimerCount()).toBe(2);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
});
