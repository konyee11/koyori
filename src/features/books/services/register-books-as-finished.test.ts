import { setImmediate } from "node:timers/promises";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BookAlreadyRegisteredError } from "@/features/books/errors";
import { getOwnReadingRecords } from "@/features/books/services/get-own-reading-records";
import { GoogleBooksError } from "@/features/books/services/google-books-client";
import { registerBooksAsFinishedInTransaction } from "@/features/books/services/register-books-as-finished-in-transaction";
import { registerBooksAsFinished } from "@/features/books/services/register-books-as-finished";
import { verifyBooksForRegistration } from "@/features/books/services/verify-books-for-registration";
import type { RegisteredFinishedBook } from "@/features/books/types";
import { registerOnboardingStep1Books } from "@/features/onboarding/services/register-step1-books";
import { InvalidOnboardingStatusError } from "@/features/onboarding/errors";

const { select, readUser, transaction, tx, lockUser, updateUser, setProgress } = vi.hoisted(() => {
    const readUser = vi.fn();
    const lockUser = vi.fn();
    const updateUser = vi.fn();
    const setProgress = vi.fn(() => ({ where: updateUser }));
    return {
        readUser,
        lockUser,
        select: vi.fn(() => ({ from: () => ({ where: readUser }) })),
        transaction: vi.fn(),
        updateUser,
        setProgress,
        tx: {
            select: vi.fn(() => ({ from: () => ({ where: () => ({ for: lockUser }) }) })),
            update: vi.fn(() => ({ set: setProgress })),
        },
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
        expect(tx.update).not.toHaveBeenCalled();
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

describe("registerOnboardingStep1Books", () => {
    const step1 = [{ onboardingStatus: "step1" }];

    beforeEach(() => {
        vi.resetAllMocks();
        readUser.mockResolvedValue(step1);
        lockUser.mockResolvedValue(step1);
        readOwnRecords.mockResolvedValue(new Map());
        verifyBooks.mockResolvedValue(undefined);
        writeBooks.mockResolvedValue(registered);
        updateUser.mockResolvedValue(undefined);
        transaction.mockImplementation((work: (client: typeof tx) => unknown) => work(tx));
    });

    it.each(["step2", "completed"])("現在の進捗が%sなら事前に拒否する", async (status) => {
        readUser.mockResolvedValueOnce([{ onboardingStatus: status }]);
        await expect(registerOnboardingStep1Books(userId, items)).rejects.toBeInstanceOf(
            InvalidOnboardingStatusError,
        );
        expect(verifyBooks).not.toHaveBeenCalled();
        expect(transaction).not.toHaveBeenCalled();
    });

    it("ロック後に進捗が変更済みなら登録も進捗更新も行わない", async () => {
        lockUser.mockResolvedValueOnce(completed);
        await expect(registerOnboardingStep1Books(userId, items)).rejects.toBeInstanceOf(
            InvalidOnboardingStatusError,
        );
        expect(lockUser).toHaveBeenCalledExactlyOnceWith("update");
        expect(writeBooks).not.toHaveBeenCalled();
        expect(tx.update).not.toHaveBeenCalled();
    });

    it("同じTxで登録完了を待ち、step2へ更新してコミットを待つ", async () => {
        const write = Promise.withResolvers<RegisteredFinishedBook[]>();
        const update = Promise.withResolvers<void>();
        const commit = Promise.withResolvers<void>();
        writeBooks.mockReturnValueOnce(write.promise);
        updateUser.mockReturnValueOnce(update.promise);
        transaction.mockImplementationOnce(async (work: (client: typeof tx) => unknown) => {
            const result = await work(tx);
            await commit.promise;
            return result;
        });
        const registration = registerOnboardingStep1Books(userId, items);
        const settled = vi.fn();
        void registration.then(settled, settled);

        await setImmediate();
        expect(lockUser).toHaveBeenCalledBefore(writeBooks);
        expect(writeBooks).toHaveBeenCalledExactlyOnceWith(tx, userId, ["volume-1"]);
        expect(tx.update).not.toHaveBeenCalled();

        write.resolve(registered);
        await setImmediate();
        expect(setProgress).toHaveBeenCalledExactlyOnceWith({ onboarding_status: "step2" });
        expect(updateUser).toHaveBeenCalledTimes(1);
        expect(settled).not.toHaveBeenCalled();

        update.resolve();
        await setImmediate();
        expect(settled).not.toHaveBeenCalled();
        commit.resolve();
        await expect(registration).resolves.toEqual(registered);
    });

    it("書籍登録失敗なら進捗を更新しない", async () => {
        const error = new BookAlreadyRegisteredError();
        writeBooks.mockRejectedValueOnce(error);
        await expect(registerOnboardingStep1Books(userId, items)).rejects.toBe(error);
        expect(tx.update).not.toHaveBeenCalled();
    });

    it("進捗更新失敗をTxへ伝播し、成功を返さず再試行しない", async () => {
        const error = new Error("progress update failed");
        updateUser.mockRejectedValueOnce(error);
        await expect(registerOnboardingStep1Books(userId, items)).rejects.toBe(error);
        expect(writeBooks).toHaveBeenCalledTimes(1);
        expect(transaction).toHaveBeenCalledTimes(1);
    });
});
