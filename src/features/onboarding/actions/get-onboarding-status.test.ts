import { getOnboardingStatusAction } from "@/features/onboarding/actions/get-onboarding-status.ts";
import type { getOnboardingStatus } from "@/features/onboarding/services/get-onboarding-status.ts";
import type { auth } from "@/lib/auth.ts";
import type { headers } from "next/headers";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Session = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;

const mocks = vi.hoisted(() => ({
    getSession: vi.fn<
        (options: Parameters<typeof auth.api.getSession>[0]) => Promise<{
            user: Pick<Session["user"], "id" | "onboardingStatus">;
        } | null>
    >(),
    headers: vi.fn<typeof headers>(),
    getOnboardingStatus: vi.fn<typeof getOnboardingStatus>(),
}));

vi.mock("@/lib/auth.ts", () => ({
    auth: {
        api: {
            getSession: mocks.getSession,
        },
    },
}));

vi.mock("next/headers", () => ({
    headers: mocks.headers,
}));

vi.mock("@/features/onboarding/services/get-onboarding-status.ts", () => ({
    getOnboardingStatus: mocks.getOnboardingStatus,
}));

describe("getOnboardingStatusAction", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getSession.mockResolvedValue(null);
        mocks.headers.mockResolvedValue(new Headers());
        mocks.getOnboardingStatus.mockResolvedValue(null);
    });

    it("未認証の場合は進捗取得処理を呼び出さない", async () => {
        const result = await getOnboardingStatusAction();

        expect(result).toEqual({
            success: false,
            error: {
                code: "UNAUTHENTICATED",
                message: "ログインしてください。",
            },
        });
        expect(mocks.getOnboardingStatus).not.toHaveBeenCalled();
    });

    it("認証済みユーザー本人のIDで進捗を取得する", async () => {
        mocks.getSession.mockResolvedValue({
            user: {
                id: "user-123",
                onboardingStatus: "completed",
            },
        });

        mocks.getOnboardingStatus.mockResolvedValue("step1");
        const result = await getOnboardingStatusAction();

        expect(result).toEqual({
            success: true,
            data: "step1",
        });
        expect(mocks.getOnboardingStatus).toHaveBeenCalledExactlyOnceWith("user-123");
    });

    it("セッションの本人が不存在なら再ログインを案内する", async () => {
        mocks.getSession.mockResolvedValue({
            user: { id: "user-123", onboardingStatus: "step1" },
        });

        await expect(getOnboardingStatusAction()).resolves.toEqual({
            success: false,
            error: { code: "UNAUTHENTICATED", message: "ログインしてください。" },
        });
        expect(mocks.getOnboardingStatus).toHaveBeenCalledExactlyOnceWith("user-123");
    });

    it.each(["認証", "進捗取得"] as const)(
        "%sで例外が発生した場合は内部情報を含まない取得失敗を返す",
        async (source) => {
            const internalError = new Error("内部DB例外の詳細");
            if (source === "認証") {
                mocks.getSession.mockRejectedValueOnce(internalError);
            } else {
                mocks.getSession.mockResolvedValue({
                    user: { id: "user-123", onboardingStatus: "step1" },
                });
                mocks.getOnboardingStatus.mockRejectedValueOnce(internalError);
            }

            await expect(getOnboardingStatusAction()).resolves.toEqual({
                success: false,
                error: {
                    code: "INTERNAL_ERROR",
                    message: "初回設定の進捗を取得できませんでした。",
                },
            });
        },
    );
});
