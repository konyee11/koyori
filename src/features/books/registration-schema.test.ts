import { describe, expect, it } from "vitest";
import { registerBooksAsFinishedSchema } from "@/features/books/registration-schema";

describe("registerBooksAsFinishedSchema", () => {
    it.each([
        [0, false],
        [1, true],
        [10, true],
        [11, false],
    ])("%i冊の入力の検証結果は%s", (count, expected) => {
        const books = Array.from({ length: count }, (_, index) => ({
            volumeId: `volume-${index}`,
        }));

        expect(registerBooksAsFinishedSchema.safeParse({ books }).success).toBe(expected);
    });

    it.each([
        ["許可された半角英数字と記号", "aZ09_-", true],
        ["1文字", "a", true],
        ["128文字", "a".repeat(128), true],
        ["129文字", "a".repeat(129), false],
        ["空文字", "", false],
        ["空白を含む", "volume id", false],
        ["改行で終わる", "volume\n", false],
        ["許可されていない記号を含む", "volume/id", false],
        ["全角英数字を含む", "Ａ１", false],
        ["文字列以外", 123, false],
    ])("Volume IDが%sの場合の検証結果は期待値と一致する", (_label, volumeId, expected) => {
        const result = registerBooksAsFinishedSchema.safeParse({ books: [{ volumeId }] });

        expect(result.success).toBe(expected);
    });

    it("トークンが異なっても同じVolume IDが複数あれば拒否する", () => {
        const result = registerBooksAsFinishedSchema.safeParse({
            books: [
                { volumeId: "volume-1", registrationProof: "first-proof" },
                { volumeId: "volume-2" },
                { volumeId: "volume-1", registrationProof: "second-proof" },
            ],
        });

        expect(result.success).toBe(false);
    });

    it.each([
        ["登録全体", { books: [{ volumeId: "volume-1" }], userId: "user-1" }],
        ["書籍項目", { books: [{ volumeId: "volume-1", title: "Book title" }] }],
    ])("%sに未定義のプロパティがあれば拒否する", (_label, input) => {
        expect(registerBooksAsFinishedSchema.safeParse(input).success).toBe(false);
    });

    it.each([
        ["省略", { volumeId: "volume-1" }, true],
        ["空文字", { volumeId: "volume-1", registrationProof: "" }, true],
        ["128文字", { volumeId: "volume-1", registrationProof: "a".repeat(128) }, true],
        ["129文字", { volumeId: "volume-1", registrationProof: "a".repeat(129) }, false],
        ["文字列以外", { volumeId: "volume-1", registrationProof: 123 }, false],
    ])("トークンが%sの場合の検証結果は期待値と一致する", (_label, book, expected) => {
        expect(registerBooksAsFinishedSchema.safeParse({ books: [book] }).success).toBe(expected);
    });
});
