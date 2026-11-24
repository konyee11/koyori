import { loadEnvFile } from "node:process";
import { defineConfig } from "drizzle-kit";

loadEnvFile(".env.local");

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error("DATABASE_URL is required");
}

const url = new URL(databaseUrl);

if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    (url.port !== "" && url.port !== "5432") ||
    url.pathname !== "/koyori"
) {
    throw new Error("ローカル開発DBの接続設定が必要です");
}

// 接続先をテスト専用DBに変更
url.pathname = "/koyori_test";

export default defineConfig({
    dialect: "postgresql",
    schema: ["./src/db/schema.ts", "./src/db/auth-schema.ts"],
    out: "./drizzle",
    dbCredentials: {
        url: url.toString(),
    },
});
