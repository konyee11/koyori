import { afterEach, expect, it, vi } from "vitest";
import { fetchBookDetail, recheckBookRegistration } from "./client-api.ts";

const validDetail = {
    googleVolumeId: "volume-a",
    title: "試験用書籍",
    authors: [],
    publisher: null,
    publishedDate: null,
    thumbnailUrl: null,
    isbn10: null,
    isbn13: null,
    descriptionText: null,
    registrationProof: "fixture-proof",
    readingStatus: null,
    readingRecordId: null,
};

afterEach(() => {
    vi.unstubAllGlobals();
});

it("本人の読書記録がないことを、状態と記録IDの両方がnullである応答から読み取る", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json(validDetail)));
    await expect(fetchBookDetail("volume-a")).resolves.toEqual(validDetail);
});

it.each([
    { readingStatus: "finished", readingRecordId: null },
    { readingStatus: null, readingRecordId: "record-a" },
    { readingStatus: null, readingRecordId: undefined },
])("詳細GETが200でも本人状態が契約外なら未確認として扱う (%j)", async (record) => {
    vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValueOnce(Response.json({ ...validDetail, ...record })),
    );

    await expect(
        recheckBookRegistration(["volume-a"], new AbortController().signal),
    ).resolves.toEqual({
        confirmed: [],
        unconfirmedVolumeIds: ["volume-a"],
    });
});
