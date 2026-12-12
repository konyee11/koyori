import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { Button } from "./button";
import { ErrorState } from "./error-state";

it("取得失敗の見出しと説明を表示し、通知roleを付けない", () => {
    render(
        <ErrorState
            heading={<h3>読み込めませんでした</h3>}
            description="通信状況を確認してください。"
        />,
    );

    expect(screen.getByRole("heading", { level: 3, name: "読み込めませんでした" })).toBeVisible();
    expect(screen.getByText("通信状況を確認してください。")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
});

it("標準属性とclassNameを渡せる", () => {
    render(
        <ErrorState
            role="region"
            aria-labelledby="load-error"
            id="load-result"
            className="max-w-64"
            heading={<h2 id="load-error">読み込めませんでした</h2>}
            description="通信状況を確認してください。"
        />,
    );

    const region = screen.getByRole("region", { name: "読み込めませんでした" });
    expect(region).toHaveAttribute("id", "load-result");
    expect(region).toHaveClass("max-w-64");
});

it("合成した復旧操作にTabで移動し、Enterで呼び出し側の処理を実行できる", async () => {
    const user = userEvent.setup();
    const retry = vi.fn();
    render(
        <ErrorState
            heading={<h2>読み込めませんでした</h2>}
            description="通信状況を確認してください。"
        >
            <Button type="button" variant="outline" onClick={retry}>
                もう一度試す
            </Button>
        </ErrorState>,
    );

    await user.tab();
    expect(screen.getByRole("button", { name: "もう一度試す" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(retry).toHaveBeenCalledOnce();
});
