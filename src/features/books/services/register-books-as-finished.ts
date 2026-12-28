import type { BookRegistrationItem } from "@/features/books/registration-schema.ts";
import type { RegisteredFinishedBook } from "@/features/books/types.ts";
import { registerFinishedBooks } from "@/features/books/services/register-finished-books.ts";

/** 通常登録専用の入口。初回設定完了済みの本人だけを許可し、進捗は変更しない。 */
export async function registerBooksAsFinished(
    userId: string,
    items: BookRegistrationItem[],
): Promise<RegisteredFinishedBook[]> {
    return registerFinishedBooks(userId, items, "completed");
}
