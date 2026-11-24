import { googleVolumeSchema } from "../schemas";
import { toBookDetail } from "../normalizers";
import type { BookDetail } from "../types";

import { GoogleBooksError, requestGoogleBooks } from "./google-books-client";

type GetBookInput = {
    googleVolumeId: string;
};

export async function getBook(input: GetBookInput): Promise<BookDetail> {
    // ① Google Books APIから書籍詳細を取得
    const response = await requestGoogleBooks({
        kind: "detail",
        volumeId: input.googleVolumeId,
    });

    // ② レスポンスをZodで検証
    const parsed = googleVolumeSchema.safeParse(response);

    if (!parsed.success) {
        throw new GoogleBooksError("INVALID_RESPONSE");
    }

    // ③ 要求したVolume IDと応答のIDが一致するか確認
    if (parsed.data.id !== input.googleVolumeId) {
        throw new GoogleBooksError("INVALID_RESPONSE");
    }

    // ④ Koyori内部のBookDetail型に変換
    return toBookDetail(parsed.data);
}
