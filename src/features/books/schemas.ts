import { z } from "zod";

// 書籍1冊分のレスポンス
export const googleVolumeSchema = z.object({
    id: z.string().trim().min(1),

    volumeInfo: z.object({
        title: z.string().trim().min(1),

        authors: z.array(z.string()).nullish(),

        publisher: z.string().nullish(),

        publishedDate: z.string().nullish(),

        description: z.string().nullish(),

        imageLinks: z
            .object({
                thumbnail: z.string().nullish(),
            })
            .nullish(),

        industryIdentifiers: z
            .array(
                z.object({
                    type: z.string(),
                    identifier: z.string(),
                }),
            )
            .nullish(),
    }),
});

// 書籍検索のレスポンス
export const googleBooksSearchSchema = z.object({
    totalItems: z.number().int().nonnegative(),

    items: z.array(z.unknown()).optional(),
});
