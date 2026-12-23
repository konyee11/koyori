// E2E の next start 専用。通常の API キーは受け取らず、実 fetch へは転送しない。
if (process.env.KOYORI_E2E !== "1" || process.env.GOOGLE_BOOKS_API_KEY !== "") {
    throw new Error("Expected an isolated E2E server without Google Books credentials");
}

const marker = "koyori-e2e-only";
globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const params = url.searchParams;
    if (
        request.method !== "GET" ||
        url.origin !== "https://www.googleapis.com" ||
        url.pathname !== "/books/v1/volumes" ||
        params.get("key") !== marker ||
        params.get("maxResults") !== "10" ||
        params.get("startIndex") !== "0"
    ) {
        throw new Error("Unexpected E2E fetch");
    }

    switch (params.get("q")) {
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
