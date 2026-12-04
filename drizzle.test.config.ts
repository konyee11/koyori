import { defineConfig } from "drizzle-kit";
import { getLocalTestDatabaseUrl } from "./src/db/connection-guard.mts";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { validateTlsEnvironment } from "./src/db/connection-guard.mts";

validateTlsEnvironment(process.env.NODE_TLS_REJECT_UNAUTHORIZED);

const content = readFileSync(".env.local", "utf8");
const env = parseEnv(content);

const databaseUrl = env.DATABASE_URL;

export default defineConfig({
    dialect: "postgresql",
    schema: ["./src/db/schema.ts", "./src/db/auth-schema.ts"],
    out: "./drizzle",
    dbCredentials: {
        url: getLocalTestDatabaseUrl(databaseUrl),
    },
});
