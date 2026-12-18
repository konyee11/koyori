import { beforeEach, describe, expect, it, vi } from "vitest";
import { skipOnboardingStep1Action } from "./skip-step1";
import { InvalidOnboardingStatusError } from "@/features/onboarding/errors";

const mocks = vi.hoisted(() => ({
    getSession: vi.fn(async (): Promise<{ user: { id: string } } | null> => null),
    skipOnboardingStep1: vi.fn<(userId: string) => Promise<void>>(),
}));

vi.mock("next/headers", () => ({
    headers: vi.fn(async () => new Headers()),
}));

vi.mock("@/lib/auth", () => ({
    auth: {
        api: {
            getSession: mocks.getSession,
        },
    },
}));

vi.mock("@/features/onboarding/services/skip-step1", () => ({
    skipOnboardingStep1: mocks.skipOnboardingStep1,
}));

describe("skipOnboardingStep1Action", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getSession.mockResolvedValue(null);
        mocks.skipOnboardingStep1.mockResolvedValue(undefined);
    });

    it("未認証の場合は更新処理を呼び出さない", async () => {
        const result = await skipOnboardingStep1Action();

        expect(result).toEqual({
            success: false,
            error: {
                code: "UNAUTHENTICATED",
                message: "ログインが必要です。",
            },
        });
        expect(mocks.skipOnboardingStep1).not.toHaveBeenCalled();
    });

    it("認証済みユーザー本人のIDで更新する", async () => {
        mocks.getSession.mockResolvedValue({
            user: { id: "user-123" },
        });

        const result = await skipOnboardingStep1Action();

        expect(result).toEqual({ success: true, data: null });
        expect(mocks.skipOnboardingStep1).toHaveBeenCalledExactlyOnceWith("user-123");
    });

    it("更新失敗時は共通エラーを返す", async () => {
        mocks.getSession.mockResolvedValue({
            user: { id: "user-123" },
        });
        mocks.skipOnboardingStep1.mockRejectedValue(new Error("Database error"));

        const result = await skipOnboardingStep1Action();

        expect(result).toEqual({
            success: false,
            error: {
                code: "INTERNAL_ERROR",
                message: "処理を完了できませんでした。ページを再読み込みしてお試しください。",
            },
        });
    });

    it("状態不整合の場合はCONFLICTを返す", async () => {
        mocks.getSession.mockResolvedValue({
            user: { id: "user-123" },
        });

        mocks.skipOnboardingStep1.mockRejectedValueOnce(new InvalidOnboardingStatusError());

        const result = await skipOnboardingStep1Action();

        expect(result).toEqual({
            success: false,
            error: {
                code: "CONFLICT",
                message: "初回設定の状態が変更されています。ページを再読み込みしてください。",
            },
        });
    });

    it("セッション取得時に例外が発生した場合INTERNAL_ERRORを返す", async () => {
        mocks.getSession.mockResolvedValue({
            user: { id: "user-123" },
        });

        mocks.getSession.mockRejectedValueOnce(new Error("Session error"));

        const result = await skipOnboardingStep1Action();

        expect(mocks.skipOnboardingStep1).not.toHaveBeenCalled();

        expect(result).toEqual({
            success: false,
            error: {
                code: "INTERNAL_ERROR",
                message: "処理を完了できませんでした。ページを再読み込みしてお試しください。",
            },
        });
    });
});
