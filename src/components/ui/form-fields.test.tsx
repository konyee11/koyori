import { Field } from "@base-ui/react/field";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { Button } from "./button";
import { FieldError } from "./field-error";
import { Input } from "./input";
import { PasswordInput } from "./password-input";
import { Textarea } from "./textarea";

describe("共通フォーム部品の連携", () => {
    it("PasswordInputは無効状態をFieldから受け取り、表示切替も無効になる", async () => {
        const user = userEvent.setup();
        render(
            <Field.Root disabled>
                <Field.Label>パスワード</Field.Label>
                <PasswordInput />
            </Field.Root>,
        );

        const input = screen.getByLabelText("パスワード");
        const toggle = screen.getByRole("button", { name: "パスワードを表示" });
        expect(input).toBeDisabled();
        expect(toggle).toBeDisabled();
        await user.tab();
        expect(toggle).not.toHaveFocus();
        await user.click(toggle);
        expect(input).toHaveAttribute("type", "password");
    });

    it("PasswordInputの関数形式のrenderに入力propsと最新のField状態が渡る", () => {
        const ref = createRef<HTMLInputElement>();
        const field = (disabled: boolean) => (
            <Field.Root name="password" disabled={disabled}>
                <Field.Label>パスワード</Field.Label>
                <PasswordInput
                    ref={ref}
                    autoComplete="current-password"
                    render={(props, state) => (
                        <input {...props} data-field-disabled={state.disabled} />
                    )}
                />
            </Field.Root>
        );
        const { rerender } = render(field(false));
        const input = screen.getByLabelText("パスワード");
        const toggle = screen.getByRole("button", { name: "パスワードを表示" });
        expect(ref.current).toBe(input);
        expect(input).toHaveAttribute("name", "password");
        expect(input).toHaveAttribute("autocomplete", "current-password");
        expect(input).toHaveAttribute("type", "password");
        expect(input).toHaveAttribute("data-field-disabled", "false");
        expect(input).toBeEnabled();
        expect(toggle).toBeEnabled();

        rerender(field(true));
        expect(screen.getByLabelText("パスワード")).toBe(input);
        expect(input).toHaveAttribute("data-field-disabled", "true");
        expect(input).toBeDisabled();
        expect(toggle).toBeDisabled();

        rerender(field(false));
        expect(screen.getByLabelText("パスワード")).toBe(input);
        expect(input).toHaveAttribute("data-field-disabled", "false");
        expect(input).toBeEnabled();
        expect(toggle).toBeEnabled();
    });

    it("PasswordInputはFieldの説明とエラーに関連付き、キーボードで切り替えても送信しない", async () => {
        const user = userEvent.setup();
        const ref = createRef<HTMLInputElement>();
        const renderRef = createRef<HTMLInputElement>();
        const submit = vi.fn();
        const note = "1行目\n  2行目  ";
        render(
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    submit(Object.fromEntries(new FormData(event.currentTarget)));
                }}
            >
                <Field.Root name="displayName">
                    <Field.Label>表示名</Field.Label>
                    <Input defaultValue="読書好き" />
                </Field.Root>
                <Field.Root invalid>
                    <Field.Label>パスワード</Field.Label>
                    <PasswordInput
                        ref={ref}
                        render={<input ref={renderRef} />}
                        name="password"
                        autoComplete="new-password"
                        defaultValue="demo-password"
                    />
                    <Field.Description>入力内容を確認できます。</Field.Description>
                    <FieldError match>入力内容を再確認してください。</FieldError>
                </Field.Root>
                <Field.Root name="note">
                    <Field.Label>メモ</Field.Label>
                    <Field.Control render={<Textarea />} defaultValue={note} />
                </Field.Root>
                <Field.Root name="disabledNote" disabled>
                    <Field.Label>無効なメモ</Field.Label>
                    <Field.Control render={<Textarea />} defaultValue="送信対象外" />
                </Field.Root>
                <Field.Root name="disabledPassword" disabled>
                    <Field.Label>無効なパスワード</Field.Label>
                    <PasswordInput defaultValue="excluded" />
                </Field.Root>
                <Button type="submit">送信</Button>
            </form>,
        );

        const input = screen.getByLabelText("パスワード", { exact: true });
        expect(input).toBe(ref.current);
        expect(input).toBe(renderRef.current);
        expect(input).toHaveAttribute("aria-invalid", "true");
        expect(input).toHaveAccessibleDescription(
            expect.stringContaining("入力内容を確認できます。"),
        );
        expect(input).toHaveAccessibleDescription(
            expect.stringContaining("入力内容を再確認してください。"),
        );
        expect(screen.getByRole("textbox", { name: "無効なメモ" })).toBeDisabled();

        await user.tab();
        await user.tab();
        expect(input).toHaveFocus();
        await user.tab();
        expect(document.activeElement).toHaveAccessibleName("パスワードを表示");
        await user.keyboard("[Space]");
        expect(input).toHaveAttribute("type", "text");
        await user.keyboard("{Enter}");
        expect(input).toHaveAttribute("type", "password");
        expect(screen.getByLabelText("パスワード", { exact: true })).toBe(input);
        expect(input).toHaveAttribute("autocomplete", "new-password");
        expect(input).toHaveAttribute("name", "password");
        expect(submit).not.toHaveBeenCalled();

        await user.tab();
        expect(screen.getByRole("textbox", { name: "メモ" })).toHaveValue(note);
        await user.tab();
        expect(screen.getByRole("button", { name: "送信" })).toHaveFocus();
        await user.keyboard("{Enter}");
        expect(submit).toHaveBeenCalledExactlyOnceWith({
            displayName: "読書好き",
            password: "demo-password",
            note,
        });
    });

    it("TextareaはField.Controlのrenderで制御入力とエラーの関連付けが動作する", async () => {
        const user = userEvent.setup();
        function Example() {
            const [value, setValue] = useState("");
            return (
                <Field.Root validationMode="onChange">
                    <Field.Label>メモ</Field.Label>
                    <Field.Control
                        render={<Textarea />}
                        value={value}
                        onValueChange={setValue}
                        required
                    />
                    <Field.Description>複数行で入力できます。</Field.Description>
                    <FieldError match="valueMissing">メモを入力してください。</FieldError>
                </Field.Root>
            );
        }
        render(<Example />);

        const input = screen.getByRole("textbox", { name: "メモ" });
        const help = "複数行で入力できます。";
        const error = "メモを入力してください。";
        expect(input).toHaveAccessibleDescription(help);
        await user.type(input, "1行目{Enter}  2行目  ");
        expect(input).toHaveValue("1行目\n  2行目  ");
        await user.clear(input);
        expect(await screen.findByText(error)).toBeVisible();
        expect(input).toHaveAttribute("aria-invalid", "true");
        expect(input).toHaveAccessibleDescription(expect.stringContaining(help));
        expect(input).toHaveAccessibleDescription(expect.stringContaining(error));

        await user.type(input, "修正済み");
        expect(screen.queryByText(error)).not.toBeInTheDocument();
        expect(input).not.toHaveAttribute("aria-invalid", "true");
        expect(input).toHaveAccessibleDescription(help);
    });
});
