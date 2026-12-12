import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";

import { InlineLoading } from "./inline-loading";
import { Skeleton } from "./skeleton";

it("Skeletonは呼び出し側の属性と形状を受け取り、支援技術から隠れる", () => {
    render(<Skeleton id="book-cover-placeholder" className="h-18 w-12 rounded-full" />);

    const skeleton = document.getElementById("book-cover-placeholder");
    expect(skeleton).toHaveClass("h-18", "w-12", "rounded-full");
    expect(skeleton).toHaveAttribute("aria-hidden", "true");
    expect(skeleton).toBeEmptyDOMElement();
});

it("InlineLoadingは既定ラベルを表示し、通知roleを自動付与しない", () => {
    const { container } = render(<InlineLoading />);

    expect(screen.getByText("読み込み中…")).toBeVisible();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
});

it("InlineLoadingは独自ラベル・通知role・標準属性を受け取る", () => {
    render(
        <InlineLoading
            role="status"
            id="book-list-status"
            aria-atomic="true"
            className="justify-start"
            label="次の書籍を読み込み中…"
        />,
    );

    const loading = screen.getByRole("status");
    expect(loading).toHaveAttribute("id", "book-list-status");
    expect(loading).toHaveAttribute("aria-atomic", "true");
    expect(loading).toHaveClass("justify-start");
    const label = within(loading).getByText("次の書籍を読み込み中…");
    expect(label).toBeVisible();
    expect(label.closest("[aria-hidden=true]")).toBeNull();
});
