import preview from "../../../.storybook/preview";

import { Button } from "./button";

const meta = preview.meta({
    title: "UI/Button",
    component: Button,
    args: {
        children: "手紙を送る",
    },
});

export const Default = meta.story({});

export const Outline = meta.story({
    args: {
        variant: "outline",
    },
});

export const Destructive = meta.story({
    args: {
        variant: "destructive",
        children: "削除する",
    },
});

export const Disabled = meta.story({
    args: {
        disabled: true,
    },
});
