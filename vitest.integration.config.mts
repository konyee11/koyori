import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { getLocalTestDatabaseUrl } from "./src/db/connection-guard.mts";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { validateTlsEnvironment } from "./src/db/connection-guard.mts";

validateTlsEnvironment(process.env.NODE_TLS_REJECT_UNAUTHORIZED);

const content = readFileSync(".env.local", "utf8");
const env = parseEnv(content);

const databaseUrl = env.DATABASE_URL;

export default defineConfig({
    resolve: {
        alias: {
            "@": fileURLToPath(new URL("./src", import.meta.url)),
        },
    },
    test: {
        environment: "node",
        include: ["tests/integration/**/*.test.ts"],
        testTimeout: 15_000,
        env: {
            DATABASE_URL: getLocalTestDatabaseUrl(databaseUrl),
        },
    },
});
