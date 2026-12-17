import { mocked, within } from "storybook/test";

import preview from "../../../.storybook/preview";
import { authClient } from "@/lib/auth-client";
import { AccountMenu } from "./account-menu";

const meta = preview.meta({
    title: "UI/AccountMenu",
    component: AccountMenu,
    decorators: [
        (Story) => (
            <div className="flex min-h-56 justify-end">
                <Story />
            </div>
        ),
    ],
    beforeEach: () => {
        mocked(authClient.signOut).mockReset();
        mocked(authClient.signOut).mockRejectedValue(new Error("Storybook fixture"));
    },
});

export const Default = meta.story({
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole("button", { name: "アカウント" }));
    },
});

export const Pending = meta.story({
    beforeEach: () => {
        // 保留状態を表示したまま確認するため、応答を返さない。
        mocked(authClient.signOut).mockImplementation(() => new Promise(() => {}));
    },
    play: async ({ canvas, canvasElement, userEvent }) => {
        await userEvent.click(canvas.getByRole("button", { name: "アカウント" }));
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(await body.findByRole("menuitem", { name: "ログアウト" }));
    },
});

export const Failed = meta.story({
    play: async ({ canvas, canvasElement, userEvent }) => {
        await userEvent.click(canvas.getByRole("button", { name: "アカウント" }));
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(await body.findByRole("menuitem", { name: "ログアウト" }));
        await body.findByRole("alert");
    },
});
