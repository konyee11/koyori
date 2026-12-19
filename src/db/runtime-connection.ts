import {
    validateTlsEnvironment,
    validateE2eDatabaseUrl,
    validateLocalDatabaseUrl,
    validateRemoteDatabaseUrl,
} from "@/db/connection-guard.mts";

type RuntimeConnectionEnv = {
    NODE_TLS_REJECT_UNAUTHORIZED?: string;
    NODE_ENV?: string;
    VERCEL?: string;
    VERCEL_ENV?: string;
    DATABASE_URL?: string;
    KOYORI_PREVIEW_DB_HOST?: string;
    KOYORI_E2E?: string;
    KOYORI_PRODUCTION_DB_HOST?: string;
};

export function resolveRuntimeDatabaseUrl(env: RuntimeConnectionEnv): string {
    validateTlsEnvironment(env.NODE_TLS_REJECT_UNAUTHORIZED);

    if (env.KOYORI_E2E !== undefined && env.KOYORI_E2E !== "1") {
        throw new Error("Invalid KOYORI_E2E mode");
    }

    if (env.VERCEL !== undefined || env.VERCEL_ENV !== undefined) {
        if (env.KOYORI_E2E === "1") {
            throw new Error("E2E mode is forbidden on Vercel");
        }
        if (env.VERCEL !== "1") {
            throw new Error("Invalid VERCEL environment");
        }
        if (env.NODE_ENV !== "production") {
            throw new Error("Invalid NODE_ENV environment");
        }
        if (env.VERCEL_ENV !== "preview" && env.VERCEL_ENV !== "production") {
            throw new Error("Invalid VERCEL_ENV environment");
        }
        return validateRemoteDatabaseUrl(env.DATABASE_URL, {
            environment: env.VERCEL_ENV,
            mode: "pooled",
            hosts: {
                preview: env.KOYORI_PREVIEW_DB_HOST,
                production: env.KOYORI_PRODUCTION_DB_HOST,
            },
        });
    }
    if (
        env.NODE_ENV !== "development" &&
        env.NODE_ENV !== "production" &&
        env.NODE_ENV !== "test"
    ) {
        throw new Error("Invalid NODE_ENV environment");
    }
    if (env.KOYORI_E2E === "1") {
        return validateE2eDatabaseUrl(env.DATABASE_URL);
    }

    const databaseName = env.NODE_ENV === "test" ? "koyori_test" : "koyori";
    return validateLocalDatabaseUrl(env.DATABASE_URL, databaseName);
}
