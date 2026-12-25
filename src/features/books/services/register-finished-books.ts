import { db } from "@/db/client.ts";
import { user } from "@/db/auth-schema.ts";
import { eq } from "drizzle-orm";
import { InvalidOnboardingStatusError } from "@/features/onboarding/errors.ts";
import { getOwnReadingRecords } from "@/features/books/services/get-own-reading-records.ts";
import type { BookRegistrationItem } from "@/features/books/registration-schema.ts";
import type { RegisteredFinishedBook } from "@/features/books/types.ts";
import { verifyBooksForRegistration } from "@/features/books/services/verify-books-for-registration.ts";
import { BookAlreadyRegisteredError } from "@/features/books/errors.ts";
import { registerBooksAsFinishedInTransaction } from "@/features/books/services/register-books-as-finished-in-transaction.ts";

/**
 * 通常登録とSTEP 1登録で共通の読了本一括登録を統括する。
 *
 * 本人状態と既登録を事前確認し、不要な利用枠消費や外部API呼び出しを防ぐ。
 * 書誌検証は業務トランザクションの外で完了させ、
 * DBの行ロック保持時間を短くする。
 *
 * 書誌検証後は本人User行を先にロックし、最新状態を再確認したうえで
 * BookとReadingRecordの登録を単一トランザクションで確定する。
 * 途中で失敗した場合は全件ロールバックするが、予約済みの利用枠は返却しない。
 *
 * @param userId - 認証済み本人のユーザーID
 * @param items - 入力検証済みの登録対象書籍（重複のない1〜10冊）
 * @param requiredStatus - サーバー側の入口で固定した登録資格（クライアントから受け取らない）
 * @returns 業務トランザクションのコミット成功後に返す読了本の登録結果DTO
 * @throws 進捗不正、既登録、利用枠不足、書誌検証失敗、DB処理失敗などの場合
 */
export async function registerFinishedBooks(
    userId: string,
    items: BookRegistrationItem[],
    requiredStatus: "completed" | "step1",
): Promise<RegisteredFinishedBook[]> {
    // 1. 本人Userの存在とオンボーディング進捗を事前確認する。
    const [currentUser] = await db
        .select({
            onboardingStatus: user.onboarding_status,
        })
        .from(user)
        .where(eq(user.id, userId));

    // 呼び出し元の入口で固定した進捗を満たす本人だけに許可する。
    if (!currentUser || currentUser.onboardingStatus !== requiredStatus) {
        throw new InvalidOnboardingStatusError();
    }

    // 2. 登録対象のVolume ID一覧を抽出する。
    const googleVolumeIds = items.map((item) => item.volumeId);

    // 3. 対象書籍の既登録を事前確認する。
    // 1冊でも既登録なら全件拒否し、不要な利用枠予約と外部通信を防ぐ。
    const ownReadingRecordMap = await getOwnReadingRecords(userId, googleVolumeIds);

    if (ownReadingRecordMap.size !== 0) {
        throw new BookAlreadyRegisteredError();
    }

    // 4. 全冊分の利用枠を予約し、書誌を検証する。
    // 外部API通信中にDBの行ロックを保持しないよう、
    // 業務トランザクションの開始前に検証を完了させる。
    await verifyBooksForRegistration(userId, items);

    // 5. 業務トランザクションを開始する。
    return db.transaction(async (tx) => {
        // 本人User行を最初にロックし、同一ユーザーの並行操作を制御する。
        // ロックはトランザクションのコミットまたはロールバックまで維持される。
        const [lockedUser] = await tx
            .select({
                onboardingStatus: user.onboarding_status,
            })
            .from(user)
            .where(eq(user.id, userId))
            .for("update");

        // 事前確認から書誌検証までの間に本人状態が変化している可能性があるため、
        // ロック取得後の最新状態を使って登録資格を再確認する。
        if (!lockedUser || lockedUser.onboardingStatus !== requiredStatus) {
            throw new InvalidOnboardingStatusError();
        }

        // 6. 同一トランザクション内で既登録を再確認し、
        // BookとReadingRecordの一括登録を行う。
        const registeredBooks = await registerBooksAsFinishedInTransaction(
            tx,
            userId,
            googleVolumeIds,
        );

        // STEP 1だけ、読了本登録と進捗更新を同じTxで確定する。
        // 進捗更新に失敗すると登録もロールバックされる。
        if (requiredStatus === "step1") {
            await tx.update(user).set({ onboarding_status: "step2" }).where(eq(user.id, userId));
        }

        // 呼び出し元には業務Txのコミット成功後に結果が返る。
        return registeredBooks;
    });
}
