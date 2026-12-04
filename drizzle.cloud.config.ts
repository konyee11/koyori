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

const credentialEnv = parseEnv(readFileSync(`.env.migrate.${target}.local`, "utf8"));

const hostsEnv = parseEnv(readFileSync(".env.migrate.hosts.local", "utf8"));

const databaseUrl = resolveMigrationDatabaseUrl(target, credentialEnv.DATABASE_DIRECT_URL, {
    preview: hostsEnv.KOYORI_PREVIEW_DB_HOST,
    production: hostsEnv.KOYORI_PRODUCTION_DB_HOST,
});

export default defineConfig({
    dialect: "postgresql",
    schema: ["./src/db/schema.ts", "./src/db/auth-schema.ts"],
    out: "./drizzle",
    dbCredentials: {
        url: databaseUrl,
    },
});
