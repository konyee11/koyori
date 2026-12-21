export class BookApiQuotaExceededError extends Error {
    constructor() {
        super("BOOK_API_QUOTA_EXCEEDED");
        this.name = "BookApiQuotaExceededError";
    }
}

export class BookAlreadyRegisteredError extends Error {
    constructor() {
        super("BOOK_ALREADY_REGISTERED");
        this.name = "BookAlreadyRegisteredError";
    }
}

/**
 * 本人と書籍の組み合わせに関するReadingRecordの
 * UNIQUE制約違反であるかを判定する。
 */
export function isReadingRecordRegistrationConflict(error: unknown): boolean {
    if (!(error instanceof Error)) {
        return false;
    }

    const cause = error.cause;

    return (
        typeof cause === "object" &&
        cause !== null &&
        "code" in cause &&
        cause.code === "23505" &&
        "constraint" in cause &&
        cause.constraint === "reading_records_user_book_unique"
    );
}
