import { BookApiQuotaExceededError } from "@/features/books/errors";
import type { BookRegistrationItem } from "@/features/books/registration-schema";
import { reserveBookApiQuota } from "@/features/books/services/reserve-book-api-quota";
import {
    assertBookRegistrationProofKeyConfigured,
    verifyBookRegistrationProof,
} from "@/features/books/book-registration-proof";
import { getBook } from "@/features/books/services/get-book.ts";

const MAX_CONCURRENT_REQUESTS = 5;

/**
 * 読了本登録に必要な利用枠を予約し、全書籍を検証する。
 *
 * 有効な署名トークンを持つ書籍は外部再取得を省略する。
 * 再検証が必要な書籍は最大5件ずつ並列処理し、
 * 失敗時は次のグループを開始しない。
 *
 * 業務トランザクションの外で実行し、
 * 後続処理に失敗しても予約済みの利用枠は返却しない。
 *
 * @param userId - 認証済み本人のユーザーID
 * @param books - 入力検証済みの登録対象書籍（1〜10冊）
 * @throws 利用枠不足、書誌検証失敗、設定不備、DB障害の場合
 */
export async function verifyBooksForRegistration(
    userId: string,
    books: BookRegistrationItem[],
): Promise<void> {
    if (!(await reserveBookApiQuota(userId, books.length))) {
        throw new BookApiQuotaExceededError();
    }

    assertBookRegistrationProofKeyConfigured();

    // 全冊のうち有効なトークンを持たない書籍だけ抽出する
    const booksToRevalidate = books.filter((book) => {
        // トークン未取得の書籍を抽出
        if (book.registrationProof === undefined) {
            return true;
        }
        // 無効なトークンの書籍を抽出
        return !verifyBookRegistrationProof({
            userId,
            volumeId: book.volumeId,
            proof: book.registrationProof,
        });
    });

    for (let i = 0; i < booksToRevalidate.length; i += MAX_CONCURRENT_REQUESTS) {
        const group = booksToRevalidate.slice(i, i + MAX_CONCURRENT_REQUESTS);

        const results = await Promise.allSettled(
            group.map((book) => getBook({ googleVolumeId: book.volumeId })),
        );

        const rejected = results.find((result) => result.status === "rejected");

        if (rejected) {
            throw rejected.reason;
        }
    }
}
