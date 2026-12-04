import { validateRemoteDatabaseUrl } from "./connection-guard.mts";

type MigrationTarget = "preview" | "production";

type MigrationConnectionEnv = {
    DATABASE_DIRECT_URL?: string;
    KOYORI_PREVIEW_DB_HOST?: string;
    KOYORI_PRODUCTION_DB_HOST?: string;
};

export function resolveMigrationTarget(target: string | undefined): MigrationTarget {
    if (target !== "preview" && target !== "production") {
        throw new Error("Invalid migration target");
    }
    return target;
}

export function resolveMigrationDatabaseUrl(
    target: MigrationTarget,
    env: MigrationConnectionEnv,
): string {
    return validateRemoteDatabaseUrl(env.DATABASE_DIRECT_URL, {
        environment: target,
        mode: "direct",
        hosts: {
            preview: env.KOYORI_PREVIEW_DB_HOST,
            production: env.KOYORI_PRODUCTION_DB_HOST,
        },
    });
}

export function validateMigrationConfirmation(
    target: MigrationTarget,
    confirmation: string | undefined,
): void {
    if (target === "production" && confirmation !== "production") {
        throw new Error("Production migration requires explicit confirmation");
    }
}
