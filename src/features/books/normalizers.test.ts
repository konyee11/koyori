import { describe, expect, it } from "vitest";

import { googleVolumeSchema } from "./schemas";
import { toBookDetail, toBookSearchItem } from "./normalizers";

describe("toBookSearchItem", () => {
    it("書誌情報を正しく変換する", () => {
        const volume = googleVolumeSchema.parse({
            id: "book-123",
            volumeInfo: {
                title: "テスト書籍",
                authors: ["著者A", "著者B"],
                publisher: "テスト出版社",
                publishedDate: "2025-04",
                imageLinks: {
                    thumbnail: "http://books.google.com/cover.jpg",
                },
            },
        });

        const result = toBookSearchItem(volume);

        expect(result).toEqual({
            googleVolumeId: "book-123",
            title: "テスト書籍",
            authors: ["著者A", "著者B"],
            publisher: "テスト出版社",
            publishedDate: "2025-04",
            thumbnailUrl: "https://books.google.com/cover.jpg",
        });
    });

    it("任意項目が欠損していても変換できる", () => {
        const volume = googleVolumeSchema.parse({
            id: "book-456",
            volumeInfo: {
                title: "著者不明の書籍",
            },
        });

        const result = toBookSearchItem(volume);

        expect(result.authors).toEqual([]);
        expect(result.publisher).toBeNull();
        expect(result.publishedDate).toBeNull();
        expect(result.thumbnailUrl).toBeNull();
    });

    it("許可していない表紙URLを除外する", () => {
        const volume = googleVolumeSchema.parse({
            id: "book-789",
            volumeInfo: {
                title: "テスト書籍",
                imageLinks: {
                    thumbnail: "https://evil.example/cover.jpg",
                },
            },
        });

        const result = toBookSearchItem(volume);

        expect(result.thumbnailUrl).toBeNull();
    });
});

describe("toBookDetail", () => {
    it("ISBNとHTMLを含む説明文を変換する", () => {
        const volume = googleVolumeSchema.parse({
            id: "book-detail",
            volumeInfo: {
                title: "詳細テスト",
                description:
                    "<p>これは<b>おすすめの本</b>です。</p>" + "<script>alert('test')</script>",
                industryIdentifiers: [
                    { type: "ISBN_10", identifier: "1234567890" },
                    { type: "ISBN_13", identifier: "9781234567890" },
                ],
            },
        });

        const result = toBookDetail(volume);

        expect(result.isbn10).toBe("1234567890");
        expect(result.isbn13).toBe("9781234567890");
        expect(result.descriptionText).toContain("おすすめの本");
        expect(result.descriptionText).not.toContain("<p>");
        expect(result.descriptionText).not.toContain("<script>");
        expect(result.descriptionText).not.toContain("alert");
    });

    it("ISBNと説明文がなくても変換できる", () => {
        const volume = googleVolumeSchema.parse({
            id: "book-minimal",
            volumeInfo: {
                title: "最小限の書籍",
            },
        });

        const result = toBookDetail(volume);

        expect(result.isbn10).toBeNull();
        expect(result.isbn13).toBeNull();
        expect(result.descriptionText).toBeNull();
    });
});
