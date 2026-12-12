import preview from "../../../.storybook/preview";

import { ToggleButton } from "@/components/ui/toggle-button.tsx";
import { useState } from "react";

const meta = preview.meta({
    title: "UI/ToggleButton",
    component: ToggleButton,
    args: {
        children: "手紙からの出会い",
    },
});

export const Default = meta.story({});

export const Pressed = meta.story({
    args: {
        defaultPressed: true,
    },
});

export const Disabled = meta.story({
    args: {
        disabled: true,
    },
});

export const DisabledPressed = meta.story({
    args: {
        defaultPressed: true,
        disabled: true,
    },
});

export const Controlled = meta.story({
    render: function Render(args) {
        const [pressed, setPressed] = useState(false);

        return <ToggleButton {...args} pressed={pressed} onPressedChange={setPressed} />;
    },
});
