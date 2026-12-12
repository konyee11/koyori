import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";

import { Input } from "./input";

describe("Input", () => {
    it("ラベルによって入力欄を取得できる", () => {
        render(
            <>
                <label htmlFor="email">メールアドレス</label>
                <Input id="email" type="email" />
            </>,
        );

        const input = screen.getByRole("textbox", { name: "メールアドレス" });
        expect(input).toBeInTheDocument();
    });

    it("文字を入力できる", async () => {
        const user = userEvent.setup();
        render(<Input aria-label="ユーザー名" />);

        const input = screen.getByRole("textbox", { name: "ユーザー名" });
        await user.type(input, "小西");

        expect(input).toHaveValue("小西");
    });

    it("ラベルをクリックすると入力欄にフォーカスがうつる", async () => {
        const user = userEvent.setup();
        render(
            <>
                <label htmlFor="email">メールアドレス</label>
                <Input id="email" type="email" />
            </>,
        );

        const label = screen.getByText("メールアドレス");
        const input = screen.getByRole("textbox", { name: "メールアドレス" });
        expect(input).not.toHaveFocus();

        await user.click(label);
        expect(input).toHaveFocus();
    });

    it("無効状態では文字を入力できない", async () => {
        const user = userEvent.setup();

        render(<Input aria-label="ユーザー名" disabled />);

        const input = screen.getByRole("textbox", { name: "ユーザー名" });
        expect(input).toBeDisabled();

        await user.type(input, "小西");
        expect(input).toHaveValue("");
    });

    it("読み取り専用では入力値を変更できない", async () => {
        const user = userEvent.setup();

        render(<Input aria-label="ユーザー名" defaultValue="小西" readOnly />);

        const input = screen.getByRole("textbox", { name: "ユーザー名" });

        expect(input).toHaveAttribute("readonly");

        await user.click(input);
        expect(input).toHaveFocus();

        await user.type(input, "田中");
        expect(input).toHaveValue("小西");
    });

    it("入力エラーと説明文が関連付けられている", () => {
        render(
            <>
                <Input aria-label="メールアドレス" aria-invalid aria-describedby="email-error" />
                <p id="email-error">メールアドレスの形式が正しくありません。</p>
            </>,
        );

        const input = screen.getByRole("textbox", { name: "メールアドレス" });

        expect(input).toHaveAttribute("aria-invalid", "true");

        expect(input).toHaveAccessibleDescription("メールアドレスの形式が正しくありません。");
    });
});
