"use server";

import type { ActionResult } from "@/lib/action-result.ts";
import type { RegisteredFinishedBook } from "@/features/books/types.ts";
import { executeFinishedBookRegistration } from "@/features/books/actions/execute-finished-book-registration.ts";
import { registerOnboardingStep1Books } from "@/features/onboarding/services/register-step1-books.ts";

/** STEP 1登録のServer Action。通常登録とは許可進捗・業務Serviceを分離する。 */
export async function registerOnboardingStep1BooksAction(
    input: unknown,
): Promise<ActionResult<RegisteredFinishedBook[]>> {
    return executeFinishedBookRegistration(input, "step1", registerOnboardingStep1Books);
}
