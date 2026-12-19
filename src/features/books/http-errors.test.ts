import { describe, expect, it } from "vitest";

import { toBookApiErrorResponse } from "./http-errors";
import { GoogleBooksError, type GoogleBooksErrorCode } from "./services/google-books-client";

const internalDetail = "private-upstream-payload";
const searchErrors = {
    INVALID_INPUT: [500, "INTERNAL_ERROR"],
    CONFIGURATION_ERROR: [500, "INTERNAL_ERROR"],
    NOT_FOUND: [502, "UPSTREAM_UNAVAILABLE"],
    RATE_LIMITED: [503, "UPSTREAM_UNAVAILABLE"],
    UPSTREAM_ERROR: [502, "UPSTREAM_UNAVAILABLE"],
    TIMEOUT: [504, "UPSTREAM_UNAVAILABLE"],
    NETWORK_ERROR: [502, "UPSTREAM_UNAVAILABLE"],
    INVALID_RESPONSE: [502, "UPSTREAM_UNAVAILABLE"],
} as const satisfies Record<GoogleBooksErrorCode, readonly [number, string]>;

async function expectPublicError(response: Response, status: number, code: string) {
    expect(response.status).toBe(status);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Retry-After")).toBeNull();
    const body = await response.json();
    expect(body).toEqual({ error: { code, message: expect.stringMatching(/\S/) } });
    expect(JSON.stringify(body)).not.toContain(internalDetail);
}

describe("toBookApiErrorResponse", () => {
    it.each(Object.keys(searchErrors) as GoogleBooksErrorCode[])(
        "%sを検索・詳細それぞれの公開HTTPエラーに変換する",
        async (code) => {
            const error = new GoogleBooksError(code);
            error.message = internalDetail;
            const [status, publicCode] = searchErrors[code];

            await expectPublicError(toBookApiErrorResponse(error, "search"), status, publicCode);
            if (code === "NOT_FOUND") {
                await expectPublicError(toBookApiErrorResponse(error, "detail"), 404, "NOT_FOUND");
            } else {
                await expectPublicError(
                    toBookApiErrorResponse(error, "detail"),
                    status,
                    publicCode,
                );
            }
        },
    );

    it.each(["search", "detail"] as const)(
        "%sの想定外の例外を安全な500に変換する",
        async (operation) => {
            await expectPublicError(
                toBookApiErrorResponse(
                    new Error(internalDetail, { cause: { payload: internalDetail } }),
                    operation,
                ),
                500,
                "INTERNAL_ERROR",
            );
        },
    );
});
