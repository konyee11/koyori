import { describe, it, expect } from "vitest";
import { bookSearchRequestSchema } from "@/features/books/search-params";

describe("bookSearchRequestSchema", () => {
    const maxLengthQuery = "a".repeat(200);

    it.each([
        ["取得位置の省略", "q=React", { q: "React", startIndex: 0 }],
        ["取得位置の最小値", "q=React&startIndex=0", { q: "React", startIndex: 0 }],
        ["取得位置の指定", "q=React&startIndex=10", { q: "React", startIndex: 10 }],
        ["取得位置の最大値", "q=React&startIndex=190", { q: "React", startIndex: 190 }],
        ["検索語の前後の空白", "q= React ", { q: "React", startIndex: 0 }],
        ["検索語の最小文字数", "q=A", { q: "A", startIndex: 0 }],
        ["検索語の最大文字数", `q=${maxLengthQuery}`, { q: maxLengthQuery, startIndex: 0 }],
        ["ISBNの正規化", "q=978-0-306-40615-7", { q: "isbn:9780306406157", startIndex: 0 }],
    ])("%sの場合に正しい検索条件を返す", (_label, input, expected) => {
        const result = bookSearchRequestSchema.safeParse(new URLSearchParams(input));

        expect(result).toStrictEqual({
            success: true,
            data: expected,
        });
    });

    it.each([
        // 検索語
        ["検索語の省略", "startIndex=0"],
        ["検索語が空文字", "q="],
        ["検索語が空白のみ", "q=   "],
        ["検索語が201文字", `q=${"a".repeat(201)}`],

        // 取得位置の範囲
        ["取得位置が負数", "q=React&startIndex=-10"],
        ["取得位置が上限超過", "q=React&startIndex=200"],
        ["取得位置が10の倍数ではない", "q=React&startIndex=15"],

        // 取得位置の形式
        ["取得位置が空文字", "q=React&startIndex="],
        ["取得位置が空白のみ", "q=React&startIndex= "],
        ["取得位置が小数表記", "q=React&startIndex=10.0"],
        ["取得位置が指数表記", "q=React&startIndex=1e2"],
        ["取得位置が16進数表記", "q=React&startIndex=0x64"],
        ["取得位置が数値以外", "q=React&startIndex=abc"],
        ["取得位置が全角数字", "q=React&startIndex=１０"],
        ["取得位置に空白が含まれる", "q=React&startIndex= 10"],
        ["取得位置に正符号が含まれる", "q=React&startIndex=%2B10"],

        // パラメータの構造
        ["未定義のパラメータ", "q=React&unknown=value"],
        ["maxResultsの指定", "q=React&maxResults=10"],
        ["検索語の重複", "q=React&q=TypeScript"],
        ["同じ検索語の重複", "q=React&q=React"],
        ["取得位置の重複", "q=React&startIndex=0&startIndex=10"],

        // ISBN
        ["不正なISBN-10", "q=0306406153"],
        ["不正なISBN-13", "q=9780306406158"],
    ])("%sの場合に検証が失敗する", (_label, input) => {
        const result = bookSearchRequestSchema.safeParse(new URLSearchParams(input));

        expect(result.success).toBe(false);
    });
});
