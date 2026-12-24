import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { readE2eDatabaseUrl } from "./e2e-database.mts";

const baseUrl = new URL("http://127.0.0.1:3100");
const databaseUrl = readE2eDatabaseUrl();
const childEnv: Record<string, string | undefined> = {};

// Next.jsはプロセス環境をdotenvより優先する。通常の設定ファイルから値を補完させない。
for (const file of [".env", ".env.production", ".env.local", ".env.production.local"]) {
    try {
        for (const key of Object.keys(parseEnv(readFileSync(file, "utf8")))) {
            if (key === "VERCEL" || key === "VERCEL_ENV") {
                throw new Error("E2E is forbidden with Vercel configuration");
            }
            childEnv[key] = "";
        }
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
}

for (const key of ["PATH", "HOME", "TMPDIR", "USERPROFILE", "SystemRoot", "ComSpec", "TEMP"]) {
    if (process.env[key] !== undefined) childEnv[key] = process.env[key];
}
const serverEnv: NodeJS.ProcessEnv = {
    ...childEnv,
    NODE_ENV: "production",
    KOYORI_E2E: "1",
    DATABASE_URL: databaseUrl,
    BETTER_AUTH_URL: baseUrl.origin,
    BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
    BOOK_REGISTRATION_PROOF_SECRET: randomBytes(32).toString("hex"),
    GOOGLE_BOOKS_API_KEY: "",
    RESEND_API_KEY: "",
    RESEND_FROM_EMAIL: "",
    NEXT_TELEMETRY_DISABLED: "1",
};

function runPnpm(args: string[], env = serverEnv): Promise<number> {
    return new Promise((resolve, reject) => {
        const child = spawn("pnpm", args, {
            env,
            stdio: "inherit",
            shell: process.platform === "win32",
        });
        child.once("error", reject);
        child.once("exit", (code) => resolve(code ?? 1));
    });
}

// ビルド時のnext/fontも外部へ接続させず、E2E用のフォント定義を使う。
const buildStatus = await runPnpm(["build"], {
    ...serverEnv,
    NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fileURLToPath(
        new URL("../tests/e2e/google-fonts.cjs", import.meta.url),
    ),
});
process.exitCode =
    buildStatus === 0
        ? await runPnpm([
              "exec",
              "node",
              "--import",
              "./tests/e2e/google-books.mjs",
              "./node_modules/next/dist/bin/next",
              "start",
              "--hostname",
              baseUrl.hostname,
              "--port",
              baseUrl.port,
          ])
        : buildStatus;
