import { setImmediate } from "node:timers/promises";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BookAlreadyRegisteredError } from "@/features/books/errors";
import { getOwnReadingRecords } from "@/features/books/services/get-own-reading-records";
import { GoogleBooksError } from "@/features/books/services/google-books-client";
import { registerBooksAsFinishedInTransaction } from "@/features/books/services/register-books-as-finished-in-transaction";
import { registerBooksAsFinished } from "@/features/books/services/register-books-as-finished";
import { verifyBooksForRegistration } from "@/features/books/services/verify-books-for-registration";
import type { RegisteredFinishedBook } from "@/features/books/types";
import { InvalidOnboardingStatusError } from "@/features/onboarding/errors";

const { select, readUser, transaction, tx, lockUser } = vi.hoisted(() => {
    const readUser = vi.fn();
    const lockUser = vi.fn();
    return {
        readUser,
        lockUser,
        select: vi.fn(() => ({ from: () => ({ where: readUser }) })),
        transaction: vi.fn(),
        tx: { select: vi.fn(() => ({ from: () => ({ where: () => ({ for: lockUser }) }) })) },
    };
});

vi.mock("@/db/client", () => ({ db: { select, transaction } }));
vi.mock("@/features/books/services/get-own-reading-records", () => ({
    getOwnReadingRecords: vi.fn(),
}));
vi.mock("@/features/books/services/verify-books-for-registration", () => ({
    verifyBooksForRegistration: vi.fn(),
}));
vi.mock("@/features/books/services/register-books-as-finished-in-transaction", () => ({
    registerBooksAsFinishedInTransaction: vi.fn(),
}));

const readOwnRecords = vi.mocked(getOwnReadingRecords);
const verifyBooks = vi.mocked(verifyBooksForRegistration);
const writeBooks = vi.mocked(registerBooksAsFinishedInTransaction);
const userId = "registration-user";
const items = [{ volumeId: "volume-1", registrationProof: "proof-fixture" }];
const completed = [{ onboardingStatus: "completed" }];
const registered: RegisteredFinishedBook[] = [
    { volumeId: "volume-1", readingRecordId: "record-1", readingStatus: "finished" },
];

describe("registerBooksAsFinished", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        readUser.mockResolvedValue(completed);
        lockUser.mockResolvedValue(completed);
        readOwnRecords.mockResolvedValue(new Map());
        verifyBooks.mockResolvedValue(undefined);
        writeBooks.mockResolvedValue(registered);
        transaction.mockImplementation((work: (client: typeof tx) => unknown) => work(tx));
    });

    it.each([
        ["存在しない", []],
        ["完了前", [{ onboardingStatus: "step2" }]],
    ])("本人が%s場合は既登録確認・書誌検証・業務Txを開始しない", async (_label, users) => {
        readUser.mockResolvedValueOnce(users);

        await expect(registerBooksAsFinished(userId, items)).rejects.toBeInstanceOf(
            InvalidOnboardingStatusError,
        );
        expect(readOwnRecords).not.toHaveBeenCalled();
        expect(verifyBooks).not.toHaveBeenCalled();
        expect(transaction).not.toHaveBeenCalled();
    });

    it("本人に対象書籍の記録があれば枠予約・書誌検証へ進まない", async () => {
        readOwnRecords.mockResolvedValueOnce(
            new Map([["volume-1", { readingStatus: "want_to_read", readingRecordId: "old-id" }]]),
        );

        await expect(registerBooksAsFinished(userId, items)).rejects.toBeInstanceOf(
            BookAlreadyRegisteredError,
        );
        expect(readOwnRecords).toHaveBeenCalledExactlyOnceWith(userId, ["volume-1"]);
        expect(verifyBooks).not.toHaveBeenCalled();
        expect(transaction).not.toHaveBeenCalled();
    });

    it("書誌検証の失敗を伝播し、業務Txを開始しない", async () => {
        const error = new GoogleBooksError("TIMEOUT");
        verifyBooks.mockRejectedValueOnce(error);

        await expect(registerBooksAsFinished(userId, items)).rejects.toBe(error);
        expect(readOwnRecords).toHaveBeenCalledBefore(verifyBooks);
        expect(verifyBooks).toHaveBeenCalledExactlyOnceWith(userId, items);
        expect(transaction).not.toHaveBeenCalled();
        expect(writeBooks).not.toHaveBeenCalled();
    });

    it("書誌検証・本人ロック・コミットの完了をそれぞれ待って登録結果を返す", async () => {
        const verification = Promise.withResolvers<void>();
        const locked = Promise.withResolvers<typeof completed>();
        const commit = Promise.withResolvers<void>();
        verifyBooks.mockReturnValueOnce(verification.promise);
        lockUser.mockReturnValueOnce(locked.promise);
        transaction.mockImplementationOnce(async (work: (client: typeof tx) => unknown) => {
            const result = await work(tx);
            await commit.promise;
            return result;
        });

        const registration = registerBooksAsFinished(userId, items);
        const settled = vi.fn();
        void registration.then(settled, settled);

        await setImmediate();
        expect(verifyBooks).toHaveBeenCalledExactlyOnceWith(userId, items);
        expect(transaction).not.toHaveBeenCalled();

        verification.resolve();
        await setImmediate();
        expect(lockUser).toHaveBeenCalledExactlyOnceWith("update");
        expect(writeBooks).not.toHaveBeenCalled();

        locked.resolve(completed);
        await setImmediate();
        expect(writeBooks).toHaveBeenCalledExactlyOnceWith(tx, userId, ["volume-1"]);
        expect(settled).not.toHaveBeenCalled();

        commit.resolve();
        await expect(registration).resolves.toEqual(registered);
    });

    it("登録SQLが成功してもコミット確認の例外を伝播し、再試行しない", async () => {
        const error = new Error("commit-disconnected-fixture");
        transaction.mockImplementationOnce(async (work: (client: typeof tx) => unknown) => {
            await work(tx);
            throw error;
        });

        await expect(registerBooksAsFinished(userId, items)).rejects.toBe(error);
        expect(writeBooks).toHaveBeenCalledTimes(1);
        expect(transaction).toHaveBeenCalledTimes(1);
    });
});
