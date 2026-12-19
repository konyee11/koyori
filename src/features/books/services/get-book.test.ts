import { beforeEach, describe, expect, it, vi } from "vitest";

import { GoogleBooksError, requestGoogleBooks } from "./google-books-client";
import { getBook } from "./get-book";

vi.mock("./google-books-client", async (importOriginal) => {
    const actual = await importOriginal<typeof import("./google-books-client")>();

    return {
        ...actual,
        requestGoogleBooks: vi.fn(),
    };
});

const requestMock = vi.mocked(requestGoogleBooks);

describe("getBook", () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it("正常な書籍詳細を取得・変換する", async () => {
        requestMock.mockResolvedValue({
            id: "book-123",
            volumeInfo: {
                title: "テスト書籍",
                authors: ["著者A"],
                publisher: "テスト出版社",
                publishedDate: "2025-04",
                description: "<p>おすすめの<b>書籍</b>です。</p>",
                industryIdentifiers: [
                    {
                        type: "ISBN_13",
                        identifier: "9781234567890",
                    },
                ],
            },
        });

        const result = await getBook({
            googleVolumeId: "book-123",
        });

        expect(result).toEqual({
            googleVolumeId: "book-123",
            title: "テスト書籍",
            authors: ["著者A"],
            publisher: "テスト出版社",
            publishedDate: "2025-04",
            thumbnailUrl: null,
            isbn10: null,
            isbn13: "9781234567890",
            descriptionText: "おすすめの書籍です。",
        });

        expect(requestMock).toHaveBeenCalledWith({
            kind: "detail",
            volumeId: "book-123",
        });
    });

    it("任意項目がなくても取得できる", async () => {
        requestMock.mockResolvedValue({
            id: "book-456",
            volumeInfo: {
                title: "最小限の書籍",
            },
        });

        const result = await getBook({
            googleVolumeId: "book-456",
        });

        expect(result.authors).toEqual([]);
        expect(result.publisher).toBeNull();
        expect(result.isbn10).toBeNull();
        expect(result.isbn13).toBeNull();
        expect(result.descriptionText).toBeNull();
    });

    it("要求したVolume IDと応答のIDが違えば拒否する", async () => {
        requestMock.mockResolvedValue({
            id: "different-book",
            volumeInfo: {
                title: "別の書籍",
            },
        });

        await expect(getBook({ googleVolumeId: "book-123" })).rejects.toMatchObject({
            code: "INVALID_RESPONSE",
        });
    });

    it("必須の書名が欠損していれば拒否する", async () => {
        requestMock.mockResolvedValue({
            id: "book-123",
            volumeInfo: {},
        });

        await expect(getBook({ googleVolumeId: "book-123" })).rejects.toMatchObject({
            code: "INVALID_RESPONSE",
        });
    });

    it("404エラーをNOT_FOUNDとして伝える", async () => {
        requestMock.mockRejectedValue(new GoogleBooksError("NOT_FOUND"));

        await expect(getBook({ googleVolumeId: "unknown-book" })).rejects.toMatchObject({
            code: "NOT_FOUND",
        });
    });

    it("不正なVolumeIDを含むGoogleの応答を拒否する", async () => {
        requestMock.mockResolvedValue({
            id: " book-123 ",
            volumeInfo: {
                title: "テスト書籍",
            },
        });

        await expect(getBook({ googleVolumeId: "book-123" })).rejects.toMatchObject({
            code: "INVALID_RESPONSE",
        });
    });
});
