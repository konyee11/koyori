import { z } from "zod";
import { BookApiError, parseRetryAfter } from "@/features/books/client-errors.ts";
import { googleVolumeIdSchema } from "@/features/books/schemas.ts";
import type { BookDetailResponse, BookSearchResponse } from "@/features/books/types.ts";

const bookFields = {
    googleVolumeId: googleVolumeIdSchema,
    title: z.string(),
    authors: z.array(z.string()),
    publisher: z.string().nullable(),
    publishedDate: z.string().nullable(),
    thumbnailUrl: z.string().nullable(),
    registrationProof: z.string(),
};

const ownReadingRecordSchema = z.union([
    z.object({ readingStatus: z.null(), readingRecordId: z.null() }),
    z.object({
        readingStatus: z.enum(["want_to_read", "finished"]),
        readingRecordId: z.string().min(1),
    }),
]);

const searchResponseSchema = z.object({
    items: z.array(z.intersection(z.object(bookFields), ownReadingRecordSchema)).max(10),
    startIndex: z.number().int().nonnegative(),
    nextStartIndex: z.number().int().nonnegative().nullable(),
});

const detailResponseSchema = z.intersection(
    z.object({
        ...bookFields,
        isbn10: z.string().nullable(),
        isbn13: z.string().nullable(),
        descriptionText: z.string().nullable(),
    }),
    ownReadingRecordSchema,
);

// HTTP応答の検証とエラー変換をここに集め、フックは通信の寿命と画面の状態を管理する。
export async function fetchBookSearch(
    query: string,
    startIndex: number,
    signal: AbortSignal,
): Promise<BookSearchResponse> {
    const params = new URLSearchParams({ q: query, startIndex: String(startIndex) });
    const response = await fetch(`/api/books/search?${params}`, { signal });
    assertBookResponseOk(response, "search");

    const data = searchResponseSchema.parse(await response.json());
    return data;
}

export async function fetchBookDetail(
    volumeId: string,
    signal?: AbortSignal,
): Promise<BookDetailResponse> {
    const response = await fetch(`/api/books/volumes/${encodeURIComponent(volumeId)}`, { signal });
    assertBookResponseOk(response, "detail");

    const data = detailResponseSchema.parse(await response.json());
    // 別の書籍の応答で対象書籍の登録状態を確定しない。
    if (data.googleVolumeId !== volumeId) throw new Error("Unexpected book detail response");
    return data;
}

function assertBookResponseOk(response: Response, operation: "search" | "detail"): void {
    if (response.ok) return;

    function getMessage(status: number): string {
        switch (status) {
            case 400:
                return operation === "search"
                    ? "検索条件を確認して、もう一度お試しください。"
                    : "書籍情報の取得条件が正しくありません。";
            case 401:
                return "もう一度ログインしてください。";
            case 404:
                if (operation === "detail") return "対象の書籍が見つかりませんでした。";
                break;
            case 429:
                return operation === "search"
                    ? "検索回数の上限に達しました。しばらく待ってからお試しください。"
                    : "書籍情報の取得回数の上限に達しました。しばらく待ってからお試しください。";
            case 502:
            case 503:
            case 504:
                return "現在、書籍情報を取得しにくい状況です。時間をおいて、もう一度お試しください。";
        }
        return "書籍情報を取得できませんでした。時間をおいて、もう一度お試しください。";
    }

    throw new BookApiError(
        response.status,
        getMessage(response.status),
        parseRetryAfter(response.headers.get("Retry-After")),
    );
}

export type RegistrationRecheckResult = {
    confirmed: BookDetailResponse[];
    unconfirmedVolumeIds: string[];
};

export async function recheckBookRegistration(
    volumeIds: string[],
    signal: AbortSignal,
): Promise<RegistrationRecheckResult> {
    // 1冊の取得に失敗しても、他の本の結果が出そろうまで待ち、確認できた状態は利用する。
    const results = await Promise.allSettled(
        volumeIds.map((volumeId) => fetchBookDetail(volumeId, signal)),
    );
    const confirmed: BookDetailResponse[] = [];
    const unconfirmedVolumeIds: string[] = [];

    results.forEach((result, index) => {
        if (result.status === "fulfilled") {
            confirmed.push(result.value);
        } else {
            unconfirmedVolumeIds.push(volumeIds[index]);
        }
    });

    return { confirmed, unconfirmedVolumeIds };
}
