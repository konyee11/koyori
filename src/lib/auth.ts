import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { db } from "@/db/client";
import * as authSchema from "@/db/auth-schema";

export const auth = betterAuth({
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
    },

    emailVerification: {
        sendOnSignUp: true,
        sendOnSignIn: false,
        autoSignInAfterVerification: false,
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
