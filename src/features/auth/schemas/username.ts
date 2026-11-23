import { z } from "zod";

const forbiddenCharacters = /[\p{Cc}\p{Zl}\p{Zp}\u061C\u200E\u200F\u202A-\u202E\u2066-\u206F]/u;

export const usernameSchema = z
    .string()
    .refine((value) => !forbiddenCharacters.test(value), {
        message: "使用できない文字が含まれています",
    })
    .transform((value) => value.trim())
    .refine(
        (value) => {
            const length = Array.from(value).length;
            return length >= 2 && length <= 30;
        },
        {
            message: "ユーザー名は2〜30文字で入力してください",
        },
    );
