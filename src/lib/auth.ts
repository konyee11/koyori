import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { db } from "@/db/client";
import * as authSchema from "@/db/auth-schema";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { usernameSchema } from "@/features/auth/schemas/username";
import { sendVerificationEmail } from "@/features/auth/lib/send-verification-email";
import { sendResetPasswordEmail } from "@/features/auth/lib/send-reset-password-email";
import { resolvePreviewAuthBaseUrl } from "@/features/auth/lib/resolve-preview-auth-base-url";

export const auth = betterAuth({
    baseURL: resolvePreviewAuthBaseUrl({
        VERCEL: process.env.VERCEL,
        VERCEL_ENV: process.env.VERCEL_ENV,
        VERCEL_BRANCH_URL: process.env.VERCEL_BRANCH_URL,
    }),

    hooks: {
        before: createAuthMiddleware(async (ctx) => {
            if (ctx.path !== "/sign-up/email") {
                return;
            }

            const result = usernameSchema.safeParse(ctx.body?.name);

            if (!result.success) {
                throw new APIError("BAD_REQUEST", {
                    message: result.error.issues[0]?.message ?? "ユーザー名が不正です",
                });
            }

            return {
                context: {
                    ...ctx,
                    body: {
                        ...ctx.body,
                        name: result.data,
                    },
                },
            };
        }),
    },

    database: drizzleAdapter(db, {
        provider: "pg",
        schema: authSchema,
        transaction: true,
    }),

    emailAndPassword: {
        enabled: true,
        autoSignIn: false,
        requireEmailVerification: true,
        minPasswordLength: 12,
        maxPasswordLength: 128,
        revokeSessionsOnPasswordReset: true,

        sendResetPassword: async ({ user, url }) => {
            await sendResetPasswordEmail({
                to: user.email,
                url,
            });
        },
    },

    emailVerification: {
        sendOnSignUp: true,
        sendOnSignIn: false,
        autoSignInAfterVerification: false,

        sendVerificationEmail: async ({ user, url }) => {
            await sendVerificationEmail({
                to: user.email,
                url,
            });
        },
    },

    user: {
        additionalFields: {
            bio: {
                type: "string",
                required: false,
                input: false,
            },
            onboardingStatus: {
                type: "string",
                required: true,
                defaultValue: "step1",
                input: false,
                fieldName: "onboarding_status",
            },
        },
    },

    rateLimit: {
        enabled: true,
        storage: "database",
        window: 60,
        max: 100,
        customRules: {
            "/sign-in/email": { window: 60, max: 5 },
            "/sign-up/email": { window: 60, max: 3 },
            "/send-verification-email": { window: 300, max: 3 },
            "/request-password-reset": { window: 300, max: 3 },
            "/reset-password": { window: 60, max: 5 },
        },
    },
});
