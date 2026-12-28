// E2E の next start 専用。通常の API キーは受け取らず、実 fetch へは転送しない。
if (process.env.KOYORI_E2E !== "1" || process.env.GOOGLE_BOOKS_API_KEY !== "") {
    throw new Error("Expected an isolated E2E server without Google Books credentials");
}

const marker = "koyori-e2e-only";
const failedDetails = new Set();
globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const params = url.searchParams;
    if (
        request.method !== "GET" ||
        url.origin !== "https://www.googleapis.com" ||
        params.get("key") !== marker
    ) {
        throw new Error("Unexpected E2E fetch");
    }

    const bulkDetail = /^\/books\/v1\/volumes\/(e2e_(bulk|refresh)_([ab])_[0-9a-f-]{36})$/.exec(
        url.pathname,
    );
    if (bulkDetail) {
        const [, id, fixtureKind, book] = bulkDetail;
        if (fixtureKind === "refresh" && book === "b" && !failedDetails.has(id)) {
            // テスト固有のVolume IDごとに、STEP 2の初回取得だけ失敗させる。
            failedDetails.add(id);
            return new Response(null, { status: 503 });
        }
        // 書誌取得の待ち時間を作り、本棚のストリーミング表示を検証できるようにする。
        if (fixtureKind === "bulk" && book === "a") {
            await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        return Response.json({
            id,
            volumeInfo: {
                title: book === "a" ? "紙縒りの朝" : "紙縒りの夕べ",
                description: "隔離E2E用の書誌詳細",
            },
        });
    }

    // 本人記録は存在しても書誌が上流に存在しないケース。
    if (/^\/books\/v1\/volumes\/e2e-detail-[0-9a-f-]{36}$/.test(url.pathname)) {
        return new Response(null, { status: 404 });
    }

    if (
        url.pathname !== "/books/v1/volumes" ||
        params.get("maxResults") !== "10" ||
        params.get("startIndex") !== "0"
    ) {
        throw new Error("Unexpected E2E fetch");
    }

    const query = params.get("q") ?? "";
    const bulkFixture = /^(一括登録|書誌再取得) ([0-9a-f-]{36})$/.exec(query);
    if (bulkFixture) {
        const [, scenario, fixtureId] = bulkFixture;
        const fixtureKind = scenario === "一括登録" ? "bulk" : "refresh";
        return Response.json({
            totalItems: 2,
            items: [
                { id: `e2e_${fixtureKind}_a_${fixtureId}`, volumeInfo: { title: "紙縒りの朝" } },
                { id: `e2e_${fixtureKind}_b_${fixtureId}`, volumeInfo: { title: "紙縒りの夕べ" } },
            ],
        });
    }

    switch (query) {
        case "紙縒りの森":
            return Response.json({
                totalItems: 2,
                items: [
                    { id: "forest_62", volumeInfo: { title: " 紙縒りの森 " } },
                    { id: "missing_title", volumeInfo: {} },
                ],
            });
        case "上流制限":
            return new Response(null, { status: 429 });
        default:
            throw new Error("Unexpected E2E search");
    }
};
process.env.GOOGLE_BOOKS_API_KEY = marker;
