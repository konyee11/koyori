import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { UserMenu } from "@/components/ui/user-menu";
import { NavigationGuardProvider } from "@/components/providers/navigation-guard-provider";
import type { NotificationListProps } from "./notification-list";
import { NotificationPanel } from "./notification-panel";

const route = vi.hoisted(() => ({ pathname: "", search: "" }));
vi.mock("next/navigation", () => ({
    usePathname: () => route.pathname,
    useSearchParams: () => new URLSearchParams(route.search),
}));
vi.mock("@/lib/auth-client", () => ({ authClient: { signOut: vi.fn() } }));
vi.mock("@/components/providers/motion-preference-provider", () => ({
    useMotionPreference: () => ({ enabled: true, effectiveEnabled: true, setEnabled: vi.fn() }),
}));

beforeEach(() => {
    route.pathname = "/receive";
    route.search = "";
});

function createList(): NotificationListProps {
    return {
        state: {
            status: "success",
            items: [
                {
                    id: "one",
                    type: "finished",
                    actor: null,
                    book: { title: "火車" },
                    isRead: false,
                    destination: null,
                    createdAt: "2026-01-10T12:00:00Z",
                },
            ],
            nextCursor: "next",
            moreStatus: "idle",
        },
        onReload: vi.fn(),
        onLoadMore: vi.fn(),
        onSelect: vi.fn(),
    };
}

it.each([
    [undefined, "", "通知"],
    [null, "?", "通知、未読件数を取得できませんでした"],
    [0, "", "通知、未読0件"],
    [1, "1", "通知、未読1件"],
    [99, "99", "通知、未読99件"],
    [100, "99+", "通知、未読100件"],
    [125, "99+", "通知、未読125件"],
] as const)("件数 %s でバッジと読み上げを区別しベルを操作できる", async (count, badge, label) => {
    const user = userEvent.setup();
    render(<NotificationPanel unreadCount={count} />);
    const bell = screen.getByRole("button", { name: label });
    expect(bell.textContent).toBe(badge);
    expect(bell).toHaveAttribute("aria-expanded", "false");
    await user.hover(bell);
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(bell);
    expect(bell).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("dialog", { name: "通知" })).toHaveTextContent(
        "通知機能は準備中です。",
    );
    expect(screen.queryByRole("list")).toBeNull();
    await user.click(bell);
    expect(screen.queryByRole("dialog")).toBeNull();
});

it("見出しから行と追加ボタンを往復し、Escでベルに戻る。URLと履歴を維持する", async () => {
    const user = userEvent.setup();
    const list = createList();
    const { href } = window.location;
    const length = history.length;
    render(<NotificationPanel list={list} />);
    const bell = screen.getByRole("button", { name: "通知" });
    await user.tab();
    expect(bell).toHaveFocus();
    await user.keyboard("{Enter}");
    const dialog = screen.getByRole("dialog", { name: "通知" });
    expect(dialog).not.toHaveAttribute("aria-modal", "true");
    const title = within(dialog).getByRole("heading", { name: "通知" });
    expect(dialog).toHaveAttribute("aria-labelledby", title.id);
    await waitFor(() => expect(title).toHaveFocus());
    await user.tab();
    const row = within(dialog).getByRole("button", { name: /火車/ });
    expect(row).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "もっと見る" })).toHaveFocus();
    await user.tab({ shift: true });
    expect(row).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(bell).toHaveFocus());
    expect(list.onSelect).not.toHaveBeenCalled();
    expect(window.location.href).toBe(href);
    expect(history.length).toBe(length);
});

it("外側の操作とフォーカスを妨げずユーザーメニューと相互に切り替わる", async () => {
    const user = userEvent.setup();
    const outside = vi.fn();
    render(
        <NavigationGuardProvider>
            <NotificationPanel />
            <UserMenu name="読者" image={null} />
            <button onClick={outside}>更新</button>
        </NavigationGuardProvider>,
    );
    const bell = screen.getByRole("button", { name: "通知" });
    const menu = screen.getByRole("button", { name: "ユーザーメニュー" });
    await user.click(bell);
    await user.click(menu);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByRole("menu")).toBeVisible();
    await user.click(bell);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("dialog")).toBeVisible();
    const button = screen.getByRole("button", { name: "更新" });
    await user.click(button);
    expect(outside).toHaveBeenCalledOnce();
    expect(button).toHaveFocus();
    expect(screen.queryByRole("dialog")).toBeNull();
});

it.each(["pathname", "search", "close"] as const)(
    "%s の変更で位置と選択状態を破棄し、古い結果を反映しない",
    async (change) => {
        const user = userEvent.setup();
        const request = Promise.withResolvers<void>();
        const list = { ...createList(), onSelect: vi.fn(() => request.promise) };
        const { rerender } = render(<NotificationPanel list={list} />);
        const bell = () => screen.getByRole("button", { name: "通知" });
        await user.click(bell());
        const scroll = screen.getByRole("list").parentElement!;
        scroll.scrollTop = 120;
        await user.click(screen.getByRole("button", { name: /火車/ }));
        expect(scroll.scrollTop).toBe(120);
        expect(screen.getByRole("status")).toHaveTextContent("通知を開いています");
        if (change === "close") {
            await user.keyboard("{Escape}");
        } else {
            route[change] = change === "pathname" ? "/books" : "tab=sent";
            rerender(<NotificationPanel list={list} />);
        }
        expect(screen.queryByRole("dialog")).toBeNull();
        await user.click(bell());
        expect(screen.getByRole("list").parentElement?.scrollTop).toBe(0);
        expect(screen.getByRole("button", { name: /火車/ })).toHaveAttribute(
            "aria-disabled",
            "false",
        );
        await act(async () => request.reject(new Error("fixture")));
        expect(screen.queryByRole("alert")).toBeNull();
        expect(screen.getByRole("dialog")).toBeVisible();
    },
);
