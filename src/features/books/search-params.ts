import { z } from "zod";
import { normalizeBookSearchQuery } from "@/features/books/isbn";

export const bookSearchParamsSchema = z.strictObject({
    q: z
        .string()
        .trim()
        .min(1)
        .max(200)
        .transform((value, ctx) => {
            const params = normalizeBookSearchQuery(value);
            if (params === null) {
                ctx.issues.push({
                    code: "custom",
                    message: "ISBNが正しくありません。",
                    input: value,
                });
                return z.NEVER;
            }
            return params;
        }),

    startIndex: z
        .string()
        .regex(/^[0-9]+$/)
        .transform(Number)
        .pipe(z.number().int().min(0).max(190).multipleOf(10))
        .default(0),
});

export const bookSearchRequestSchema = z
    .instanceof(URLSearchParams)
    .refine((params) => {
        const keys = [...params.keys()];
        return keys.length === new Set(keys).size;
    })
    .transform(Object.fromEntries)
    .pipe(bookSearchParamsSchema);
