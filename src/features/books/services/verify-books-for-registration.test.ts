import { setImmediate } from "node:timers/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createBookRegistrationProof } from "@/features/books/book-registration-proof";
import { BookApiQuotaExceededError } from "@/features/books/errors";
import type { BookRegistrationItem } from "@/features/books/registration-schema";
import { getBook } from "@/features/books/services/get-book";
import { GoogleBooksError } from "@/features/books/services/google-books-client";
import { reserveBookApiQuota } from "@/features/books/services/reserve-book-api-quota";
import { verifyBooksForRegistration } from "@/features/books/services/verify-books-for-registration";
import type { BookDetail } from "@/features/books/types";

vi.mock("@/features/books/services/get-book", () => ({ getBook: vi.fn() }));
vi.mock("@/features/books/services/reserve-book-api-quota", () => ({
    reserveBookApiQuota: vi.fn(),
}));

const reserveQuota = vi.mocked(reserveBookApiQuota);
const loadBook = vi.mocked(getBook);
const userId = "registration-user";
const secretName = "BOOK_REGISTRATION_PROOF_SECRET";
const now = Date.parse("2026-12-20T12:00:00Z");

function bookDetail(googleVolumeId: string): BookDetail {
    return {
        googleVolumeId,
        title: `書籍 ${googleVolumeId}`,
        authors: [],
        publisher: null,
        publishedDate: null,
        thumbnailUrl: null,
        isbn10: null,
        isbn13: null,
        descriptionText: null,
    };
}

function provedBook(volumeId: string): BookRegistrationItem {
    return { volumeId, registrationProof: createBookRegistrationProof({ userId, volumeId }) };
}

function deferBookLoads(count: number) {
    const volumeIds = Array.from({ length: count }, (_, index) => `volume-${index + 1}`);
    const gates = volumeIds.map(() => Promise.withResolvers<void>());
    const pendingByVolume = new Map(volumeIds.map((id, index) => [id, gates[index].promise]));
    const active = new Set<string>();
    let peak = 0;

    loadBook.mockImplementation(async ({ googleVolumeId }) => {
        const pending = pendingByVolume.get(googleVolumeId);
        if (!pending) throw new Error(`Unexpected book load: ${googleVolumeId}`);

        active.add(googleVolumeId);
        peak = Math.max(peak, active.size);
        try {
            await pending;
            return bookDetail(googleVolumeId);
        } finally {
            active.delete(googleVolumeId);
        }
    });

    return {
        volumeIds,
        books: volumeIds.map((volumeId) => ({ volumeId })),
        gates,
        active,
        getPeak: () => peak,
    };
}

describe("verifyBooksForRegistration", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        vi.stubEnv(secretName, "ab".repeat(32));
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(now);
        reserveQuota.mockResolvedValue(true);
        loadBook.mockImplementation(async ({ googleVolumeId }) => bookDetail(googleVolumeId));
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllEnvs();
    });

    it("全冊分の枠予約が完了するまで外部再取得を開始しない", async () => {
        const quota = Promise.withResolvers<boolean>();
        reserveQuota.mockReturnValueOnce(quota.promise);
        const books = [provedBook("volume-1"), { volumeId: "volume-2" }];

        const verification = verifyBooksForRegistration(userId, books);

        expect(reserveQuota).toHaveBeenCalledExactlyOnceWith(userId, 2);
        await setImmediate();
        expect(loadBook).not.toHaveBeenCalled();

        quota.resolve(true);
        await expect(verification).resolves.toBeUndefined();
        expect(loadBook).toHaveBeenCalledExactlyOnceWith({ googleVolumeId: "volume-2" });
    });

    it("枠不足では署名を検証せず外部再取得も開始しない", async () => {
        const books = [provedBook("volume-1"), { volumeId: "volume-2" }];
        reserveQuota.mockResolvedValueOnce(false);
        vi.stubEnv(secretName, undefined);

        await expect(verifyBooksForRegistration(userId, books)).rejects.toBeInstanceOf(
            BookApiQuotaExceededError,
        );

        expect(reserveQuota).toHaveBeenCalledExactlyOnceWith(userId, 2);
        expect(loadBook).not.toHaveBeenCalled();
    });

    it("全冊のトークンが有効でも冊数分の枠を予約し、外部再取得を省略する", async () => {
        const books = [provedBook("volume-1"), provedBook("volume-2"), provedBook("volume-3")];

        await expect(verifyBooksForRegistration(userId, books)).resolves.toBeUndefined();

        expect(reserveQuota).toHaveBeenCalledExactlyOnceWith(userId, 3);
        expect(loadBook).not.toHaveBeenCalled();
    });

    it.each([
        ["未取得", {}],
        ["空文字", { registrationProof: "" }],
        ["無効", { registrationProof: "invalid-proof" }],
    ])("トークンが%sの書籍を再検証する", async (_label, proof) => {
        const volumeId = "volume-1";

        await expect(
            verifyBooksForRegistration(userId, [{ volumeId, ...proof }]),
        ).resolves.toBeUndefined();

        expect(loadBook).toHaveBeenCalledExactlyOnceWith({ googleVolumeId: volumeId });
    });

    it("有効期限ちょうどに達したトークンの書籍を再検証する", async () => {
        const book = provedBook("volume-1");
        vi.setSystemTime(now + 30 * 60 * 1000);

        await expect(verifyBooksForRegistration(userId, [book])).resolves.toBeUndefined();

        expect(loadBook).toHaveBeenCalledExactlyOnceWith({ googleVolumeId: book.volumeId });
    });

    it("有効なトークンと無効なトークンが混在するときは必要な書籍だけを再検証する", async () => {
        const books = [
            provedBook("volume-1"),
            { ...provedBook("other-volume"), volumeId: "volume-2" },
            provedBook("volume-3"),
            { volumeId: "volume-4" },
        ];

        await expect(verifyBooksForRegistration(userId, books)).resolves.toBeUndefined();

        expect(reserveQuota).toHaveBeenCalledExactlyOnceWith(userId, 4);
        expect(loadBook.mock.calls).toEqual([
            [{ googleVolumeId: "volume-2" }],
            [{ googleVolumeId: "volume-4" }],
        ]);
    });

    it.each([
        ["未設定", undefined, "BOOK_REGISTRATION_PROOF_SECRET required"],
        ["不正", "invalid-test-key", "BOOK_REGISTRATION_PROOF_SECRET is invalid"],
    ])("全冊トークン省略でも署名鍵が%sなら枠予約後に拒否する", async (_label, key, message) => {
        vi.stubEnv(secretName, key);
        const books = [{ volumeId: "volume-1" }, { volumeId: "volume-2" }];

        await expect(verifyBooksForRegistration(userId, books)).rejects.toThrow(message);

        expect(reserveQuota).toHaveBeenCalledExactlyOnceWith(userId, 2);
        expect(loadBook).not.toHaveBeenCalled();
    });

    it("署名鍵の設定異常を伝播し、外部再取得を開始しない", async () => {
        const books = [{ volumeId: "volume-1" }, provedBook("volume-2")];
        vi.stubEnv(secretName, "invalid-test-key");

        await expect(verifyBooksForRegistration(userId, books)).rejects.toThrow(
            "BOOK_REGISTRATION_PROOF_SECRET is invalid",
        );

        expect(reserveQuota).toHaveBeenCalledExactlyOnceWith(userId, 2);
        expect(loadBook).not.toHaveBeenCalled();
    });

    it("10冊を5件ずつの2グループで処理し、先行する5件が全て終わるまで次を開始しない", async () => {
        const { volumeIds, books, gates, active, getPeak } = deferBookLoads(10);
        const verification = verifyBooksForRegistration(userId, books);
        const onSettled = vi.fn();
        const observed = verification.then(onSettled, onSettled);

        await setImmediate();
        expect(active).toEqual(new Set(volumeIds.slice(0, 5)));
        expect(loadBook).toHaveBeenCalledTimes(5);

        for (const gate of gates.slice(0, 4)) gate.resolve();
        await setImmediate();
        expect(active).toEqual(new Set([volumeIds[4]]));
        expect(loadBook).toHaveBeenCalledTimes(5);
        expect(onSettled).not.toHaveBeenCalled();

        gates[4].resolve();
        await setImmediate();
        expect(active).toEqual(new Set(volumeIds.slice(5)));
        expect(loadBook).toHaveBeenCalledTimes(10);
        expect(onSettled).not.toHaveBeenCalled();

        for (const gate of gates.slice(5)) gate.resolve();
        await expect(verification).resolves.toBeUndefined();
        await observed;
        expect(active.size).toBe(0);
        expect(getPeak()).toBe(5);
    });

    it("最初のグループで失敗しても開始済みの全件を待ち、次のグループを開始せず上流エラーを伝播する", async () => {
        const { volumeIds, books, gates, active } = deferBookLoads(6);
        const error = new GoogleBooksError("TIMEOUT");
        const verification = verifyBooksForRegistration(userId, books);
        const onSettled = vi.fn();
        const observed = verification.then(onSettled, onSettled);

        await setImmediate();
        expect(active).toEqual(new Set(volumeIds.slice(0, 5)));

        gates[0].reject(error);
        for (const gate of gates.slice(1, 4)) gate.resolve();
        await setImmediate();
        expect(active).toEqual(new Set([volumeIds[4]]));
        expect(onSettled).not.toHaveBeenCalled();
        expect(loadBook).toHaveBeenCalledTimes(5);

        gates[4].resolve();
        await expect(verification).rejects.toBe(error);
        await observed;
        expect(active.size).toBe(0);
        expect(loadBook).toHaveBeenCalledTimes(5);
    });
});
