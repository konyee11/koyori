import { z } from "zod";

import { googleVolumeSchema } from "./schemas";
import type { BookSearchItem } from "./types";

import { convert } from "html-to-text";
import type { BookDetail } from "./types";

type GoogleVolume = z.infer<typeof googleVolumeSchema>;

// Google Booksの表紙URLを安全な形式に変換する
function normalizeThumbnailUrl(value: string | null | undefined): string | null {
    if (!value) return null;

    try {
        const url = new URL(value);

        // 許可する画像配信元を限定
        const allowedHosts = ["books.google.com", "books.google.co.jp"];

        if (!["http:", "https:"].includes(url.protocol) || !allowedHosts.includes(url.hostname)) {
            return null;
        }

        // HTTPSに統一
        url.protocol = "https:";

        return url.toString();
    } catch {
        return null;
    }
}

// 検証済みの書誌データをKoyori内部の型へ変換する
export function toBookSearchItem(volume: GoogleVolume): BookSearchItem {
    const info = volume.volumeInfo;

    return {
        googleVolumeId: volume.id,
        title: info.title,
        authors: info.authors ?? [],
        publisher: info.publisher ?? null,
        publishedDate: info.publishedDate ?? null,
        thumbnailUrl: normalizeThumbnailUrl(info.imageLinks?.thumbnail),
    };
}

// HTMLをプレーンテキストに変換する
function normalizeDescription(value: string | null | undefined): string | null {
    if (!value?.trim()) return null;

    const text = convert(value, {
        wordwrap: false,
        selectors: [
            { selector: "a", options: { ignoreHref: true } },
            { selector: "img", format: "skip" },
            { selector: "script", format: "skip" },
            { selector: "style", format: "skip" },
        ],
    }).trim();

    return text || null;
}

// 書籍詳細用のデータに変換する
export function toBookDetail(volume: GoogleVolume): BookDetail {
    const info = volume.volumeInfo;

    const identifiers = info.industryIdentifiers ?? [];

    const isbn10 = identifiers.find(
        (item) => item.type === "ISBN_10" && item.identifier.trim().length > 0,
    );

    const isbn13 = identifiers.find(
        (item) => item.type === "ISBN_13" && item.identifier.trim().length > 0,
    );

    return {
        ...toBookSearchItem(volume),
        isbn10: isbn10?.identifier.trim() ?? null,
        isbn13: isbn13?.identifier.trim() ?? null,
        descriptionText: normalizeDescription(info.description),
    };
}
