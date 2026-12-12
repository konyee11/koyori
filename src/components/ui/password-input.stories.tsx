import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { type ComponentProps, useState } from "react";

import { PasswordInput } from "./password-input";

type StoryArgs = Pick<
    ComponentProps<typeof PasswordInput>,
    "aria-label" | "autoComplete" | "defaultValue" | "disabled" | "readOnly"
>;

const meta = {
    title: "UI/PasswordInput",
    component: PasswordInput,
    args: {
        "aria-label": "パスワード",
        autoComplete: "current-password",
    },
} satisfies Meta<StoryArgs>;

export default meta;
type Story = StoryObj<StoryArgs>;

export const Default: Story = {
    render: (args) => (
        <div className="flex flex-col gap-2">
            <label htmlFor="password-input-default">パスワード</label>
            <PasswordInput {...args} aria-label={undefined} id="password-input-default" />
        </div>
    ),
};

export const Controlled: Story = {
    args: {
        "aria-label": "新しいパスワード",
        autoComplete: "new-password",
    },
    render: function Render(args) {
        const [password, setPassword] = useState("");

        return (
            <PasswordInput
                {...args}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
            />
        );
    },
};

export const Disabled: Story = { args: { disabled: true } };

export const ReadOnly: Story = {
    args: { readOnly: true, defaultValue: "storybook-example" },
};

export const Invalid: Story = {
    render: (args) => (
        <div className="flex flex-col gap-2">
            <PasswordInput {...args} aria-invalid aria-describedby="password-input-error" />
            <p id="password-input-error" className="text-(length:--text-small) text-error">
                パスワードを確認してください。
            </p>
        </div>
    ),
};
