import { beforeEach, describe, expect, it, vi } from "vitest";

import { requestGoogleBooks } from "./google-books-client";
import { searchBooks } from "./search-books";

// HTTP通信部分をモックに置き換える
vi.mock("./google-books-client", async (importOriginal) => {
    const actual = await importOriginal<typeof import("./google-books-client")>();

    return {
        ...actual,
        requestGoogleBooks: vi.fn(),
    };
});

const requestMock = vi.mocked(requestGoogleBooks);

describe("searchBooks", () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it("正常な検索結果を変換する", async () => {
        requestMock.mockResolvedValue({
            totalItems: 25,
            items: [
                {
                    id: "book-123",
                    volumeInfo: {
                        title: "テスト書籍",
                        authors: ["著者A"],
                        publishedDate: "2025-04",
                    },
                },
            ],
        });

        const result = await searchBooks({
            query: "テスト",
            startIndex: 0,
        });

        expect(result.items).toEqual([
            {
                googleVolumeId: "book-123",
                title: "テスト書籍",
                authors: ["著者A"],
                publisher: null,
                publishedDate: "2025-04",
                thumbnailUrl: null,
            },
        ]);

        expect(result.nextStartIndex).toBe(10);

        expect(requestMock).toHaveBeenCalledWith({
            kind: "search",
            query: "テスト",
            startIndex: 0,
        });
    });

    it("検索結果が0件なら空配列を返す", async () => {
        requestMock.mockResolvedValue({
            totalItems: 0,
        });

        const result = await searchBooks({
            query: "存在しない書籍",
            startIndex: 0,
        });

        expect(result.items).toEqual([]);
        expect(result.nextStartIndex).toBeNull();
    });

    it("不正な書籍と重複を除外する", async () => {
        const validBook = {
            id: "book-123",
            volumeInfo: {
                title: "正常な書籍",
            },
        };

        requestMock.mockResolvedValue({
            totalItems: 25,
            items: [
                validBook,
                validBook,
                {
                    id: "book-456",
                    volumeInfo: {},
                },
            ],
        });

        const result = await searchBooks({
            query: "テスト",
            startIndex: 0,
        });

        expect(result.items).toHaveLength(1);
        expect(result.items[0].googleVolumeId).toBe("book-123");

        // 表示件数ではなく取得位置を基準にする
        expect(result.nextStartIndex).toBe(10);
    });

    it("最終ページでは次の取得位置を返さない", async () => {
        requestMock.mockResolvedValue({
            totalItems: 20,
            items: [
                {
                    id: "book-456",
                    volumeInfo: {
                        title: "最後の書籍",
                    },
                },
            ],
        });

        const result = await searchBooks({
            query: "テスト",
            startIndex: 10,
        });

        expect(result.nextStartIndex).toBeNull();
    });

    it("不正なレスポンスを拒否する", async () => {
        requestMock.mockResolvedValue({
            totalItems: "不正な値",
        });

        await expect(
            searchBooks({
                query: "テスト",
                startIndex: 0,
            }),
        ).rejects.toMatchObject({
            code: "INVALID_RESPONSE",
        });
    });

    it("Googleが11件以上返しても最大10件に制限する", async () => {
        const books = Array.from({ length: 12 }, (_, i) => ({
            id: `book-${i}`,
            volumeInfo: {
                title: `テスト書籍${i}`,
            },
        }));

        requestMock.mockResolvedValue({
            totalItems: 50,
            items: books,
        });

        const result = await searchBooks({
            query: "テスト",
            startIndex: 0,
        });

        expect(result.items).toHaveLength(10);
        expect(result.items[9].googleVolumeId).toBe("book-9");
        expect(result.nextStartIndex).toBe(10);
    });

    it.each([
        [180, 190],
        [190, null],
    ])("現在位置が%iの場合、次の取得位置は%sになる", async (startIndex, expected) => {
        requestMock.mockResolvedValue({
            totalItems: 300,
            items: [
                {
                    id: "book-123",
                    volumeInfo: {
                        title: "テスト書籍",
                    },
                },
            ],
        });

        const result = await searchBooks({
            query: "テスト",
            startIndex,
        });

        expect(result.nextStartIndex).toBe(expected);
    });

    it("不正なVolumeIDは除外する", async () => {
        requestMock.mockResolvedValue({
            totalItems: 50,
            items: [
                {
                    id: "book-123",
                    volumeInfo: {
                        title: "正常なVolumeID",
                    },
                },
                {
                    id: "book/123",
                    volumeInfo: {
                        title: "不正なVolumeID",
                    },
                },
            ],
        });

        const result = await searchBooks({
            query: "テスト",
            startIndex: 0,
        });

        expect(result.items.map((item) => item.googleVolumeId)).toEqual(["book-123"]);
    });
});
