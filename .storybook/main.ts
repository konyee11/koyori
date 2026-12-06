import { defineMain } from "@storybook/nextjs-vite/node";
import tailwindcss from "@tailwindcss/vite";
import { mergeConfig } from "vite";

export default defineMain({
    stories: ["../src/**/*.stories.tsx"],
    framework: {
        name: "@storybook/nextjs-vite",
        options: {},
    },
    async viteFinal(config) {
        return mergeConfig(config, {
            plugins: [tailwindcss()],
        });
    },
});
