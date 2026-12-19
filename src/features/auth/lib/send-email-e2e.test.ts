import { Resend } from "resend";
import { afterEach, expect, it, vi } from "vitest";

import { sendResetPasswordEmail } from "./send-reset-password-email";
import { sendVerificationEmail } from "./send-verification-email";

const { send } = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock("resend", () => ({
    Resend: vi.fn(
        class {
            emails = { send };
        },
    ),
}));

afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
});

it.each([
    ["メール認証", sendVerificationEmail],
    ["パスワード再設定", sendResetPasswordEmail],
] as const)(
    "E2EモードではResendの設定があっても%sメールを送信しない",
    async (_label, sendEmail) => {
        vi.stubEnv("KOYORI_E2E", "1");
        vi.stubEnv("RESEND_API_KEY", "test-only-placeholder");
        vi.stubEnv("RESEND_FROM_EMAIL", "sender@example.invalid");

        await expect(
            sendEmail({ to: "recipient@example.invalid", url: "https://example.invalid/auth" }),
        ).rejects.toThrow("Email sending is disabled in E2E mode");

        expect(Resend).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
    },
);
