import { describe, expect, it } from "vitest";
import { usernameSchema } from "./username";

describe("usernameSchema", () => {
    it.each([
        ["紙縒り", "紙縒り"],
        ["  紙縒り  ", "紙縒り"],
        ["山田 太郎", "山田 太郎"],
        ["😀📚", "😀📚"],
        ["a".repeat(30), "a".repeat(30)],
    ])("有効なユーザー名を受け付ける", (input, expected) => {
        expect(usernameSchema.parse(input)).toBe(expected);
    });

    it.each([
        "",
        " ",
        "a",
        "😀",
        "a".repeat(31),
        "山田\n太郎",
        "山田\t太郎",
        "\n紙縒り",
        "山田\u202E太郎",
        "山田\u2066太郎",
    ])("無効なユーザー名を拒否する", (input) => {
        expect(usernameSchema.safeParse(input).success).toBe(false);
    });
});
