import type { BookRegistrationItem } from "@/features/books/registration-schema.ts";
import type { RegisteredFinishedBook } from "@/features/books/types.ts";
import { registerFinishedBooks } from "@/features/books/services/register-finished-books.ts";

/** STEP 1専用の入口。登録とstep2への進捗更新を同一Txで確定する。 */
export async function registerOnboardingStep1Books(
    userId: string,
    items: BookRegistrationItem[],
): Promise<RegisteredFinishedBook[]> {
    return registerFinishedBooks(userId, items, "step1");
}
