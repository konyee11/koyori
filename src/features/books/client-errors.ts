export class BookApiError extends Error {
    readonly status: number;
    readonly retryAfterSeconds: number | null;

    constructor(status: number, message: string, retryAfterSeconds: number | null) {
        super(message);
        this.name = "BookApiError";
        this.status = status;
        this.retryAfterSeconds = retryAfterSeconds;
    }
}
