import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

import { AccountMenu } from "./account-menu";

const { signOut } = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ authClient: { signOut } }));

beforeEach(() => {
    signOut.mockReset();
});

it("ログアウト選択でメニューを維持し、閉じて開き直しても処理中と失敗を保持する", async () => {
    const user = userEvent.setup();
    const request = Promise.withResolvers<{ error: { message: string } }>();
    signOut.mockReturnValueOnce(request.promise);
    render(<AccountMenu />);

    const trigger = screen.getByRole("button", { name: "アカウント" });
    await user.tab();
    expect(trigger).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    const logout = await screen.findByRole("menuitem", { name: "ログアウト" });
    await waitFor(() => expect(logout).toHaveFocus());
    await user.keyboard("{Enter}");

    expect(
        within(screen.getByRole("menu")).getByRole("menuitem", { name: "ログアウト中..." }),
    ).toHaveAttribute("aria-disabled", "true");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
    await user.keyboard("{ArrowDown}");
    expect(await screen.findByRole("menuitem", { name: "ログアウト中..." })).toHaveAttribute(
        "aria-disabled",
        "true",
    );

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await act(async () => request.resolve({ error: { message: "fixture" } }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await waitFor(() => expect(trigger).toHaveFocus());
    await user.keyboard("{ArrowDown}");
    const retryItem = await screen.findByRole("menuitem", { name: "ログアウト" });
    await waitFor(() => expect(retryItem).toHaveFocus());
    expect(within(screen.getByRole("menu")).getByRole("alert")).toHaveTextContent(
        "ログアウトに失敗しました。",
    );
    expect(signOut).toHaveBeenCalledTimes(1);

    const retry = Promise.withResolvers<never>();
    signOut.mockReturnValueOnce(retry.promise);
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "ログアウト中..." })).toBeInTheDocument();
    await act(async () => retry.reject(new Error("fixture")));
});

it("未実装の退会項目はキーボードで選べず、遷移しない", async () => {
    const user = userEvent.setup();
    const destination = window.location.href;
    render(<AccountMenu />);

    await user.tab();
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(screen.getByRole("menuitem", { name: "ログアウト" })).toHaveFocus());
    const deletion = screen.getByRole("menuitem", { name: "退会手続きへ進む" });
    expect(deletion).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{End}");
    expect(deletion).toHaveFocus();
    await user.keyboard("{Enter}[Space]");
    expect(screen.getByRole("menu")).toBeVisible();
    expect(window.location.href).toBe(destination);
    expect(signOut).not.toHaveBeenCalled();
});
