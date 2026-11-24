type GoogleBooksRequest =
    | {
          kind: "search";
          query: string;
          startIndex: number;
      }
    | {
          kind: "detail";
          volumeId: string;
      };

export type GoogleBooksErrorCode =
    | "INVALID_INPUT"
    | "CONFIGURATION_ERROR"
    | "NOT_FOUND"
    | "RATE_LIMITED"
    | "UPSTREAM_ERROR"
    | "TIMEOUT"
    | "NETWORK_ERROR"
    | "INVALID_RESPONSE";

export class GoogleBooksError extends Error {
    constructor(public readonly code: GoogleBooksErrorCode) {
        super("Google Books request failed");
        this.name = "GoogleBooksError";
    }
}

const BASE_URL = "https://www.googleapis.com/books/v1/volumes";
const TIMEOUT_MS = 8000;

export async function requestGoogleBooks(input: GoogleBooksRequest): Promise<unknown> {
    const apiKey = process.env.GOOGLE_BOOKS_API_KEY;

    if (!apiKey) {
        throw new GoogleBooksError("CONFIGURATION_ERROR");
    }

    const url = new URL(BASE_URL);

    if (input.kind === "search") {
        const query = input.query.trim();

        if (
            !query ||
            !Number.isSafeInteger(input.startIndex) ||
            input.startIndex < 0 ||
            input.startIndex % 10 !== 0
        ) {
            throw new GoogleBooksError("INVALID_INPUT");
        }

        url.searchParams.set("q", query);
        url.searchParams.set("startIndex", String(input.startIndex));
        url.searchParams.set("maxResults", "10");
    } else {
        if (!/^[A-Za-z0-9_-]+$/.test(input.volumeId)) {
            throw new GoogleBooksError("INVALID_INPUT");
        }

        url.pathname += `/${encodeURIComponent(input.volumeId)}`;
    }

    url.searchParams.set("key", apiKey);

    let response: Response;

    try {
        response = await fetch(url, {
            method: "GET",
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(TIMEOUT_MS),
            cache: "no-store",
            redirect: "error",
        });

        if (response.status === 404) {
            throw new GoogleBooksError("NOT_FOUND");
        }

        if (response.status === 429) {
            throw new GoogleBooksError("RATE_LIMITED");
        }

        if (!response.ok) {
            throw new GoogleBooksError("UPSTREAM_ERROR");
        }

        return (await response.json()) as unknown;
    } catch (error) {
        if (error instanceof GoogleBooksError) {
            throw error;
        }

        if (
            error instanceof Error &&
            (error.name === "TimeoutError" || error.name === "AbortError")
        ) {
            throw new GoogleBooksError("TIMEOUT");
        }

        if (error instanceof SyntaxError) {
            throw new GoogleBooksError("INVALID_RESPONSE");
        }

        throw new GoogleBooksError("NETWORK_ERROR");
    }
}
