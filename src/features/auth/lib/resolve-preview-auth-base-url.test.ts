import { randomBytes } from "node:crypto";
import { betterAuth } from "better-auth";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolvePreviewAuthBaseUrl } from "./resolve-preview-auth-base-url";

const host = "sample-git-feature-branch-team.vercel.app";
const origin = `https://${host}`;
const staleOrigin = "https://sample-git-old-branch-team.vercel.app";
const previewEnv = { VERCEL: "1", VERCEL_ENV: "preview", VERCEL_BRANCH_URL: host };

afterEach(() => vi.unstubAllEnvs());

describe("resolvePreviewAuthBaseUrl", () => {
    it("Previewではブランチ固有のHTTPS URLを返す", () => {
        expect(resolvePreviewAuthBaseUrl(previewEnv)).toBe(origin);
    });

    it.each([
        {},
        { VERCEL: "1", VERCEL_ENV: "production", VERCEL_BRANCH_URL: host },
        { VERCEL_BRANCH_URL: host },
    ])("Preview以外では既存設定を維持する %j", (env) => {
        expect(resolvePreviewAuthBaseUrl(env)).toBeUndefined();
    });

    it("Vercelの実行環境フラグがないPreviewを拒否する", () => {
        expect(() =>
            resolvePreviewAuthBaseUrl({ VERCEL_ENV: "preview", VERCEL_BRANCH_URL: host }),
        ).toThrow("Invalid VERCEL environment");
    });

    it.each([
        undefined,
        "",
        `https://${host}`,
        `${host}/path`,
        `${host}:443`,
        `${host}?q=x`,
        `${host}#fragment`,
        `user@${host}`,
        `${host}.example.test`,
        "localhost",
        "*.vercel.app",
        `${host}\n`,
    ])("未設定・不正なホスト %j では処理を停止する", (value) => {
        expect(() =>
            resolvePreviewAuthBaseUrl({ ...previewEnv, VERCEL_BRANCH_URL: value }),
        ).toThrow("Invalid VERCEL_BRANCH_URL");
    });

    it("Better Authが旧設定を使わず、異なるオリジンを拒否する", async () => {
        vi.stubEnv("BETTER_AUTH_URL", staleOrigin);
        vi.stubEnv("BETTER_AUTH_TRUSTED_ORIGINS", undefined);

        const sendVerificationEmail = vi.fn();
        const sendResetPassword = vi.fn();
        const auth = betterAuth({
            baseURL: resolvePreviewAuthBaseUrl(previewEnv),
            secret: randomBytes(32).toString("hex"),
            // Better AuthはNODE_ENV=testではオリジン検証を省略するため明示的に有効化する。
            advanced: { disableOriginCheck: false, disableCSRFCheck: false },
            emailAndPassword: { enabled: true, requireEmailVerification: true, sendResetPassword },
            emailVerification: { sendOnSignUp: true, sendVerificationEmail },
        });

        const context = await auth.$context;
        expect(context.baseURL).toBe(`${origin}/api/auth`);
        expect(context.trustedOrigins).toContain(origin);
        expect(context.trustedOrigins).not.toContain(staleOrigin);

        const post = (path: string, requestOrigin: string, body: object) =>
            auth.handler(
                new Request(`${origin}/api/auth/${path}`, {
                    method: "POST",
                    headers: { Origin: requestOrigin, "Content-Type": "application/json" },
                    body: JSON.stringify(body),
                }),
            );

        const credentials = {
            name: "Test User",
            email: "sample@example.test",
            password: "sample".repeat(3),
        };

        for (const invalidOrigin of [staleOrigin, "https://unrelated.vercel.app"]) {
            const response = await post("sign-up/email", invalidOrigin, credentials);
            expect(response.status).toBe(403);
            expect(await response.json()).toMatchObject({ code: "INVALID_ORIGIN" });
        }
        expect(sendVerificationEmail).not.toHaveBeenCalled();

        expect((await post("sign-up/email", origin, credentials)).status).toBe(200);
        expect(sendVerificationEmail).toHaveBeenCalledOnce();
        expect(new URL(sendVerificationEmail.mock.calls[0][0].url).origin).toBe(origin);

        const resetResponse = await post("request-password-reset", origin, {
            email: credentials.email,
            redirectTo: `${origin}/reset-password`,
        });
        expect(resetResponse.status).toBe(200);
        expect(sendResetPassword).toHaveBeenCalledOnce();
        expect(new URL(sendResetPassword.mock.calls[0][0].url).origin).toBe(origin);
    });
});
