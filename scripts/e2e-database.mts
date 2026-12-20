import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { validateE2eDatabaseUrl, validateTlsEnvironment } from "../src/db/connection-guard.mts";

export function readE2eDatabaseUrl(): string {
    validateTlsEnvironment(process.env.NODE_TLS_REJECT_UNAUTHORIZED);
    if (process.env.VERCEL !== undefined || process.env.VERCEL_ENV !== undefined) {
        throw new Error("E2E is forbidden on Vercel");
    }

    const env = parseEnv(readFileSync(".env.e2e.local", "utf8"));
    return validateE2eDatabaseUrl(env.KOYORI_E2E_DATABASE_URL);
}
