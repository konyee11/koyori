import { setImmediate } from "node:timers/promises";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { reserveBookApiQuota } from "@/features/books/services/reserve-book-api-quota.ts";
import { getBook } from "@/features/books/services/get-book.ts";
import { getBooksForDisplay } from "./get-books-for-display";
import type { BookDetail } from "@/features/books/types.ts";

vi.mock("@/features/books/services/reserve-book-api-quota.ts", () => ({
    reserveBookApiQuota: vi.fn(),
}));
vi.mock("@/features/books/services/get-book.ts", () => ({ getBook: vi.fn() }));

const mockReserveBookApiQuota = vi.mocked(reserveBookApiQuota);
const mockGetBook = vi.mocked(getBook);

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

describe("getBooksForDisplay", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        mockReserveBookApiQuota.mockResolvedValue(true);
        mockGetBook.mockImplementation(async ({ googleVolumeId }) => bookDetail(googleVolumeId));
    });

    it("取得対象が0件の場合、利用枠の予約も外部書誌取得も行わない", async () => {
        const result = await getBooksForDisplay({
            userId: "test-user",
            googleVolumeIds: [],
        });

        expect(result).toEqual({
            status: "completed",
            booksByVolumeId: new Map(),
        });
        expect(mockReserveBookApiQuota).not.toHaveBeenCalled();
        expect(mockGetBook).not.toHaveBeenCalled();
    });

    it("利用枠が不足した場合、外部書誌取得は行わない", async () => {
        mockReserveBookApiQuota.mockResolvedValue(false);
        const result = await getBooksForDisplay({
            userId: "test-user",
            googleVolumeIds: ["A", "B", "C"],
        });

        expect(result).toEqual({
            status: "rate_limited",
        });
        expect(mockReserveBookApiQuota).toHaveBeenCalledExactlyOnceWith("test-user", 3);
        expect(mockGetBook).not.toHaveBeenCalled();
    });

    it("外部書誌取得が一部失敗する場合、completedが返される", async () => {
        mockGetBook.mockImplementation(async ({ googleVolumeId }) => {
            if (googleVolumeId === "B") {
                throw new Error("INVALID_RESPONSE");
            }
            return bookDetail(googleVolumeId);
        });

        const result = await getBooksForDisplay({
            userId: "test-user",
            googleVolumeIds: ["A", "B", "C"],
        });

        expect(result).toEqual({
            status: "completed",
            booksByVolumeId: new Map<string, BookDetail | null>([
                ["A", bookDetail("A")],
                ["B", null],
                ["C", bookDetail("C")],
            ]),
        });
        expect(mockReserveBookApiQuota).toHaveBeenCalledExactlyOnceWith("test-user", 3);
        expect(mockGetBook.mock.calls).toEqual([
            [{ googleVolumeId: "A" }],
            [{ googleVolumeId: "B" }],
            [{ googleVolumeId: "C" }],
        ]);
    });

    it.each([1, 12])("%i冊の表示対象をすべて取得する", async (count) => {
        const volumeIds = Array.from({ length: count }, (_, index) => `volume-${index + 1}`);

        await expect(
            getBooksForDisplay({ userId: "test-user", googleVolumeIds: volumeIds }),
        ).resolves.toEqual({
            status: "completed",
            booksByVolumeId: new Map(volumeIds.map((id) => [id, bookDetail(id)])),
        });
        expect(mockReserveBookApiQuota).toHaveBeenCalledExactlyOnceWith("test-user", count);
        expect(mockGetBook.mock.calls).toEqual(volumeIds.map((id) => [{ googleVolumeId: id }]));
    });

    it("重複したVolume IDは一度だけ予約・取得する", async () => {
        const result = await getBooksForDisplay({
            userId: "test-user",
            googleVolumeIds: ["A", "B", "A", "C", "B"],
        });

        expect(result).toEqual({
            status: "completed",
            booksByVolumeId: new Map([
                ["A", bookDetail("A")],
                ["B", bookDetail("B")],
                ["C", bookDetail("C")],
            ]),
        });
        expect(mockReserveBookApiQuota).toHaveBeenCalledExactlyOnceWith("test-user", 3);
        expect(mockGetBook.mock.calls).toEqual([
            [{ googleVolumeId: "A" }],
            [{ googleVolumeId: "B" }],
            [{ googleVolumeId: "C" }],
        ]);
    });

    it("利用枠の予約に例外が発生した場合はquota_errorとして外部通信を開始しない", async () => {
        mockReserveBookApiQuota.mockRejectedValueOnce(new Error("DB unavailable"));

        await expect(
            getBooksForDisplay({ userId: "test-user", googleVolumeIds: ["A", "B"] }),
        ).resolves.toEqual({ status: "quota_error" });
        expect(mockReserveBookApiQuota).toHaveBeenCalledExactlyOnceWith("test-user", 2);
        expect(mockGetBook).not.toHaveBeenCalled();
    });

    it("全書誌取得に失敗しても対象IDとnullを保持し、予約を繰り返さない", async () => {
        const volumeIds = ["A", "B", "C", "D", "E"];
        mockGetBook.mockRejectedValue(new Error("UPSTREAM_ERROR"));

        await expect(
            getBooksForDisplay({ userId: "test-user", googleVolumeIds: volumeIds }),
        ).resolves.toEqual({
            status: "completed",
            booksByVolumeId: new Map(volumeIds.map((id) => [id, null])),
        });
        expect(mockReserveBookApiQuota).toHaveBeenCalledExactlyOnceWith("test-user", 5);
        expect(mockGetBook.mock.calls).toEqual(volumeIds.map((id) => [{ googleVolumeId: id }]));
    });

    it("利用枠の予約が完了するまでは外部通信を開始しない", async () => {
        // 予約を意図的に保留し、非同期処理の開始順を検証する。
        const quota = Promise.withResolvers<boolean>();
        mockReserveBookApiQuota.mockReturnValueOnce(quota.promise);
        const loading = getBooksForDisplay({
            userId: "test-user",
            googleVolumeIds: ["A", "B"],
        });

        try {
            await setImmediate();
            expect(mockReserveBookApiQuota).toHaveBeenCalledExactlyOnceWith("test-user", 2);
            expect(mockGetBook).not.toHaveBeenCalled();
        } finally {
            quota.resolve(true);
            await loading;
        }

        expect(mockGetBook).toHaveBeenCalledTimes(2);
        await expect(loading).resolves.toMatchObject({ status: "completed" });
    });

    it("最大4件ずつ取得し、先行グループで失敗しても残りのグループを処理する", async () => {
        const volumeIds = Array.from({ length: 10 }, (_, index) => `volume-${index + 1}`);
        const gates = volumeIds.map(() => Promise.withResolvers<void>());
        const gateById = new Map(volumeIds.map((id, index) => [id, gates[index]]));
        const active = new Set<string>();
        let peak = 0;
        // 通信時間に依存しないように、各リクエストの完了をテスト側から制御する。
        mockGetBook.mockImplementation(async ({ googleVolumeId }) => {
            const gate = gateById.get(googleVolumeId);
            if (!gate) throw new Error("Unexpected Volume ID");
            active.add(googleVolumeId);
            peak = Math.max(peak, active.size);
            try {
                await gate.promise;
                return bookDetail(googleVolumeId);
            } finally {
                active.delete(googleVolumeId);
            }
        });

        const loading = getBooksForDisplay({ userId: "test-user", googleVolumeIds: volumeIds });
        try {
            await setImmediate();
            expect(active).toEqual(new Set(volumeIds.slice(0, 4)));
            expect(mockGetBook).toHaveBeenCalledTimes(4);

            // 入力順とは逆に完了させ、さらに1件失敗させる。
            gates[3].resolve();
            gates[2].reject(new Error("UPSTREAM_ERROR"));
            gates[1].resolve();
            await setImmediate();
            expect(active).toEqual(new Set([volumeIds[0]]));
            expect(mockGetBook).toHaveBeenCalledTimes(4);

            gates[0].resolve();
            await setImmediate();
            expect(active).toEqual(new Set(volumeIds.slice(4, 8)));
            expect(mockGetBook).toHaveBeenCalledTimes(8);

            for (const gate of gates.slice(4, 8)) gate.resolve();
            await setImmediate();
            expect(active).toEqual(new Set(volumeIds.slice(8)));
            expect(mockGetBook).toHaveBeenCalledTimes(10);
        } finally {
            // 途中でアサーションが失敗しても、保留中の通信を残さない。
            for (const gate of gates) gate.resolve();
            await loading;
        }

        const result = await loading;
        expect(result).toEqual({
            status: "completed",
            booksByVolumeId: new Map(
                volumeIds.map((id, index) => [id, index === 2 ? null : bookDetail(id)]),
            ),
        });
        expect(active.size).toBe(0);
        expect(peak).toBe(4);
        expect(mockReserveBookApiQuota).toHaveBeenCalledExactlyOnceWith("test-user", 10);
    });
});
