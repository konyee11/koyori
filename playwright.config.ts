import { defineConfig, devices } from "@playwright/test";

const host = "127.0.0.1";
const port = 3100;
const baseURL = `http://${host}:${port}`;

export default defineConfig({
    testDir: "./tests/e2e",
    workers: 1,
    projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
    use: { baseURL },
    webServer: {
        command: "node scripts/start-e2e.mts",
        url: `${baseURL}/login`,
        reuseExistingServer: false,
        timeout: 120_000,
        gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
    },
});
