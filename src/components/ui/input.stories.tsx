import preview from "../../../.storybook/preview";

import { Input } from "./input";
import { useState } from "react";

const meta = preview.meta({
    title: "UI/Input",
    component: Input,
    args: {
        placeholder: "メールアドレスを入力",
        type: "email",
    },
});

export const Default = meta.story({});

export const WithLabel = meta.story({
    render: (args) => (
        <div className="flex flex-col gap-2">
            <label htmlFor="email">メールアドレス</label>
            <Input {...args} id="email" />
        </div>
    ),
});

export const Disabled = meta.story({
    args: {
        disabled: true,
    },
});

export const Invalid = meta.story({
    render: (args) => (
        <div className="flex flex-col gap-2">
            <label htmlFor="invalid-email">メールアドレス</label>
            <Input
                {...args}
                id="invalid-email"
                aria-invalid
                aria-describedby="email-error"
                defaultValue="invalid-email"
            />
            <p id="email-error" className="text-(length:--text-small) text-error">
                メールアドレスの形式が正しくありません。
            </p>
        </div>
    ),
});

export const ReadOnly = meta.story({
    args: {
        readOnly: true,
        defaultValue: "読み取り専用",
    },
});

export const Controlled = meta.story({
    render: function Render(args) {
        const [input, setInput] = useState("");

        return <Input {...args} value={input} onChange={(e) => setInput(e.target.value)} />;
    },
});
