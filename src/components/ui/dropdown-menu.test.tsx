import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "./dropdown-menu";

it("キー操作で項目を選択でき、Escで閉じると起動ボタンに戻る", async () => {
    const user = userEvent.setup();
    const select = vi.fn();
    render(
        <DropdownMenu>
            <DropdownMenuTrigger>表示設定</DropdownMenuTrigger>
            <DropdownMenuContent>
                <DropdownMenuItem>新しい順</DropdownMenuItem>
                <DropdownMenuItem onClick={select}>古い順</DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>,
    );

    const trigger = screen.getByRole("button", { name: "表示設定" });
    await user.tab();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "新しい順" })).toHaveFocus();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(select).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await user.keyboard("{Enter}{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
});

it("外側のボタンはメニューを閉じる操作と自身の操作を1回で実行できる", async () => {
    const user = userEvent.setup();
    const performOutsideAction = vi.fn();
    render(
        <>
            <DropdownMenu>
                <DropdownMenuTrigger>表示設定</DropdownMenuTrigger>
                <DropdownMenuContent>
                    <DropdownMenuItem>新しい順</DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            <button type="button" onClick={performOutsideAction}>
                更新
            </button>
        </>,
    );

    await user.tab();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("menu")).toBeVisible();
    const outside = screen.getByRole("button", { name: "更新" });
    await user.click(outside);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(performOutsideAction).toHaveBeenCalledOnce();
    expect(outside).toHaveFocus();
});
