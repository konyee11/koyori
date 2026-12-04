import { describe, expect, it } from "vitest";
import {
    resolveMigrationDatabaseUrl,
    resolveMigrationTarget,
    validateMigrationConfirmation,
} from "@/db/migration-connection.mts";

const previewHost = "ep-sample-preview.c-5.ap-southeast-1.aws.neon.tech";
const productionHost = "ep-sample-production.c-5.ap-southeast-1.aws.neon.tech";
const previewUrl = `postgresql://neondb_owner:sample-password@${previewHost}:5432/koyori?sslmode=verify-full`;
const productionUrl = `postgresql://neondb_owner:sample-password@${productionHost}:5432/koyori?sslmode=verify-full`;
const previewEnv = {
    DATABASE_DIRECT_URL: previewUrl,
    KOYORI_PREVIEW_DB_HOST: previewHost,
    KOYORI_PRODUCTION_DB_HOST: productionHost,
};

describe("resolveMigrationTarget", () => {
    it.each(["preview", "production"] as const)("%sを対象環境として返す", (target) => {
        expect(resolveMigrationTarget(target)).toBe(target);
    });

    it.each([
        ["未設定", undefined],
        ["空文字", ""],
        ["未対応の環境名", "staging"],
        ["大文字", "PREVIEW"],
        ["先頭に空白", " preview"],
        ["末尾に空白", "production "],
        ["親ディレクトリへの移動を含む値", "../production"],
    ])("%sの場合は既定値に切り替えず拒否する", (_label, target) => {
        expect(() => resolveMigrationTarget(target)).toThrow(new Error("Invalid migration target"));
    });
});

describe("validateMigrationConfirmation", () => {
    it.each([
        ["未設定", undefined],
        ["空文字", ""],
        ["任意の文字列", "sample-confirmation"],
    ])("Previewでは確認値が%sでも許可する", (_label, confirmation) => {
        expect(() => validateMigrationConfirmation("preview", confirmation)).not.toThrow();
    });

    it("Productionでは完全一致する確認値を許可する", () => {
        expect(() => validateMigrationConfirmation("production", "production")).not.toThrow();
    });

    it.each([
        ["未設定", undefined],
        ["空文字", ""],
        ["Previewの環境名", "preview"],
        ["大文字", "PRODUCTION"],
        ["先頭に空白", " production"],
        ["末尾に空白", "production "],
        ["秘密情報を想定した値", "sample-sensitive-confirmation"],
    ])(
        "Productionでは確認値が%sの場合に入力を含まない固定メッセージで拒否する",
        (_label, confirmation) => {
            expect(() => validateMigrationConfirmation("production", confirmation)).toThrow(
                new Error("Production migration requires explicit confirmation"),
            );
        },
    );
});

describe("resolveMigrationDatabaseUrl", () => {
    it.each([
        ["preview", previewUrl],
        ["production", productionUrl],
    ] as const)("%sの管理用Direct接続URLを返す", (target, databaseUrl) => {
        expect(
            resolveMigrationDatabaseUrl(target, {
                ...previewEnv,
                DATABASE_DIRECT_URL: databaseUrl,
            }),
        ).toBe(databaseUrl);
    });

    it("Direct接続URLの省略されたポートを補完する", () => {
        const url = new URL(previewUrl);
        url.port = "";

        expect(
            resolveMigrationDatabaseUrl("preview", {
                ...previewEnv,
                DATABASE_DIRECT_URL: url.href,
            }),
        ).toBe(previewUrl);
    });

    it.each([
        ["PreviewからProduction", "preview", productionUrl, "Invalid hostname"],
        ["ProductionからPreview", "production", previewUrl, "Invalid hostname"],
        [
            "Pooled接続",
            "preview",
            previewUrl
                .replace("neondb_owner", "koyori_app")
                .replace(previewHost, previewHost.replace(".", "-pooler.")),
            "Invalid hostname",
        ],
        [
            "ランタイム用ロール",
            "preview",
            previewUrl.replace("neondb_owner", "koyori_app"),
            "Invalid username",
        ],
        ["URL未設定", "preview", undefined, "Database URL is required"],
        [
            "不正なTLSモード",
            "preview",
            previewUrl.replace("verify-full", "require"),
            "Invalid sslmode",
        ],
    ] as const)("%sを拒否する", (_label, target, databaseUrl, message) => {
        expect(() =>
            resolveMigrationDatabaseUrl(target, {
                ...previewEnv,
                DATABASE_DIRECT_URL: databaseUrl,
            }),
        ).toThrow(new Error(message));
    });

    it.each([
        ["Preview側が未設定", undefined, productionHost, "Database hosts are required"],
        ["Production側が未設定", previewHost, undefined, "Database hosts are required"],
        ["両方が未設定", undefined, undefined, "Database hosts are required"],
        ["両方が同一", previewHost, previewHost, "Database hosts must be different"],
    ] as const)("許可ホストは%sの場合に拒否する", (_label, preview, production, message) => {
        expect(() =>
            resolveMigrationDatabaseUrl("preview", {
                ...previewEnv,
                KOYORI_PREVIEW_DB_HOST: preview,
                KOYORI_PRODUCTION_DB_HOST: production,
            }),
        ).toThrow(new Error(message));
    });
});
