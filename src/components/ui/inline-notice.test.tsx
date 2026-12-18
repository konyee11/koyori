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

it("compactでも通知の役割と本文を維持し、通常表示に戻せる", () => {
    const heading = "短時間に操作が集中しました。時間をおいてお試しください。";
    const { rerender } = render(
        <InlineNotice compact variant="error" role="alert" heading={heading} />,
    );
    const notice = screen.getByRole("alert");
    expect(notice).toHaveTextContent(heading);
    expect(notice).toHaveClass("p-3", "wrap-anywhere", "text-error", "bg-error-background");
    expect(notice.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(notice.querySelector("svg")).toHaveClass("size-4");
    expect(within(notice).getByText(heading).parentElement).toHaveClass(
        "text-(length:--text-small)",
        "font-medium",
    );

    rerender(
        <InlineNotice variant="error" role="alert" heading={heading}>
            再度お試しください。
        </InlineNotice>,
    );
    expect(notice).toHaveClass("p-4");
    expect(notice.querySelector("svg")).toHaveClass("size-5");
    expect(within(notice).getByText(heading).parentElement).toHaveClass(
        "text-(length:--text-body)",
        "font-bold",
    );
});

it.each([undefined, null, false, true, ""])(
    "childrenが %s の場合は補足要素を生成しない",
    (children) => {
        const heading = "エラーが発生しました。";

        render(
            <InlineNotice variant="error" role="alert" heading={heading}>
                {children}
            </InlineNotice>,
        );

        const notice = screen.getByRole("alert");

        expect(notice.children).toHaveLength(1);
    },
);

it.each([0, "補足説明", <span key="detail">詳細</span>])(
    "表示可能なchildrenでは補足要素を生成する",
    (children) => {
        render(
            <InlineNotice role="alert" heading="お知らせ">
                {children}
            </InlineNotice>,
        );

        const notice = screen.getByRole("alert");

        expect(notice.children).toHaveLength(2);
        expect(notice.children[1]).not.toBeEmptyDOMElement();
    },
);
