import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("node:fs", async (importOriginal) => {
    const fs = await importOriginal<typeof import("node:fs")>();
    const mockedFs = { ...fs, readFileSync: vi.fn() };
    return { ...mockedFs, default: mockedFs };
});

const readCredentials = vi.mocked(readFileSync);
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

function stubConfigEnv(overrides: Partial<NodeJS.ProcessEnv> = {}) {
    // 設定モジュールが参照する値だけを差し替え、実際のTLS環境設定は維持する。
    const env = {
        ...process.env,
        KOYORI_MIGRATION_TARGET: undefined,
        KOYORI_CONFIRM_PRODUCTION_MIGRATION: undefined,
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
    readCredentials.mockReset().mockImplementation(() => {
        throw Object.assign(new Error("Credentials file not found"), { code: "ENOENT" });
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("クラウド用Drizzle Kit設定", () => {
    it.each([
        ["preview", undefined, previewUrl, ".env.migrate.preview.local"],
        ["production", "production", productionUrl, ".env.migrate.production.local"],
    ] as const)(
        "%s用の資格情報ファイルだけを読み込んで設定を返す",
        async (target, confirmation, url, path) => {
            stubConfigEnv({
                KOYORI_MIGRATION_TARGET: target,
                KOYORI_CONFIRM_PRODUCTION_MIGRATION: confirmation,
            });
            readCredentials.mockReturnValue(`DATABASE_DIRECT_URL=${url}\n${fileHosts}`);

            const { default: config } = await import("../../drizzle.cloud.config");

            expect(readCredentials).toHaveBeenCalledExactlyOnceWith(path, "utf8");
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
        "%sの場合は資格情報ファイルを読む前に拒否する",
        async (_label, target, confirmation, tls, message) => {
            stubConfigEnv({
                KOYORI_MIGRATION_TARGET: target,
                KOYORI_CONFIRM_PRODUCTION_MIGRATION: confirmation,
                NODE_TLS_REJECT_UNAUTHORIZED: tls,
            });
            // ファイル側に承認済みの値があっても、シェル側の判定は通過しない。
            readCredentials.mockReturnValue(
                `KOYORI_MIGRATION_TARGET=production\nKOYORI_CONFIRM_PRODUCTION_MIGRATION=production\nNODE_TLS_REJECT_UNAUTHORIZED=1\nDATABASE_DIRECT_URL=${productionUrl}\n${fileHosts}`,
            );

            await expect(import("../../drizzle.cloud.config")).rejects.toThrow(new Error(message));
            expect(readCredentials).not.toHaveBeenCalled();
        },
    );

    it("資格情報ファイルのURLと許可ホストをシェル側の値で上書きしない", async () => {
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
        readCredentials.mockReturnValue(`DATABASE_DIRECT_URL=${previewUrl}\n${fileHosts}`);

        const { default: config } = await import("../../drizzle.cloud.config");

        expect(readCredentials).toHaveBeenCalledExactlyOnceWith(
            ".env.migrate.preview.local",
            "utf8",
        );
        expect(config).toMatchObject({ dbCredentials: { url: previewUrl } });
    });

    it("資格情報ファイル内の対象・確認値・TLS設定をシェル側の判定に使わない", async () => {
        stubConfigEnv({
            KOYORI_MIGRATION_TARGET: "production",
            KOYORI_CONFIRM_PRODUCTION_MIGRATION: "production",
        });
        readCredentials.mockReturnValue(
            `KOYORI_MIGRATION_TARGET=preview\nKOYORI_CONFIRM_PRODUCTION_MIGRATION=preview\nNODE_TLS_REJECT_UNAUTHORIZED=0\nDATABASE_DIRECT_URL=${productionUrl}\n${fileHosts}`,
        );

        const { default: config } = await import("../../drizzle.cloud.config");

        expect(readCredentials).toHaveBeenCalledExactlyOnceWith(
            ".env.migrate.production.local",
            "utf8",
        );
        expect(config).toMatchObject({ dbCredentials: { url: productionUrl } });
    });

    it("指定環境の資格情報ファイルが存在しない場合は拒否する", async () => {
        stubConfigEnv({ KOYORI_MIGRATION_TARGET: "preview" });

        await expect(import("../../drizzle.cloud.config")).rejects.toMatchObject({
            code: "ENOENT",
        });
        expect(readCredentials).toHaveBeenCalledExactlyOnceWith(
            ".env.migrate.preview.local",
            "utf8",
        );
    });

    it("ファイルにURLがなければシェル側に正しいURLがあっても拒否する", async () => {
        stubConfigEnv({ KOYORI_MIGRATION_TARGET: "preview", DATABASE_DIRECT_URL: previewUrl });
        readCredentials.mockReturnValue(fileHosts);

        await expect(import("../../drizzle.cloud.config")).rejects.toThrow(
            new Error("Database URL is required"),
        );
        expect(readCredentials).toHaveBeenCalledExactlyOnceWith(
            ".env.migrate.preview.local",
            "utf8",
        );
    });

    it("別環境のURLがファイルに設定されている場合は資格情報を含まないエラーで拒否する", async () => {
        stubConfigEnv({ KOYORI_MIGRATION_TARGET: "preview" });
        readCredentials.mockReturnValue(`DATABASE_DIRECT_URL=${productionUrl}\n${fileHosts}`);

        await expect(import("../../drizzle.cloud.config")).rejects.toThrow(
            new Error("Invalid hostname"),
        );
        expect(readCredentials).toHaveBeenCalledExactlyOnceWith(
            ".env.migrate.preview.local",
            "utf8",
        );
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
    it("TLS証明書検証が無効なら資格情報ファイルを読む前に拒否する", async () => {
        stubConfigEnv({ NODE_TLS_REJECT_UNAUTHORIZED: "0" });
        readCredentials.mockReturnValue(`DATABASE_URL=${localUrl}`);

        await expect(load()).rejects.toThrow(
            new Error("TLS certificate verification must not be disabled"),
        );
        expect(readCredentials).not.toHaveBeenCalled();
    });

    it("ローカル開発DBのURLを入力として想定したDBを選択する", async () => {
        stubConfigEnv();
        readCredentials.mockReturnValue(`DATABASE_URL=${localUrl}`);

        const { default: config } = await load();

        expect(config).toMatchObject(expectedConfig);
        expect(readCredentials).toHaveBeenCalledExactlyOnceWith(".env.local", "utf8");
    });

    it.each([
        ["テストDBのURL", testUrl, "Invalid pathname"],
        ["クラウドDBのURL", previewUrl, "Invalid hostname"],
    ])("%sをローカル開発DBの入力として拒否する", async (_label, url, message) => {
        stubConfigEnv();
        readCredentials.mockReturnValue(`DATABASE_URL=${url}`);

        await expect(load()).rejects.toThrow(new Error(message));
        expect(readCredentials).toHaveBeenCalledExactlyOnceWith(".env.local", "utf8");
    });
});
