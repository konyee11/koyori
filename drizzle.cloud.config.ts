import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { defineConfig } from "drizzle-kit";

import { validateTlsEnvironment } from "./src/db/connection-guard.mts";
import {
    resolveMigrationTarget,
    validateMigrationConfirmation,
    resolveMigrationDatabaseUrl,
} from "./src/db/migration-connection.mts";

validateTlsEnvironment(process.env.NODE_TLS_REJECT_UNAUTHORIZED);

const target = resolveMigrationTarget(process.env.KOYORI_MIGRATION_TARGET);

validateMigrationConfirmation(target, process.env.KOYORI_CONFIRM_PRODUCTION_MIGRATION);

const filePath = `.env.migrate.${target}.local`;
const content = readFileSync(filePath, "utf8");
const env = parseEnv(content);

const databaseUrl = resolveMigrationDatabaseUrl(target, env);

export default defineConfig({
    dialect: "postgresql",
    schema: ["./src/db/schema.ts", "./src/db/auth-schema.ts"],
    out: "./drizzle",
    dbCredentials: {
        url: databaseUrl,
    },
});
