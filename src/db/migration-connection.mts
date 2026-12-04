import { validateRemoteDatabaseUrl } from "./connection-guard.mts";

type MigrationTarget = "preview" | "production";

type MigrationHosts = {
    preview: string | undefined;
    production: string | undefined;
};

export function resolveMigrationTarget(target: string | undefined): MigrationTarget {
    if (target !== "preview" && target !== "production") {
        throw new Error("Invalid migration target");
    }
    return target;
}

export function resolveMigrationDatabaseUrl(
    target: MigrationTarget,
    databaseUrl: string | undefined,
    hosts: MigrationHosts,
): string {
    return validateRemoteDatabaseUrl(databaseUrl, {
        environment: target,
        mode: "direct",
        hosts,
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
