import { beforeEach, describe, expect, it, vi } from "vitest";
import { completeOnboardingStep2Action } from "./complete-step2";
import { skipOnboardingStep2Action } from "./skip-step2";
import {
    InvalidOnboardingStatusError,
    InvalidProfileBookSelectionError,
    ReadingRecordNotFinishedError,
    ReadingRecordNotFoundError,
} from "@/features/onboarding/errors";

const mocks = vi.hoisted(() => ({
    getSession: vi.fn<() => Promise<{ user: { id: string } } | null>>(),
    complete: vi.fn<(userId: string, ids: string[]) => Promise<void>>(),
    skip: vi.fn<(userId: string) => Promise<void>>(),
}));

vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: mocks.getSession } } }));
vi.mock("@/features/onboarding/services/complete-step2", () => ({
    completeOnboardingStep2: mocks.complete,
}));
vi.mock("@/features/onboarding/services/skip-step2", () => ({
    skipOnboardingStep2: mocks.skip,
}));

const idA = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const idB = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
const elevenIds = Array.from(
    { length: 11 },
    (_, index) => `aaaaaaaa-aaaa-4aaa-aaaa-${index.toString(16).padStart(12, "0")}`,
);

beforeEach(() => {
    vi.resetAllMocks();
    mocks.getSession.mockResolvedValue({ user: { id: "current-user" } });
    mocks.complete.mockResolvedValue(undefined);
    mocks.skip.mockResolvedValue(undefined);
});

describe("completeOnboardingStep2Action", () => {
    it("未認証の要求ではServiceを呼び出さない", async () => {
        mocks.getSession.mockResolvedValue(null);

        await expect(completeOnboardingStep2Action([idA])).resolves.toMatchObject({
            success: false,
            error: { code: "UNAUTHENTICATED" },
        });
        expect(mocks.complete).not.toHaveBeenCalled();
    });

    it.each([
        { label: "配列以外", input: { readingRecordIds: [idA] } },
        { label: "0冊", input: [] },
        { label: "11冊", input: elevenIds },
        { label: "不正なUUID", input: ["invalid"] },
        { label: "重複", input: [idA, idA] },
        { label: "大文字・小文字だけが異なる重複", input: [idA, idA.toUpperCase()] },
    ])("$label はServiceを呼び出さず拒否する", async ({ input }) => {
        await expect(completeOnboardingStep2Action(input)).resolves.toMatchObject({
            success: false,
            error: { code: "VALIDATION_ERROR" },
        });
        expect(mocks.complete).not.toHaveBeenCalled();
    });

    it("認証済み本人のIDと正規化された選択順の配列を渡す", async () => {
        await expect(completeOnboardingStep2Action([idB.toUpperCase(), idA])).resolves.toEqual({
            success: true,
            data: null,
        });
        expect(mocks.complete).toHaveBeenCalledExactlyOnceWith("current-user", [idB, idA]);
    });

    it.each([[idA], elevenIds.slice(0, 10)].map((ids) => ({ count: ids.length, ids })))(
        "$count冊を受け付ける",
        async ({ ids }) => {
            await expect(completeOnboardingStep2Action(ids)).resolves.toEqual({
                success: true,
                data: null,
            });
            expect(mocks.complete).toHaveBeenCalledExactlyOnceWith("current-user", ids);
        },
    );

    it.each([
        { error: new InvalidOnboardingStatusError(), code: "CONFLICT" },
        { error: new InvalidProfileBookSelectionError("不正な選択"), code: "VALIDATION_ERROR" },
        { error: new ReadingRecordNotFoundError(), code: "NOT_FOUND" },
        { error: new ReadingRecordNotFinishedError(), code: "CONFLICT" },
        { error: new Error("internal details"), code: "INTERNAL_ERROR" },
    ])("$error.name を $code に変換する", async ({ error, code }) => {
        mocks.complete.mockRejectedValueOnce(error);

        const result = await completeOnboardingStep2Action([idA]);
        expect(result).toMatchObject({ success: false, error: { code } });
        expect(JSON.stringify(result)).not.toContain(error.message);
    });

    it("セッション取得の例外を安全な内部エラーに変換する", async () => {
        mocks.getSession.mockRejectedValueOnce(new Error("internal details"));
        const result = await completeOnboardingStep2Action([idA]);
        expect(result).toMatchObject({ success: false, error: { code: "INTERNAL_ERROR" } });
        expect(JSON.stringify(result)).not.toContain("internal details");
        expect(mocks.complete).not.toHaveBeenCalled();
    });
});

describe("skipOnboardingStep2Action", () => {
    it("未認証の場合はServiceを呼び出さない", async () => {
        mocks.getSession.mockResolvedValue(null);
        await expect(skipOnboardingStep2Action()).resolves.toMatchObject({
            success: false,
            error: { code: "UNAUTHENTICATED" },
        });
        expect(mocks.skip).not.toHaveBeenCalled();
    });

    it("本人IDでスキップし、成功結果を返す", async () => {
        await expect(skipOnboardingStep2Action()).resolves.toEqual({ success: true, data: null });
        expect(mocks.skip).toHaveBeenCalledExactlyOnceWith("current-user");
    });

    it.each([
        { error: new InvalidOnboardingStatusError(), code: "CONFLICT" },
        { error: new Error("internal details"), code: "INTERNAL_ERROR" },
    ])("$error.name を $code に変換する", async ({ error, code }) => {
        mocks.skip.mockRejectedValueOnce(error);
        const result = await skipOnboardingStep2Action();
        expect(result).toMatchObject({ success: false, error: { code } });
        expect(JSON.stringify(result)).not.toContain(error.message);
    });

    it("セッション取得に失敗した場合、Serviceを呼び出さず内部エラーを返す", async () => {
        mocks.getSession.mockRejectedValueOnce(new Error("internal details"));
        await expect(skipOnboardingStep2Action()).resolves.toMatchObject({
            success: false,
            error: { code: "INTERNAL_ERROR" },
        });
        expect(mocks.skip).not.toHaveBeenCalled();
    });
});
