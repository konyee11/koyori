import { describe, expect, it } from "vitest";
import { resolveRuntimeDatabaseUrl } from "@/db/runtime-connection";

const localUrls = {
    development: "postgres://sample:password@localhost:5432/koyori",
    test: "postgres://sample:password@localhost:5432/koyori_test",
    e2e: "postgres://koyori_e2e:password@127.0.0.1:5432/koyori_e2e",
};
const neonUrls = {
    preview: {
        pooled: "postgresql://koyori_app:password@ep-sample-preview-pooler.c-5.ap-southeast-1.aws.neon.tech:5432/koyori?sslmode=verify-full",
        direct: "postgresql://neondb_owner:password@ep-sample-preview.c-5.ap-southeast-1.aws.neon.tech:5432/koyori?sslmode=verify-full",
    },
    production: {
        pooled: "postgresql://koyori_app:password@ep-sample-production-pooler.c-5.ap-southeast-1.aws.neon.tech:5432/koyori?sslmode=verify-full",
        direct: "postgresql://neondb_owner:password@ep-sample-production.c-5.ap-southeast-1.aws.neon.tech:5432/koyori?sslmode=verify-full",
    },
};
const directHosts = {
    preview: "ep-sample-preview.c-5.ap-southeast-1.aws.neon.tech",
    production: "ep-sample-production.c-5.ap-southeast-1.aws.neon.tech",
};

const previewEnv = {
    NODE_ENV: "production",
    DATABASE_URL: neonUrls.preview.pooled,
    VERCEL: "1",
    VERCEL_ENV: "preview",
    KOYORI_PREVIEW_DB_HOST: directHosts.preview,
    KOYORI_PRODUCTION_DB_HOST: directHosts.production,
};

describe("resolveRuntimeDatabaseUrl", () => {
    describe("E2Eモード", () => {
        const e2eEnv = {
            NODE_ENV: "production",
            KOYORI_E2E: "1",
            DATABASE_URL: localUrls.e2e,
        };

        it.each([localUrls.e2e, "postgresql://koyori_e2e:password@localhost/koyori_e2e"])(
            "ローカルの専用DBとロールを許可する",
            (databaseUrl) => {
                expect(resolveRuntimeDatabaseUrl({ ...e2eEnv, DATABASE_URL: databaseUrl })).toBe(
                    databaseUrl.replace("@localhost/", "@localhost:5432/"),
                );
            },
        );

        it.each([
            ["開発DB", localUrls.e2e.replace(/\/koyori_e2e$/, "/koyori"), "Invalid pathname"],
            [
                "結合テストDB",
                localUrls.e2e.replace(/\/koyori_e2e$/, "/koyori_test"),
                "Invalid pathname",
            ],
            [
                "別ロール",
                localUrls.e2e.replace("koyori_e2e:", "sample:"),
                "Invalid E2E database role",
            ],
            ["クラウドホスト", neonUrls.preview.pooled, "Invalid hostname"],
            [
                "リモート上書きパラメータ",
                localUrls.e2e + "?host=example.com",
                "Unexpected query parameter",
            ],
            ["URL未指定", undefined, "Database URL is required"],
        ])("%sを拒否する", (_label, databaseUrl, message) => {
            expect(() =>
                resolveRuntimeDatabaseUrl({ ...e2eEnv, DATABASE_URL: databaseUrl }),
            ).toThrow(message);
        });

        it.each(["", "0", "yes"])("不正なモード指定 %j を拒否する", (mode) => {
            expect(() => resolveRuntimeDatabaseUrl({ ...e2eEnv, KOYORI_E2E: mode })).toThrow(
                "Invalid KOYORI_E2E mode",
            );
        });

        it.each([{ VERCEL: "1" }, { VERCEL_ENV: "preview" }, { VERCEL_ENV: "production" }])(
            "Vercelの環境変数 %j と併用できない",
            (vercelEnv) => {
                expect(() => resolveRuntimeDatabaseUrl({ ...e2eEnv, ...vercelEnv })).toThrow(
                    "E2E mode is forbidden on Vercel",
                );
            },
        );

        it("明示的なE2Eモードなしでは専用DBを拒否する", () => {
            expect(() => resolveRuntimeDatabaseUrl({ ...e2eEnv, KOYORI_E2E: undefined })).toThrow(
                "Invalid pathname",
            );
        });

        it("E2EでもTLS検証の無効化を拒否する", () => {
            expect(() =>
                resolveRuntimeDatabaseUrl({ ...e2eEnv, NODE_TLS_REJECT_UNAUTHORIZED: "0" }),
            ).toThrow("TLS certificate verification must not be disabled");
        });
    });

    describe("正常系", () => {
        it.each([
            {
                label: "開発モード",
                nodeEnv: "development",
                db: "開発DB",
                databaseUrl: localUrls.development,
            },
            {
                label: "本番モード",
                nodeEnv: "production",
                db: "開発DB",
                databaseUrl: localUrls.development,
            },
            {
                label: "テストモード",
                nodeEnv: "test",
                db: "テストDB",
                databaseUrl: localUrls.test,
            },
        ])("$labelでは$dbのURLを返す", ({ nodeEnv, databaseUrl }) => {
            const env = {
                NODE_ENV: nodeEnv,
                DATABASE_URL: databaseUrl,
            };
            expect(resolveRuntimeDatabaseUrl(env)).toBe(databaseUrl);
            expect(resolveRuntimeDatabaseUrl({ ...env, NODE_TLS_REJECT_UNAUTHORIZED: "1" })).toBe(
                databaseUrl,
            );
        });

        it.each([
            {
                label: "Vercel Previewでは検証DBのURLを返す",
                vercelEnv: "preview",
                databaseUrl: neonUrls.preview.pooled,
            },
            {
                label: "Vercel Productionでは本番DBのURLを返す",
                vercelEnv: "production",
                databaseUrl: neonUrls.production.pooled,
            },
        ])("$label", ({ vercelEnv, databaseUrl }) => {
            const env = { ...previewEnv, VERCEL_ENV: vercelEnv, DATABASE_URL: databaseUrl };
            expect(resolveRuntimeDatabaseUrl(env)).toBe(databaseUrl);
            expect(resolveRuntimeDatabaseUrl({ ...env, NODE_TLS_REJECT_UNAUTHORIZED: "1" })).toBe(
                databaseUrl,
            );
        });
    });

    describe("TLS環境変数の検証", () => {
        it.each([
            [
                "ローカル開発モード",
                { NODE_ENV: "development", DATABASE_URL: localUrls.development },
            ],
            ["ローカル本番モード", { NODE_ENV: "production", DATABASE_URL: localUrls.development }],
            ["ローカルテストモード", { NODE_ENV: "test", DATABASE_URL: localUrls.test }],
            ["Vercel Preview", previewEnv],
            [
                "Vercel Production",
                {
                    ...previewEnv,
                    VERCEL_ENV: "production",
                    DATABASE_URL: neonUrls.production.pooled,
                },
            ],
        ] as const)("%sでTLS証明書検証を無効化する設定を拒否する", (_label, validEnv) => {
            const env = { ...validEnv, NODE_TLS_REJECT_UNAUTHORIZED: "0" };
            expect(() => resolveRuntimeDatabaseUrl(env)).toThrow(
                new Error("TLS certificate verification must not be disabled"),
            );
        });
    });

    describe("環境変数の検証", () => {
        it.each([
            ["未設定", undefined],
            ["空文字", ""],
            ["不正値", "staging"],
        ])("ローカルでNODE_ENVが%sの場合は拒否する", (_label, nodeEnv) => {
            const env = { NODE_ENV: nodeEnv, DATABASE_URL: localUrls.development };
            expect(() => resolveRuntimeDatabaseUrl(env)).toThrow(
                new Error("Invalid NODE_ENV environment"),
            );
        });

        it.each([
            ["VERCELのみ設定", { VERCEL_ENV: undefined }, "Invalid VERCEL_ENV environment"],
            ["VERCEL_ENVのみ設定", { VERCEL: undefined }, "Invalid VERCEL environment"],
            ["VERCELが空文字", { VERCEL: "" }, "Invalid VERCEL environment"],
            ["VERCELが不正値", { VERCEL: "0" }, "Invalid VERCEL environment"],
            ["VERCEL_ENVが空文字", { VERCEL_ENV: "" }, "Invalid VERCEL_ENV environment"],
            ["VERCEL_ENVが不正値", { VERCEL_ENV: "staging" }, "Invalid VERCEL_ENV environment"],
            [
                "VERCEL_ENVがdevelopment",
                { VERCEL_ENV: "development" },
                "Invalid VERCEL_ENV environment",
            ],
            ["NODE_ENVが未設定", { NODE_ENV: undefined }, "Invalid NODE_ENV environment"],
            ["NODE_ENVがdevelopment", { NODE_ENV: "development" }, "Invalid NODE_ENV environment"],
            ["NODE_ENVがtest", { NODE_ENV: "test" }, "Invalid NODE_ENV environment"],
        ] as const)("Vercelの設定で%sの場合は拒否する", (_label, overrides, message) => {
            const env = { ...previewEnv, ...overrides };
            expect(() => resolveRuntimeDatabaseUrl(env)).toThrow(new Error(message));
        });
    });

    describe("接続先の分離", () => {
        it.each([
            ["開発モードでテストDB", "development", localUrls.test, "Invalid pathname"],
            ["本番モードでテストDB", "production", localUrls.test, "Invalid pathname"],
            ["テストモードで開発DB", "test", localUrls.development, "Invalid pathname"],
            ["開発モードでNeon", "development", neonUrls.preview.pooled, "Invalid hostname"],
            ["DATABASE_URL未設定", "development", undefined, "Database URL is required"],
        ] as const)("ローカルで%sの場合は拒否する", (_label, nodeEnv, databaseUrl, message) => {
            const env = { NODE_ENV: nodeEnv, DATABASE_URL: databaseUrl };
            expect(() => resolveRuntimeDatabaseUrl(env)).toThrow(new Error(message));
        });

        it.each([
            ["PreviewでローカルDB", "preview", localUrls.development, "Invalid hostname"],
            ["PreviewでNeon本番DB", "preview", neonUrls.production.pooled, "Invalid hostname"],
            ["ProductionでNeon検証DB", "production", neonUrls.preview.pooled, "Invalid hostname"],
            ["Previewで直接接続", "preview", neonUrls.preview.direct, "Invalid hostname"],
            ["Productionで直接接続", "production", neonUrls.production.direct, "Invalid hostname"],
            ["DATABASE_URL未設定", "preview", undefined, "Database URL is required"],
        ] as const)("Vercelで%sの場合は拒否する", (_label, vercelEnv, databaseUrl, message) => {
            const env = { ...previewEnv, VERCEL_ENV: vercelEnv, DATABASE_URL: databaseUrl };
            expect(() => resolveRuntimeDatabaseUrl(env)).toThrow(new Error(message));
        });

        it.each([
            [
                "Preview側だけ未設定",
                undefined,
                directHosts.production,
                "Database hosts are required",
            ],
            [
                "Production側だけ未設定",
                directHosts.preview,
                undefined,
                "Database hosts are required",
            ],
            ["両方未設定", undefined, undefined, "Database hosts are required"],
            [
                "両方が同一",
                directHosts.preview,
                directHosts.preview,
                "Database hosts must be different",
            ],
        ] as const)(
            "許可ホストが%sの場合は拒否する",
            (_label, previewHost, productionHost, message) => {
                const env = {
                    ...previewEnv,
                    KOYORI_PREVIEW_DB_HOST: previewHost,
                    KOYORI_PRODUCTION_DB_HOST: productionHost,
                };
                expect(() => resolveRuntimeDatabaseUrl(env)).toThrow(new Error(message));
            },
        );
    });
});
