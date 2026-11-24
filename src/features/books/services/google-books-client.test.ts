import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requestGoogleBooks } from "./google-books-client";

const fetchMock = vi.fn<typeof fetch>();

describe("requestGoogleBooks", () => {
    beforeEach(() => {
        fetchMock.mockReset();

        // fetchをモック関数に置き換える
        vi.stubGlobal("fetch", fetchMock);

        // テスト専用のダミーAPIキー
        vi.stubEnv("GOOGLE_BOOKS_API_KEY", "test-api-key");
    });

    afterEach(() => {
        // テスト後に元の状態へ戻す
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
    });

    it("正しい検索URLでリクエストする", async () => {
        fetchMock.mockResolvedValue(
            new Response(JSON.stringify({ totalItems: 0 }), {
                status: 200,
            }),
        );

        const result = await requestGoogleBooks({
            kind: "search",
            query: "東野圭吾",
            startIndex: 10,
        });

        expect(result).toEqual({ totalItems: 0 });

        expect(fetchMock).toHaveBeenCalledTimes(1);

        const url = new URL(String(fetchMock.mock.calls[0][0]));

        expect(url.origin).toBe("https://www.googleapis.com");
        expect(url.pathname).toBe("/books/v1/volumes");
        expect(url.searchParams.get("q")).toBe("東野圭吾");
        expect(url.searchParams.get("startIndex")).toBe("10");
        expect(url.searchParams.get("maxResults")).toBe("10");
        expect(url.searchParams.get("key")).toBe("test-api-key");
    });

    it("Volume IDを使って詳細取得する", async () => {
        fetchMock.mockResolvedValue(
            new Response(JSON.stringify({ id: "abc123" }), {
                status: 200,
            }),
        );

        await requestGoogleBooks({
            kind: "detail",
            volumeId: "abc123",
        });

        const url = new URL(String(fetchMock.mock.calls[0][0]));

        expect(url.pathname).toBe("/books/v1/volumes/abc123");
    });

    it("不正なVolume IDを拒否する", async () => {
        await expect(
            requestGoogleBooks({
                kind: "detail",
                volumeId: "https://evil.example",
            }),
        ).rejects.toMatchObject({
            code: "INVALID_INPUT",
        });

        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("APIキー未設定なら通信しない", async () => {
        vi.stubEnv("GOOGLE_BOOKS_API_KEY", "");

        await expect(
            requestGoogleBooks({
                kind: "search",
                query: "テスト",
                startIndex: 0,
            }),
        ).rejects.toMatchObject({
            code: "CONFIGURATION_ERROR",
        });

        expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
        [404, "NOT_FOUND"],
        [429, "RATE_LIMITED"],
        [500, "UPSTREAM_ERROR"],
    ])("HTTP %iを%sに変換する", async (status, code) => {
        fetchMock.mockResolvedValue(
            new Response("External API error: secret", {
                status,
            }),
        );

        await expect(
            requestGoogleBooks({
                kind: "detail",
                volumeId: "abc123",
            }),
        ).rejects.toMatchObject({
            code,
            message: "Google Books request failed",
        });
    });

    it("タイムアウトを区別する", async () => {
        fetchMock.mockRejectedValue(new DOMException("Timed out", "TimeoutError"));

        await expect(
            requestGoogleBooks({
                kind: "search",
                query: "テスト",
                startIndex: 0,
            }),
        ).rejects.toMatchObject({
            code: "TIMEOUT",
        });
    });

    it("不正なJSONを拒否する", async () => {
        fetchMock.mockResolvedValue(
            new Response("{invalid json", {
                status: 200,
            }),
        );

        await expect(
            requestGoogleBooks({
                kind: "search",
                query: "テスト",
                startIndex: 0,
            }),
        ).rejects.toMatchObject({
            code: "INVALID_RESPONSE",
        });
    });

    it.each([
        ["空白だけの検索語", { kind: "search", query: "   ", startIndex: 0 }],
        ["負の取得位置", { kind: "search", query: "テスト", startIndex: -10 }],
        ["10の倍数でない取得位置", { kind: "search", query: "テスト", startIndex: 5 }],
        ["URL形式のVolume ID", { kind: "detail", volumeId: "https://evil.example" }],
        ["空のVolume ID", { kind: "detail", volumeId: "" }],
    ] as const)("%sはHTTP通信前に拒否する", async (_description, input) => {
        await expect(requestGoogleBooks(input)).rejects.toMatchObject({
            code: "INVALID_INPUT",
        });

        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("ネットワーク障害の内部情報を公開しない", async () => {
        fetchMock.mockRejectedValue(new TypeError("private-network-detail: test-api-key"));

        await expect(
            requestGoogleBooks({
                kind: "search",
                query: "テスト",
                startIndex: 0,
            }),
        ).rejects.toMatchObject({
            code: "NETWORK_ERROR",
            message: "Google Books request failed",
        });
    });

    it("検索語にURLが含まれてもGoogleにだけリクエストする", async () => {
        fetchMock.mockResolvedValue(
            new Response(JSON.stringify({ totalItems: 0 }), {
                status: 200,
            }),
        );

        const query = "https://evil.example/books";

        await requestGoogleBooks({
            kind: "search",
            query,
            startIndex: 0,
        });

        const url = new URL(String(fetchMock.mock.calls[0][0]));

        expect(url.origin).toBe("https://www.googleapis.com");
        expect(url.pathname).toBe("/books/v1/volumes");
        expect(url.searchParams.get("q")).toBe(query);
    });

    it("リダイレクトの自動追跡を禁止する", async () => {
        fetchMock.mockResolvedValue(
            new Response(JSON.stringify({ totalItems: 0 }), {
                status: 200,
            }),
        );

        await requestGoogleBooks({
            kind: "search",
            query: "テスト",
            startIndex: 0,
        });

        expect(fetchMock).toHaveBeenCalledWith(
            expect.any(URL),
            expect.objectContaining({
                redirect: "error",
            }),
        );
    });
});
