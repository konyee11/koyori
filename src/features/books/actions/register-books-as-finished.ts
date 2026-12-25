"use server";

import type { ActionResult } from "@/lib/action-result.ts";
import type { RegisteredFinishedBook } from "@/features/books/types.ts";
import { executeFinishedBookRegistration } from "@/features/books/actions/execute-finished-book-registration.ts";
import { registerBooksAsFinished } from "@/features/books/services/register-books-as-finished.ts";

/** 通常登録のServer Action。許可進捗とServiceをサーバー側で固定する。 */
export async function registerBooksAsFinishedAction(
    input: unknown,
): Promise<ActionResult<RegisteredFinishedBook[]>> {
    return executeFinishedBookRegistration(input, "completed", registerBooksAsFinished);
}
