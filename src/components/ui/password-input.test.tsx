import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { PasswordInput } from "./password-input";

describe("PasswordInput", () => {
    it("ラベルで入力欄を識別でき、初期状態は伏せ字になる", () => {
        render(
            <>
                <label htmlFor="password">パスワード</label>
                <PasswordInput id="password" />
            </>,
        );

        expect(screen.getByLabelText("パスワード")).toHaveAttribute("type", "password");
        expect(screen.getByRole("button", { name: "パスワードを表示" })).toBeInTheDocument();
    });

    it("入力値と同じ入力要素を保ったまま、表示と伏せ字を切り替える", async () => {
        const user = userEvent.setup();
        render(<PasswordInput aria-label="パスワード" defaultValue="example" />);
        const input = screen.getByLabelText("パスワード");

        await user.type(input, "-draft");
        await user.click(screen.getByRole("button", { name: "パスワードを表示" }));
        expect(screen.getByLabelText("パスワード")).toBe(input);
        expect(input).toHaveAttribute("type", "text");
        expect(input).toHaveValue("example-draft");

        await user.click(screen.getByRole("button", { name: "パスワードを隠す" }));
        expect(screen.getByLabelText("パスワード")).toBe(input);
        expect(input).toHaveAttribute("type", "password");
        expect(input).toHaveValue("example-draft");
    });

    it("Controlled方式では表示切り替え後も入力と親の値の変更を反映する", async () => {
        function ControlledPassword() {
            const [password, setPassword] = useState("example");

            return (
                <>
                    <PasswordInput
                        aria-label="パスワード"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                    />
                    <button type="button" onClick={() => setPassword("")}>
                        入力を消去
                    </button>
                </>
            );
        }

        const user = userEvent.setup();
        render(<ControlledPassword />);
        const input = screen.getByLabelText("パスワード");
        await user.click(screen.getByRole("button", { name: "パスワードを表示" }));
        expect(input).toHaveValue("example");

        await user.type(input, "-draft");
        expect(input).toHaveValue("example-draft");
        await user.click(screen.getByRole("button", { name: "入力を消去" }));
        expect(input).toHaveValue("");
    });

    it("表示切り替えではフォームを送信せず、送信ボタンでは送信できる", async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn((event) => event.preventDefault());
        render(
            <form onSubmit={onSubmit}>
                <PasswordInput aria-label="パスワード" />
                <button type="submit">送信する</button>
            </form>,
        );

        const toggle = screen.getByRole("button", { name: "パスワードを表示" });
        expect(toggle).toHaveAttribute("type", "button");
        await user.click(toggle);
        await user.keyboard("{Enter}");
        expect(onSubmit).not.toHaveBeenCalled();

        await user.click(screen.getByRole("button", { name: "送信する" }));
        expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it("Tabで切り替えボタンに移動し、SpaceとEnterで操作できる", async () => {
        const user = userEvent.setup();
        render(<PasswordInput aria-label="パスワード" />);
        const input = screen.getByLabelText("パスワード");
        const toggle = screen.getByRole("button", { name: "パスワードを表示" });

        await user.tab();
        expect(input).toHaveFocus();
        await user.tab();
        expect(toggle).toHaveFocus();
        await user.keyboard(" ");
        expect(input).toHaveAttribute("type", "text");
        expect(toggle).toHaveAccessibleName("パスワードを隠す");
        expect(toggle).toHaveFocus();

        await user.keyboard("{Enter}");
        expect(input).toHaveAttribute("type", "password");
        expect(toggle).toHaveAccessibleName("パスワードを表示");
    });

    it("無効状態では入力と表示切り替えを無効化する", async () => {
        const user = userEvent.setup();
        render(<PasswordInput aria-label="パスワード" disabled />);
        const input = screen.getByLabelText("パスワード");
        const toggle = screen.getByRole("button", { name: "パスワードを表示" });

        expect(input).toBeDisabled();
        expect(toggle).toBeDisabled();
        await user.click(toggle);
        expect(input).toHaveAttribute("type", "password");
    });

    it("読み取り専用では編集できず、表示切り替えはできる", async () => {
        const user = userEvent.setup();
        render(<PasswordInput aria-label="パスワード" readOnly defaultValue="example" />);
        const input = screen.getByLabelText("パスワード");
        const toggle = screen.getByRole("button", { name: "パスワードを表示" });

        expect(input).toHaveAttribute("readonly");
        await user.click(toggle);
        expect(input).toHaveAttribute("type", "text");
        await user.type(input, "-draft");
        expect(input).toHaveValue("example");
    });

    it("委譲した属性と入力補助の無効設定を切り替え後も維持する", async () => {
        const user = userEvent.setup();
        const ref = createRef<HTMLInputElement>();
        render(
            <>
                <PasswordInput
                    ref={ref}
                    name="password"
                    autoComplete="new-password"
                    aria-label="新しいパスワード"
                    aria-invalid
                    aria-describedby="password-error"
                    required
                />
                <p id="password-error">パスワードを確認してください。</p>
            </>,
        );

        const input = screen.getByLabelText("新しいパスワード");
        expect(ref.current).toBe(input);
        expect(input).toHaveAttribute("name", "password");
        expect(input).toBeRequired();
        expect(input).toHaveAttribute("type", "password");
        expect(input).toHaveAttribute("spellcheck", "false");
        expect(input).toHaveAttribute("autocorrect", "off");
        expect(input).toHaveAttribute("autocapitalize", "none");
        await user.click(screen.getByRole("button", { name: "パスワードを表示" }));

        expect(ref.current).toBe(input);
        expect(input).toHaveAttribute("type", "text");
        expect(input).toHaveAttribute("spellcheck", "false");
        expect(input).toHaveAttribute("autocorrect", "off");
        expect(input).toHaveAttribute("autocapitalize", "none");
        expect(ref.current).toHaveAttribute("autocomplete", "new-password");
        expect(input).toHaveAttribute("aria-invalid", "true");
        expect(input).toHaveAccessibleDescription("パスワードを確認してください。");
    });
});
