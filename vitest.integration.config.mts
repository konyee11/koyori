import {loadEnvFile} from "node:process";
import {fileURLToPath} from "node:url";
import {defineConfig} from "vitest/config";

// 開発環境の接続情報を読み込む
loadEnvFile(".env.local");

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error("DATABASE_URL is required");
}

const url = new URL(databaseUrl);

// ローカルの開発DB以外への接続を拒否する
if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    (url.port !== "" && url.port !== "5432") ||
    url.pathname !== "/koyori"
) {
    throw new Error(
        "結合テストはローカルのkoyori DB設定からのみ実行できます"
    );
}

// 結合テスト用DBへ切り替える
url.pathname = "/koyori_test";

export default defineConfig({
    resolve: {
        alias: {
            "@": fileURLToPath(new URL("./src", import.meta.url)),
        },
    },
    test: {
        environment: "node",
        include: ["tests/integration/**/*.test.ts"],
        testTimeout: 15_000,
        env: {
            DATABASE_URL: url.toString(),
        },
    },
});
