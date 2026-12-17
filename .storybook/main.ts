import { fileURLToPath } from "node:url";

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
            resolve: {
                alias: [
                    {
                        find: /^@\/lib\/auth-client$/,
                        replacement: fileURLToPath(
                            new URL("./mocks/auth-client.ts", import.meta.url),
                        ),
                    },
                ],
            },
        });
    },
});
