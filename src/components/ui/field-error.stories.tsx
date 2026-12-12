import { Field } from "@base-ui/react/field";
import { useState } from "react";
import preview from "../../../.storybook/preview";

import { Button } from "./button";
import { FieldError } from "./field-error";
import { Input } from "./input";

const meta = preview.meta({ title: "UI/FieldError", component: FieldError });

export const Valid = meta.story({
    render: () => (
        <Field.Root className="flex w-full max-w-sm flex-col gap-1">
            <Field.Label>表示名</Field.Label>
            <Input defaultValue="読書好き" />
            <Field.Description>プロフィールに表示されます。</Field.Description>
            <FieldError>表示名を入力してください。</FieldError>
        </Field.Root>
    ),
});

export const Required = meta.story({
    render: () => (
        <Field.Root className="flex w-full max-w-sm flex-col gap-1" validationMode="onBlur">
            <Field.Label>表示名</Field.Label>
            <Input required />
            <FieldError match="valueMissing">表示名を入力してください。</FieldError>
        </Field.Root>
    ),
});

export const ExternalError = meta.story({
    render: function Render() {
        const [hasError, setHasError] = useState(false);

        return (
            <div className="flex w-full max-w-sm flex-col items-start gap-3">
                <Field.Root className="flex w-full flex-col gap-1" invalid={hasError}>
                    <Field.Label>表示名</Field.Label>
                    <Input defaultValue="読書好き" />
                    <Field.Description>プロフィールに表示されます。</Field.Description>
                    {hasError && <FieldError match>この表示名は使用できません。</FieldError>}
                </Field.Root>
                <Button variant="outline" onClick={() => setHasError((current) => !current)}>
                    {hasError ? "外部エラーを解消" : "外部エラーを表示"}
                </Button>
            </div>
        );
    },
});

export const LongMessage = meta.story({
    render: () => (
        <Field.Root className="flex w-full max-w-xs flex-col gap-1" invalid>
            <Field.Label>表示名</Field.Label>
            <Input defaultValue="読書好き" />
            <FieldError match>
                入力内容を確認してください。表示名には使用できない文字が含まれています。該当する文字を取り除いて再試行してください。照合用の入力例
                ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789
            </FieldError>
        </Field.Root>
    ),
});
