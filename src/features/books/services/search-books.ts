import { googleBooksSearchSchema, googleVolumeSchema } from "../schemas";

import { toBookSearchItem } from "../normalizers";
import type { BookSearchItem, BookSearchResult } from "../types";

import { GoogleBooksError, requestGoogleBooks } from "./google-books-client";

type SearchBooksInput = {
    query: string;
    startIndex: number;
};

export async function searchBooks(input: SearchBooksInput): Promise<BookSearchResult> {
    // ① Google Books APIからデータを取得
    const response = await requestGoogleBooks({
        kind: "search",
        query: input.query,
        startIndex: input.startIndex,
    });

    // ② 検索レスポンス全体を検証
    const parsed = googleBooksSearchSchema.safeParse(response);

    if (!parsed.success) {
        throw new GoogleBooksError("INVALID_RESPONSE");
    }

    const rawItems = parsed.data.items ?? [];

    // ③ 正常な書籍だけを取得し、重複を除外
    const items: BookSearchItem[] = [];
    const seenIds = new Set<string>();

    for (const rawItem of rawItems.slice(0, 10)) {
        const volume = googleVolumeSchema.safeParse(rawItem);

        if (!volume.success) {
            continue;
        }

        const id = volume.data.id;

        if (seenIds.has(id)) {
            continue;
        }

        seenIds.add(id);

        // ④ Koyori内部の型へ変換
        items.push(toBookSearchItem(volume.data));
    }

    // ⑤ 次ページの有無を判定
    const nextIndex = input.startIndex + 10;

    const nextStartIndex =
        rawItems.length > 0 && nextIndex < parsed.data.totalItems && nextIndex <= 190
            ? nextIndex
            : null;

    return {
        items,
        startIndex: input.startIndex,
        nextStartIndex,
    };
}
