import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    createBookRegistrationProof,
    verifyBookRegistrationProof,
} from "@/features/books/book-registration-proof";

const secretName = "BOOK_REGISTRATION_PROOF_SECRET";
const testSecret = "ab".repeat(32);
const issuedAt = Date.parse("2026-12-20T12:00:00.123Z");
const expiresAt = issuedAt + 30 * 60 * 1000;
const book = { userId: "user-1", volumeId: "volume-1" };

function signTestProof(expiry: number, purpose = "koyori:book-registration"): string {
    const payload = JSON.stringify([purpose, "v1", book.userId, book.volumeId, expiry]);

    return createHmac("sha256", Buffer.from(testSecret, "hex")).update(payload).digest("base64url");
}

describe("書籍登録トークン", () => {
    beforeEach(() => {
        vi.stubEnv(secretName, testSecret);
        vi.useFakeTimers();
        vi.setSystemTime(issuedAt);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllEnvs();
    });

    it("発行から30分後を有効期限とするv1トークンを生成して検証できる", () => {
        const proof = createBookRegistrationProof(book);

        expect(proof).toBe(`v1.${expiresAt}.${signTestProof(expiresAt)}`);
        expect(verifyBookRegistrationProof({ ...book, proof })).toBe(true);
    });

    it.each([
        ["本人ID", { ...book, userId: "user-2" }],
        ["Volume ID", { ...book, volumeId: "volume-2" }],
    ])("%sが発行時と異なれば拒否する", (_label, differentBook) => {
        const proof = createBookRegistrationProof(book);

        expect(verifyBookRegistrationProof({ ...differentBook, proof })).toBe(false);
    });

    it("署名鍵が発行時と異なれば拒否する", () => {
        const proof = createBookRegistrationProof(book);
        vi.stubEnv(secretName, "cd".repeat(32));

        expect(verifyBookRegistrationProof({ ...book, proof })).toBe(false);
    });

    it.each([
        ["有効期限の1ms前", expiresAt - 1, true],
        ["有効期限ちょうど", expiresAt, false],
        ["有効期限の1ms後", expiresAt + 1, false],
    ])("%sの検証結果は期待値と一致する", (_label, now, expected) => {
        const proof = createBookRegistrationProof(book);
        vi.setSystemTime(now);

        expect(verifyBookRegistrationProof({ ...book, proof })).toBe(expected);
    });

    it("署名を変更したトークンを拒否する", () => {
        const [version, expiry, signature] = createBookRegistrationProof(book).split(".");
        const replacement = signature.startsWith("A") ? "B" : "A";
        const proof = `${version}.${expiry}.${replacement}${signature.slice(1)}`;

        expect(verifyBookRegistrationProof({ ...book, proof })).toBe(false);
    });

    it("署名が元のままで有効期限を変更したトークンを拒否する", () => {
        const [, , signature] = createBookRegistrationProof(book).split(".");
        const proof = `v1.${expiresAt + 1}.${signature}`;

        expect(verifyBookRegistrationProof({ ...book, proof })).toBe(false);
    });

    it("別の用途で署名されたトークンを拒否する", () => {
        const proof = `v1.${expiresAt}.${signTestProof(expiresAt, "koyori:other-purpose")}`;

        expect(verifyBookRegistrationProof({ ...book, proof })).toBe(false);
    });

    it.each([
        ["トークンが空文字", () => ""],
        ["有効期限が空文字", (_expiry: string, signature: string) => `v1..${signature}`],
        ["有効期限が数値以外", (_expiry: string, signature: string) => `v1.invalid.${signature}`],
        [
            "有効期限が小数点付き",
            (expiry: string, signature: string) => `v1.${expiry}.5.${signature}`,
        ],
        ["署名が空文字", (expiry: string) => `v1.${expiry}.`],
        ["区切りが不足", (expiry: string, signature: string) => `v1${expiry}.${signature}`],
        ["区切りが過剰", (expiry: string, signature: string) => `v1.${expiry}.${signature}.extra`],
        ["未対応バージョン", (expiry: string, signature: string) => `v2.${expiry}.${signature}`],
    ])("%sのトークンを拒否する", (_label, formatProof) => {
        const [, expiry, signature] = createBookRegistrationProof(book).split(".");

        expect(
            verifyBookRegistrationProof({ ...book, proof: formatProof(expiry, signature) }),
        ).toBe(false);
    });

    it.each([
        ["非整数の指数表記", `${expiresAt}5e-1`],
        ["指数表記", `${expiresAt}e0`],
        ["先頭にゼロ", `0${expiresAt}`],
        ["正符号付き", `+${expiresAt}`],
        ["空白付き", ` ${expiresAt}`],
        ["安全な整数の上限を超過", String(Number.MAX_SAFE_INTEGER + 1)],
    ])("有効期限が%sのトークンを拒否する", (_label, expiry) => {
        // 期限を数値化した場合には署名が一致するようにし、期限の検証を確かめる。
        const proof = `v1.${expiry}.${signTestProof(Number(expiry))}`;

        expect(verifyBookRegistrationProof({ ...book, proof })).toBe(false);
    });

    it.each([
        ["通常のBase64で使う文字", (signature: string) => `+${signature.slice(1)}`],
        ["パディング付き", (signature: string) => `${signature}=`],
        ["文字数不足", (signature: string) => signature.slice(1)],
    ])("署名が%sのトークンを拒否する", (_label, formatSignature) => {
        const [, expiry, signature] = createBookRegistrationProof(book).split(".");
        const proof = `v1.${expiry}.${formatSignature(signature)}`;

        expect(verifyBookRegistrationProof({ ...book, proof })).toBe(false);
    });

    it("同じ署名バイト列を表す非正規のBase64URLを拒否する", () => {
        const [, expiry, signature] = createBookRegistrationProof(book).split(".");
        const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
        const lastIndex = alphabet.indexOf(signature.slice(-1));
        // 32バイトの署名では、末尾の文字の下位2ビットが未使用。
        const nonCanonicalSignature = signature.slice(0, -1) + alphabet[lastIndex + 1];
        const proof = `v1.${expiry}.${nonCanonicalSignature}`;

        expect(nonCanonicalSignature).not.toBe(signature);
        expect(Buffer.from(nonCanonicalSignature, "base64url")).toEqual(
            Buffer.from(signature, "base64url"),
        );
        expect(verifyBookRegistrationProof({ ...book, proof })).toBe(false);
    });

    it.each([
        ["未設定", undefined, "BOOK_REGISTRATION_PROOF_SECRET required"],
        ["空文字", "", "BOOK_REGISTRATION_PROOF_SECRET required"],
        ["31バイト", "ab".repeat(31), "BOOK_REGISTRATION_PROOF_SECRET is invalid"],
        [
            "16進数以外の文字を含む",
            `${"ab".repeat(31)}gz`,
            "BOOK_REGISTRATION_PROOF_SECRET is invalid",
        ],
        ["奇数長", `${testSecret}a`, "BOOK_REGISTRATION_PROOF_SECRET is invalid"],
    ])("秘密鍵が%sなら発行・検証ともに設定エラーを投げる", (_label, secret, error) => {
        const proof = createBookRegistrationProof(book);
        vi.stubEnv(secretName, secret);

        expect(() => createBookRegistrationProof(book)).toThrow(error);
        expect(() => verifyBookRegistrationProof({ ...book, proof })).toThrow(error);
    });
});
