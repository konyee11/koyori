import { describe, expect, it } from "vitest";
import { normalizeBookSearchQuery } from "@/features/books/isbn";

describe("normalizeBookSearchQuery", () => {
    it.each([
        ["ISBN-10", "0306406152", "isbn:0306406152"],
        ["ISBN-10（ハイフン）", "0-306-40615-2", "isbn:0306406152"],
        ["ISBN-10（空白）", "0 306 40615 2", "isbn:0306406152"],
        ["ISBN-10（末尾X）", "080442957X", "isbn:080442957X"],
        ["ISBN-10（末尾小文字x）", "080442957x", "isbn:080442957X"],
        ["ISBN-13（978）", "9780306406157", "isbn:9780306406157"],
        ["ISBN-13（979）", "9791090636071", "isbn:9791090636071"],
        ["ISBN-13（ハイフン）", "978-0-306-40615-7", "isbn:9780306406157"],
        ["ISBN-13（空白）", "978 0 306 40615 7", "isbn:9780306406157"],
        ["ISBN-13（空白とハイフン）", "978-0 306-40615 7", "isbn:9780306406157"],
    ])("正常な%sを正規化する", (_label, input, expected) => {
        expect(normalizeBookSearchQuery(input)).toBe(expected);
    });

    it.each([
        ["ISBN-10（不正なチェックディジット）", "0306406153"],
        ["ISBN-10（不正な末尾X）", "030640615X"],
        ["ISBN-10（途中にX）", "030X406152"],
        ["ISBN-10（複数のX）", "XXXXXXXXX1"],
        ["ISBN-13（不正なチェックディジット）", "9780306406158"],
        ["ISBN-13（不正な先頭3桁）", "9770306406150"],
        ["ISBN-13（末尾X）", "978030640615X"],
        ["正規化後に不正なISBN", "978-0-306-40615-8"],
    ])("%sの場合はnullを返す", (_label, input) => {
        expect(normalizeBookSearchQuery(input)).toBeNull();
    });

    it.each([
        ["日本語の書名", "人間失格"],
        ["日本語の著者名", "村上春樹"],
        ["英語の書名", "The Great Gatsby"],
        ["ハイフンを含む書名", "JavaScript - The Definitive Guide"],
        ["数字のみの書名", "1984"],
        ["9桁の数字列", "123456789"],
        ["11桁の数字列", "12345678901"],
        ["12桁の数字列", "978030640615"],
        ["14桁の数字列", "12345678901234"],
        ["数字を含まないXの文字列", "XXXXXXXXXX"],
        ["英数字の混在", "TypeScript 5"],
    ])("通常の検索語（%s）は入力のまま返す", (_label, input) => {
        expect(normalizeBookSearchQuery(input)).toBe(input);
    });
});
