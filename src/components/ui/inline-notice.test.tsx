import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";

import { InlineNotice } from "./inline-notice";

it("見出しと本文を表示し、エラーにも通知roleを自動設定しない", () => {
    render(
        <InlineNotice variant="error" heading="保存できませんでした">
            入力内容は保持されています。
        </InlineNotice>,
    );

    expect(screen.getByText("保存できませんでした")).toBeVisible();
    expect(screen.getByText("入力内容は保持されています。")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
});

it("呼び出し側で通知roleと標準HTML属性を指定できる", () => {
    render(
        <InlineNotice
            variant="warning"
            heading="送信結果を確認できませんでした"
            role="alert"
            id="send-notice"
            title="送信状況"
            aria-atomic="true"
        />,
    );

    const notice = screen.getByRole("alert");
    expect(notice).toHaveAttribute("id", "send-notice");
    expect(notice).toHaveAttribute("title", "送信状況");
    expect(notice).toHaveAttribute("aria-atomic", "true");
    expect(within(notice).getByText("送信結果を確認できませんでした")).toBeVisible();
});

it("既に存在するLive Regionの中で通知内容を更新できる", () => {
    const { rerender } = render(<div role="status" />);
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();

    rerender(
        <div role="status">
            <InlineNotice variant="success" heading="保存しました">
                読書の記録を更新しました。
            </InlineNotice>
        </div>,
    );

    expect(screen.getByRole("status")).toBe(status);
    expect(status).toHaveTextContent("保存しました");
    expect(status).toHaveTextContent("読書の記録を更新しました。");
});
