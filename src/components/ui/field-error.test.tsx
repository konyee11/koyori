import { Field } from "@base-ui/react/field";
import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { FieldError } from "./field-error";
import { Input } from "./input";

describe("FieldError", () => {
    it("エラーがない入力欄ではエラー文を表示しない", () => {
        render(
            <Field.Root>
                <Field.Label>表示名</Field.Label>
                <Input defaultValue="読書好き" />
                <FieldError>表示名を入力してください。</FieldError>
            </Field.Root>,
        );

        const input = screen.getByRole("textbox", { name: "表示名" });
        expect(screen.queryByText("表示名を入力してください。")).not.toBeInTheDocument();
        expect(input).not.toHaveAttribute("aria-invalid", "true");
        expect(input).not.toHaveAccessibleDescription();
    });

    it("必須欄を編集して空にしてからフォーカスを外すと、該当するエラーと入力欄が関連付く", async () => {
        const user = userEvent.setup();
        render(
            <Field.Root validationMode="onBlur">
                <Field.Label>メールアドレス</Field.Label>
                <Input type="email" required />
                <FieldError match="valueMissing">メールアドレスを入力してください。</FieldError>
                <FieldError match="typeMismatch">
                    メールアドレスの形式を確認してください。
                </FieldError>
            </Field.Root>,
        );

        const input = screen.getByRole("textbox", { name: "メールアドレス" });
        await user.tab();
        expect(input).toHaveFocus();
        await user.keyboard("a{Backspace}");
        await user.tab();

        expect(await screen.findByText("メールアドレスを入力してください。")).toBeVisible();
        expect(
            screen.queryByText("メールアドレスの形式を確認してください。"),
        ).not.toBeInTheDocument();
        expect(input).toHaveAttribute("aria-invalid", "true");
        expect(input).toHaveAccessibleDescription("メールアドレスを入力してください。");
    });

    it("補足説明とエラー文の両方が入力欄のアクセシブルな説明になる", () => {
        render(
            <Field.Root invalid>
                <Field.Label>表示名</Field.Label>
                <Input />
                <Field.Description>プロフィールに表示されます。</Field.Description>
                <FieldError match>この表示名は使用できません。</FieldError>
            </Field.Root>,
        );

        const input = screen.getByRole("textbox", { name: "表示名" });
        expect(input).toHaveAttribute("aria-invalid", "true");
        expect(input).toHaveAccessibleDescription(
            expect.stringContaining("プロフィールに表示されます。"),
        );
        expect(input).toHaveAccessibleDescription(
            expect.stringContaining("この表示名は使用できません。"),
        );
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("外部エラーの発生と解消に合わせて表示と関連付けが変わる", async () => {
        const field = (error?: string) => (
            <Field.Root invalid={Boolean(error)}>
                <Field.Label>表示名</Field.Label>
                <Input />
                <Field.Description>プロフィールに表示されます。</Field.Description>
                {error && <FieldError match>{error}</FieldError>}
            </Field.Root>
        );
        const error = "この表示名は使用できません。";
        const { rerender } = render(field());
        const input = screen.getByRole("textbox", { name: "表示名" });
        expect(input).toHaveAccessibleDescription("プロフィールに表示されます。");

        rerender(field(error));
        expect(await screen.findByText(error)).toBeVisible();
        expect(input).toHaveAttribute("aria-invalid", "true");
        expect(input).toHaveAccessibleDescription(expect.stringContaining(error));

        rerender(field());
        await waitFor(() => {
            expect(screen.queryByText(error)).not.toBeInTheDocument();
            expect(input).not.toHaveAttribute("aria-invalid", "true");
            expect(input).toHaveAccessibleDescription("プロフィールに表示されます。");
        });
    });

    it("match=falseでも通常の入力検証でエラーになれば表示する", async () => {
        const user = userEvent.setup();
        render(
            <Field.Root validationMode="onBlur">
                <Field.Label>表示名</Field.Label>
                <Input required />
                <FieldError match={false}>表示名を入力してください。</FieldError>
            </Field.Root>,
        );

        await user.tab();
        await user.keyboard("a{Backspace}");
        await user.tab();

        expect(await screen.findByText("表示名を入力してください。")).toBeVisible();
        expect(screen.getByRole("textbox", { name: "表示名" })).toHaveAccessibleDescription(
            "表示名を入力してください。",
        );
    });

    it("renderと状態に応じたclassNameを渡してもエラーと入力欄が関連付く", () => {
        render(
            <Field.Root invalid>
                <Field.Label>表示名</Field.Label>
                <Input />
                <FieldError
                    match
                    render={<p />}
                    className={(state) => (state.valid === false ? "font-bold" : undefined)}
                >
                    表示名を確認してください。
                </FieldError>
            </Field.Root>,
        );

        const error = screen.getByText("表示名を確認してください。");
        expect(error.tagName).toBe("P");
        expect(error).toHaveClass("font-bold", "text-error");
        expect(screen.getByRole("textbox", { name: "表示名" })).toHaveAccessibleDescription(
            "表示名を確認してください。",
        );
    });
});
