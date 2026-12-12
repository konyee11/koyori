import { definePreview } from "@storybook/nextjs-vite";

import "../src/app/globals.css";
import { gildaDisplay, zenKakuGothicNew, zenOldMincho } from "../src/app/fonts";

export default definePreview({
    addons: [],

    globalTypes: {
        theme: {
            toolbar: {
                title: "Theme",
                items: ["light", "dark"],
                dynamicTitle: true,
            },
        },
    },

    initialGlobals: {
        theme: "light",
    },

    decorators: [
        (Story, context) => {
            const isDark = context.globals.theme === "dark";
            document.documentElement.classList.toggle("dark", isDark);
            document.documentElement.classList.add(
                gildaDisplay.variable,
                zenKakuGothicNew.variable,
                zenOldMincho.variable,
            );
            return Story();
        },
    ],
});
