import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("node:fs", async (importOriginal) => {
    const fs = await importOriginal<typeof import("node:fs")>();
    const mockedFs = { ...fs, readFileSync: vi.fn() };
    return { ...mockedFs, default: mockedFs };
});

const readConfigFile = vi.mocked(readFileSync);
const previewCredentialsPath = ".env.migrate.preview.local";
const productionCredentialsPath = ".env.migrate.production.local";
const hostsPath = ".env.migrate.hosts.local";
const previewHost = "ep-sample-preview.c-5.ap-southeast-1.aws.neon.tech";
const productionHost = "ep-sample-production.c-5.ap-southeast-1.aws.neon.tech";
const previewUrl = `postgresql://neondb_owner:sample-preview-password@${previewHost}:5432/koyori?sslmode=verify-full`;
const productionUrl = `postgresql://neondb_owner:sample-production-password@${productionHost}:5432/koyori?sslmode=verify-full`;
const fileHosts = [
    `KOYORI_PREVIEW_DB_HOST=${previewHost}`,
    `KOYORI_PRODUCTION_DB_HOST=${productionHost}`,
].join("\n");
const localUrl = "postgresql://sample:sample-password@localhost:5432/koyori";
const testUrl = "postgresql://sample:sample-password@localhost:5432/koyori_test";
const e2eUrl = "postgresql://koyori_e2e:sample-password@127.0.0.1:5432/koyori_e2e";

function mockConfigFiles(files: Record<string, string>) {
    readConfigFile.mockImplementation((path) => {
        if (typeof path !== "string" || !Object.hasOwn(files, path)) {
            throw Object.assign(new Error("Configuration file not found"), { code: "ENOENT" });
        }
        return files[path];
    });
}

function stubConfigEnv(overrides: Partial<NodeJS.ProcessEnv> = {}) {
    // 設定モジュールが参照する値だけを差し替え、実際のTLS環境設定は維持する。
    const env = {
        ...process.env,
        KOYORI_MIGRATION_TARGET: undefined,
        KOYORI_CONFIRM_PRODUCTION_MIGRATION: undefined,
        KOYORI_E2E: undefined,
        VERCEL: undefined,
        VERCEL_ENV: undefined,
        NODE_TLS_REJECT_UNAUTHORIZED: "1",
        DATABASE_URL: undefined,
        DATABASE_DIRECT_URL: undefined,
        KOYORI_PREVIEW_DB_HOST: undefined,
        KOYORI_PRODUCTION_DB_HOST: undefined,
        ...overrides,
    };
    vi.stubGlobal("process", Object.create(process, { env: { value: env } }));
}

beforeEach(() => {
    vi.resetModules();
    readConfigFile.mockReset();
    mockConfigFiles({});
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("E2E用Drizzle Kit設定", () => {
    it("専用ファイルのURLだけを使う", async () => {
        stubConfigEnv({ KOYORI_E2E: "1", DATABASE_URL: localUrl });
        mockConfigFiles({ ".env.e2e.local": `KOYORI_E2E_DATABASE_URL=${e2eUrl}` });

        const { default: config } = await import("../../drizzle.e2e.config");

        expect(config).toMatchObject({ dbCredentials: { url: e2eUrl } });
        expect(readConfigFile).toHaveBeenCalledExactlyOnceWith(".env.e2e.local", "utf8");
    });

    it.each([
        { overrides: {}, message: "Set KOYORI_E2E=1 for E2E migrations" },
        {
            overrides: { KOYORI_E2E: "1", VERCEL_ENV: "preview" },
            message: "E2E is forbidden on Vercel",
        },
    ])("$messageの場合に設定ファイルを読む前に拒否する", async ({ overrides, message }) => {
        stubConfigEnv(overrides);

        await expect(import("../../drizzle.e2e.config")).rejects.toMatchObject({ message });
        expect(readConfigFile).not.toHaveBeenCalled();
    });

    it("専用設定ファイルが別のローカルDBを指す場合は拒否する", async () => {
        stubConfigEnv({ KOYORI_E2E: "1" });
        mockConfigFiles({ ".env.e2e.local": `KOYORI_E2E_DATABASE_URL=${testUrl}` });

        await expect(import("../../drizzle.e2e.config")).rejects.toMatchObject({
            message: "Invalid pathname",
        });
    });
});

describe("クラウド用Drizzle Kit設定", () => {
    it.each([
        ["preview", undefined, previewUrl, previewCredentialsPath],
        ["production", "production", productionUrl, productionCredentialsPath],
    ] as const)(
        "%s用の資格情報ファイルと共通の許可ホストファイルを読み込んで設定を返す",
        async (target, confirmation, url, path) => {
            stubConfigEnv({
                KOYORI_MIGRATION_TARGET: target,
                KOYORI_CONFIRM_PRODUCTION_MIGRATION: confirmation,
            });
            mockConfigFiles({
                [path]: `DATABASE_DIRECT_URL=${url}`,
                [hostsPath]: fileHosts,
            });

            const { default: config } = await import("../../drizzle.cloud.config");

            expect(readConfigFile).toHaveBeenCalledTimes(2);
            expect(readConfigFile).toHaveBeenCalledWith(path, "utf8");
            expect(readConfigFile).toHaveBeenCalledWith(hostsPath, "utf8");
            expect(config).toMatchObject({
                dialect: "postgresql",
                schema: ["./src/db/schema.ts", "./src/db/auth-schema.ts"],
                out: "./drizzle",
                dbCredentials: { url },
            });
        },
    );

    it.each([
        ["対象未指定", undefined, "production", "1", "Invalid migration target"],
        ["対象が不正", "staging", "production", "1", "Invalid migration target"],
        [
            "Productionの確認値未設定",
            "production",
            undefined,
            "1",
            "Production migration requires explicit confirmation",
        ],
        [
            "Productionの確認値が不正",
            "production",
            "preview",
            "1",
            "Production migration requires explicit confirmation",
        ],
        [
            "TLS証明書検証の無効化",
            "production",
            "production",
            "0",
            "TLS certificate verification must not be disabled",
        ],
    ] as const)(
        "%sの場合は資格情報と許可ホストのどちらのファイルも読む前に拒否する",
        async (_label, target, confirmation, tls, message) => {
            stubConfigEnv({
                KOYORI_MIGRATION_TARGET: target,
                KOYORI_CONFIRM_PRODUCTION_MIGRATION: confirmation,
                NODE_TLS_REJECT_UNAUTHORIZED: tls,
            });
            // ファイル側に承認済みの値があっても、シェル側の判定は通過しない。
            mockConfigFiles({
                [productionCredentialsPath]: `KOYORI_MIGRATION_TARGET=production\nKOYORI_CONFIRM_PRODUCTION_MIGRATION=production\nNODE_TLS_REJECT_UNAUTHORIZED=1\nDATABASE_DIRECT_URL=${productionUrl}`,
                [hostsPath]: fileHosts,
            });

            await expect(import("../../drizzle.cloud.config")).rejects.toMatchObject({ message });
            expect(readConfigFile).not.toHaveBeenCalled();
        },
    );

    it("資格情報ファイルのURLと専用ファイルの許可ホストをシェル側の値で上書きしない", async () => {
        const shellPreviewHost = previewHost.replace("sample-preview", "sample-shell-preview");
        const shellProductionHost = productionHost.replace(
            "sample-production",
            "sample-shell-production",
        );
        stubConfigEnv({
            KOYORI_MIGRATION_TARGET: "preview",
            DATABASE_DIRECT_URL: previewUrl.replace(previewHost, shellPreviewHost),
            KOYORI_PREVIEW_DB_HOST: shellPreviewHost,
            KOYORI_PRODUCTION_DB_HOST: shellProductionHost,
        });
        mockConfigFiles({
            [previewCredentialsPath]: `DATABASE_DIRECT_URL=${previewUrl}`,
            [hostsPath]: fileHosts,
        });

        const { default: config } = await import("../../drizzle.cloud.config");

        expect(config).toMatchObject({ dbCredentials: { url: previewUrl } });
    });

    it("資格情報ファイル内の対象・確認値・TLS設定をシェル側の判定に使わない", async () => {
        stubConfigEnv({
            KOYORI_MIGRATION_TARGET: "production",
            KOYORI_CONFIRM_PRODUCTION_MIGRATION: "production",
        });
        mockConfigFiles({
            [productionCredentialsPath]: `KOYORI_MIGRATION_TARGET=preview\nKOYORI_CONFIRM_PRODUCTION_MIGRATION=preview\nNODE_TLS_REJECT_UNAUTHORIZED=0\nDATABASE_DIRECT_URL=${productionUrl}`,
            [hostsPath]: fileHosts,
        });

        const { default: config } = await import("../../drizzle.cloud.config");

        expect(config).toMatchObject({ dbCredentials: { url: productionUrl } });
    });

    it("指定環境の資格情報ファイルが存在しない場合は拒否する", async () => {
        stubConfigEnv({ KOYORI_MIGRATION_TARGET: "preview" });

        await expect(import("../../drizzle.cloud.config")).rejects.toMatchObject({
            code: "ENOENT",
        });
        expect(readConfigFile).toHaveBeenCalledExactlyOnceWith(previewCredentialsPath, "utf8");
    });

    it("許可ホスト専用ファイルが存在しなければシェル側に許可ホストがあっても拒否する", async () => {
        stubConfigEnv({
            KOYORI_MIGRATION_TARGET: "preview",
            KOYORI_PREVIEW_DB_HOST: previewHost,
            KOYORI_PRODUCTION_DB_HOST: productionHost,
        });
        mockConfigFiles({ [previewCredentialsPath]: `DATABASE_DIRECT_URL=${previewUrl}` });

        await expect(import("../../drizzle.cloud.config")).rejects.toMatchObject({
            code: "ENOENT",
        });
        expect(readConfigFile).toHaveBeenCalledWith(hostsPath, "utf8");
    });

    it("ファイルにURLがなければシェル側に正しいURLがあっても拒否する", async () => {
        stubConfigEnv({ KOYORI_MIGRATION_TARGET: "preview", DATABASE_DIRECT_URL: previewUrl });
        mockConfigFiles({
            [previewCredentialsPath]: "",
            [hostsPath]: fileHosts,
        });

        await expect(import("../../drizzle.cloud.config")).rejects.toMatchObject({
            message: "Database URL is required",
        });
    });

    it.each([
        ["URLのみ", `DATABASE_DIRECT_URL=${productionUrl}`],
        [
            "URLと許可ホストの両方",
            `DATABASE_DIRECT_URL=${productionUrl}\nKOYORI_PREVIEW_DB_HOST=${productionHost}\nKOYORI_PRODUCTION_DB_HOST=${previewHost}`,
        ],
    ])(
        "Preview用ファイルの%sがProductionを指す場合は資格情報を含まないエラーで拒否する",
        async (_label, credentials) => {
            stubConfigEnv({ KOYORI_MIGRATION_TARGET: "preview" });
            mockConfigFiles({
                [previewCredentialsPath]: credentials,
                [hostsPath]: fileHosts,
            });

            await expect(import("../../drizzle.cloud.config")).rejects.toMatchObject({
                message: "Invalid hostname",
            });
        },
    );

    it.each([
        [
            "Previewのホストが未設定",
            `KOYORI_PRODUCTION_DB_HOST=${productionHost}`,
            "Database hosts are required",
        ],
        [
            "Productionのホストが未設定",
            `KOYORI_PREVIEW_DB_HOST=${previewHost}`,
            "Database hosts are required",
        ],
        [
            "不正なホスト",
            fileHosts.replace(productionHost, "invalid.example"),
            "Invalid direct database hosts",
        ],
        [
            "両環境のホストが同一",
            fileHosts.replace(productionHost, previewHost),
            "Database hosts must be different",
        ],
    ])("許可ホスト専用ファイルで%sの場合は拒否する", async (_label, hosts, message) => {
        stubConfigEnv({ KOYORI_MIGRATION_TARGET: "preview" });
        mockConfigFiles({
            [previewCredentialsPath]: `DATABASE_DIRECT_URL=${previewUrl}`,
            [hostsPath]: hosts,
        });

        await expect(import("../../drizzle.cloud.config")).rejects.toMatchObject({ message });
    });
});

describe.each([
    {
        label: "開発用Drizzle Kit",
        load: () => import("../../drizzle.config"),
        expectedConfig: { dbCredentials: { url: localUrl } },
    },
    {
        label: "テスト用Drizzle Kit",
        load: () => import("../../drizzle.test.config"),
        expectedConfig: { dbCredentials: { url: testUrl } },
    },
    {
        label: "Vitest結合テスト",
        load: () => import("../../vitest.integration.config.mts"),
        expectedConfig: { test: { env: { DATABASE_URL: testUrl } } },
    },
])("$labelのDB接続設定", ({ load, expectedConfig }) => {
    it("シェル側のDATABASE_URLでローカル設定を上書きしない", async () => {
        stubConfigEnv({ DATABASE_URL: previewUrl });
        mockConfigFiles({ ".env.local": `DATABASE_URL=${localUrl}` });

        const { default: config } = await load();

        expect(config).toMatchObject(expectedConfig);
    });

    it("TLS証明書検証が無効なら資格情報ファイルを読む前に拒否する", async () => {
        stubConfigEnv({ NODE_TLS_REJECT_UNAUTHORIZED: "0" });
        mockConfigFiles({ ".env.local": `DATABASE_URL=${localUrl}` });

        await expect(load()).rejects.toThrow(
            new Error("TLS certificate verification must not be disabled"),
        );
        expect(readConfigFile).not.toHaveBeenCalled();
    });

    it("ローカル開発DBのURLを入力として想定したDBを選択する", async () => {
        stubConfigEnv();
        mockConfigFiles({ ".env.local": `DATABASE_URL=${localUrl}` });

        const { default: config } = await load();

        expect(config).toMatchObject(expectedConfig);
        expect(readConfigFile).toHaveBeenCalledExactlyOnceWith(".env.local", "utf8");
    });

    it.each([
        ["テストDBのURL", testUrl, "Invalid pathname"],
        ["クラウドDBのURL", previewUrl, "Invalid hostname"],
    ])("%sをローカル開発DBの入力として拒否する", async (_label, url, message) => {
        stubConfigEnv();
        mockConfigFiles({ ".env.local": `DATABASE_URL=${url}` });

        await expect(load()).rejects.toThrow(new Error(message));
        expect(readConfigFile).toHaveBeenCalledExactlyOnceWith(".env.local", "utf8");
    });
});
