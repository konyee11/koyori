import { Field } from "@base-ui/react/field";
import { useState } from "react";

import preview from "../../../.storybook/preview";
import { Button } from "./button";
import { FieldError } from "./field-error";
import { Input } from "./input";
import { PasswordInput } from "./password-input";
import { Textarea } from "./textarea";

const meta = preview.meta({ title: "UI/FormFields" });

export const Integrated = meta.story({
    render: function Render() {
        const [passwordDisabled, setPasswordDisabled] = useState(false);
        const [note, setNote] = useState("読書の記録です。");
        const [submittedFields, setSubmittedFields] = useState<string[]>([]);

        return (
            <form
                className="mx-auto grid w-full max-w-sm gap-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    setSubmittedFields(Array.from(new FormData(event.currentTarget).keys()));
                }}
            >
                <Field.Root name="displayName" className="grid gap-1">
                    <Field.Label>表示名</Field.Label>
                    <Input defaultValue="読書好き" autoComplete="nickname" />
                </Field.Root>
                <Field.Root name="password" disabled={passwordDisabled} className="grid gap-1">
                    <Field.Label>パスワード</Field.Label>
                    <PasswordInput autoComplete="new-password" />
                    <Field.Description>
                        確認用の架空のパスワードを入力してください。
                    </Field.Description>
                </Field.Root>
                <label className="flex items-center gap-2">
                    <input
                        type="checkbox"
                        checked={passwordDisabled}
                        onChange={(event) => setPasswordDisabled(event.currentTarget.checked)}
                    />
                    パスワード欄を無効にする
                </label>
                <Field.Root name="note" className="grid gap-1" validationMode="onChange">
                    <Field.Label>メモ</Field.Label>
                    <Field.Control
                        render={<Textarea />}
                        value={note}
                        onValueChange={setNote}
                        required
                    />
                    <Field.Description>複数行で入力できます。</Field.Description>
                    <FieldError match="valueMissing">メモを入力してください。</FieldError>
                </Field.Root>
                <Button type="submit">送信を確認</Button>
                <output>
                    {submittedFields.length > 0
                        ? `送信項目 ${submittedFields.join("、")}`
                        : "未送信"}
                </output>
            </form>
        );
    },
});
