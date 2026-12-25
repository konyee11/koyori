import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { registerBooksAsFinishedAction } from "@/features/books/actions/register-books-as-finished";
import { BookAlreadyRegisteredError, BookApiQuotaExceededError } from "@/features/books/errors";
import {
    GoogleBooksError,
    type GoogleBooksErrorCode,
} from "@/features/books/services/google-books-client";
import { registerBooksAsFinished } from "@/features/books/services/register-books-as-finished";
import type { RegisteredFinishedBook } from "@/features/books/types";
import { registerOnboardingStep1BooksAction } from "@/features/onboarding/actions/register-step1-books";
import { registerOnboardingStep1Books } from "@/features/onboarding/services/register-step1-books";
import { InvalidOnboardingStatusError } from "@/features/onboarding/errors";
import type { AppErrorCode } from "@/lib/action-result";

const { getHeaders, getSession } = vi.hoisted(() => ({
    getHeaders: vi.fn<() => Promise<Headers>>(),
    getSession: vi.fn<() => Promise<{ user: { id: string; onboardingStatus: string } } | null>>(),
}));

vi.mock("next/headers", () => ({ headers: getHeaders }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("@/features/books/services/register-books-as-finished", () => ({
    registerBooksAsFinished: vi.fn(),
}));

vi.mock("@/features/onboarding/services/register-step1-books", () => ({
    registerOnboardingStep1Books: vi.fn(),
}));
const userId = "session-user";
const requestHeaders = new Headers({ Cookie: "test-session=fixture" });
const input = {
    books: [{ volumeId: "volume-1", registrationProof: "proof-fixture" }, { volumeId: "volume-2" }],
};
const googleBooksErrorResults = {
    INVALID_INPUT: "INTERNAL_ERROR",
    CONFIGURATION_ERROR: "INTERNAL_ERROR",
    NOT_FOUND: "NOT_FOUND",
    RATE_LIMITED: "UPSTREAM_UNAVAILABLE",
    UPSTREAM_ERROR: "UPSTREAM_UNAVAILABLE",
    TIMEOUT: "UPSTREAM_UNAVAILABLE",
    NETWORK_ERROR: "UPSTREAM_UNAVAILABLE",
    INVALID_RESPONSE: "UPSTREAM_UNAVAILABLE",
} as const satisfies Record<GoogleBooksErrorCode, AppErrorCode>;

function failure(code: AppErrorCode) {
    return { success: false, error: { code, message: expect.stringMatching(/\S/) } };
}

describe.each([
    {
        name: "通常登録",
        action: registerBooksAsFinishedAction,
        requiredStatus: "completed",
        register: vi.mocked(registerBooksAsFinished),
        otherRegister: vi.mocked(registerOnboardingStep1Books),
    },
    {
        name: "STEP 1登録",
        action: registerOnboardingStep1BooksAction,
        requiredStatus: "step1",
        register: vi.mocked(registerOnboardingStep1Books),
        otherRegister: vi.mocked(registerBooksAsFinished),
    },
])("$name Action", ({ action, requiredStatus, register, otherRegister }) => {
    beforeEach(() => {
        vi.resetAllMocks();
        getHeaders.mockResolvedValue(requestHeaders);
        getSession.mockResolvedValue({ user: { id: userId, onboardingStatus: requiredStatus } });
    });

    afterEach(() => {
        // 共通処理でも、片方の入口からもう片方のServiceへ接続しない。
        expect(otherRegister).not.toHaveBeenCalled();
    });

    it("セッションがなければ登録を拒否する", async () => {
        getSession.mockResolvedValueOnce(null);

        expect(await action(input)).toEqual(failure("UNAUTHENTICATED"));
        expect(getSession).toHaveBeenCalledExactlyOnceWith({ headers: requestHeaders });
        expect(register).not.toHaveBeenCalled();
    });

    it.each(["step1", "step2", "completed"].filter((status) => status !== requiredStatus))(
        "オンボーディングが%sなら登録を拒否する",
        async (status) => {
            getSession.mockResolvedValueOnce({ user: { id: userId, onboardingStatus: status } });

            expect(await action(input)).toEqual(failure("ONBOARDING_REQUIRED"));
            expect(register).not.toHaveBeenCalled();
        },
    );

    it.each([
        ["不正なVolume ID", { books: [{ volumeId: "bad/id" }] }],
        ["クライアント指定の本人ID", { ...input, userId: "other-user" }],
        ["クライアント指定の進捗", { ...input, onboardingStatus: "completed" }],
        ["クライアント指定の登録モード", { ...input, requiredStatus: "step1" }],
    ])("%sが含まれる入力をServiceへ渡さず拒否する", async (_label, invalidInput) => {
        expect(await action(invalidInput)).toEqual(failure("VALIDATION_ERROR"));
        expect(register).not.toHaveBeenCalled();
    });

    it("セッション本人IDと検証済み書籍を渡し、Serviceの登録結果を成功DTOで返す", async () => {
        const data: RegisteredFinishedBook[] = input.books.map(({ volumeId }, index) => ({
            volumeId,
            readingRecordId: `record-${index + 1}`,
            readingStatus: "finished",
        }));
        register.mockResolvedValueOnce(data);

        expect(await action(input)).toEqual({ success: true, data });
        expect(getSession).toHaveBeenCalledExactlyOnceWith({ headers: requestHeaders });
        expect(register).toHaveBeenCalledExactlyOnceWith(userId, input.books);
    });

    it.each([
        [new InvalidOnboardingStatusError(), "ONBOARDING_REQUIRED"],
        [new BookAlreadyRegisteredError(), "CONFLICT"],
        [new BookApiQuotaExceededError(), "RATE_LIMITED"],
    ] as const)("Serviceの業務例外を%sから%sへ変換し、再試行しない", async (error, code) => {
        register.mockRejectedValueOnce(error);

        expect(await action(input)).toEqual(failure(code));
        expect(register).toHaveBeenCalledExactlyOnceWith(userId, input.books);
    });

    it.each(Object.entries(googleBooksErrorResults) as [GoogleBooksErrorCode, AppErrorCode][])(
        "Google Booksの%sを%sへ変換し、内部詳細を返さず再試行しない",
        async (upstreamCode, actionCode) => {
            const error = new GoogleBooksError(upstreamCode);
            error.message = "private-upstream-response-fixture";
            register.mockRejectedValueOnce(error);

            const result = await action(input);

            expect(result).toEqual(failure(actionCode));
            expect(JSON.stringify(result)).not.toContain(error.message);
            expect(register).toHaveBeenCalledExactlyOnceWith(userId, input.books);
        },
    );

    it("結果不明の内部障害で登録状況の確認を促し、詳細を返さず再試行しない", async () => {
        const internalDetail = "commit-disconnected-fixture";
        const secret = "private-credential-fixture";
        register.mockRejectedValueOnce(new Error(internalDetail, { cause: new Error(secret) }));

        const result = await action(input);

        expect(result).toEqual({
            success: false,
            error: { code: "INTERNAL_ERROR", message: expect.stringContaining("登録状況を確認") },
        });
        expect(JSON.stringify(result)).not.toContain(internalDetail);
        expect(JSON.stringify(result)).not.toContain(secret);
        expect(register).toHaveBeenCalledExactlyOnceWith(userId, input.books);
    });
});
