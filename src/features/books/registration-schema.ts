import { z } from "zod";
import { googleVolumeIdSchema } from "@/features/books/schemas.ts";

// 書籍一冊分の入力検証
export const bookRegistrationItemSchema = z.strictObject({
    volumeId: googleVolumeIdSchema,
    registrationProof: z.string().max(128).optional(),
});

export type BookRegistrationItem = z.infer<typeof bookRegistrationItemSchema>;

// 一括登録全体の入力検証
export const registerBooksAsFinishedSchema = z.strictObject({
    books: z
        .array(bookRegistrationItemSchema)
        .min(1)
        .max(10)
        .refine(
            (books) => {
                const volumeIds = books.map((book) => book.volumeId);
                return new Set(volumeIds).size === books.length;
            },
            {
                message: "同じ書籍を複数登録することはできません。",
            },
        ),
});

export type RegisterBooksAsFinishedInput = z.infer<typeof registerBooksAsFinishedSchema>;
