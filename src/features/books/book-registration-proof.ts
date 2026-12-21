import { createHmac, timingSafeEqual } from "node:crypto";

type CreateBookRegistrationProofInput = {
    userId: string;
    volumeId: string;
};

/**
 * 外部書誌検証済みの書籍に対して、本人と書籍IDに紐づく
 * 30分間有効な登録用トークンを生成する。
 *
 * @param input - 認証済み本人のIDと検証済みのVolume ID
 * @returns 有効期限とHMAC署名を含むトークン
 * @throws 署名用秘密鍵が未設定、または不正な場合
 */
export function createBookRegistrationProof(input: CreateBookRegistrationProofInput): string {
    const key = getBookRegistrationProofKey();

    // 現在時刻から30分後（ms）
    const expiresAt = Date.now() + 30 * 60 * 1000;

    const signature = calculateBookRegistrationSignature(input, expiresAt, key);

    return `v1.${expiresAt}.${signature.toString("base64url")}`;
}

type VerifyBookRegistrationProofInput = {
    userId: string;
    volumeId: string;
    proof: string;
};

/**
 * 登録用トークンが本人・書籍IDに紐づく
 * 有効な検証済みトークンであるかを確認する。
 *
 * @param input - 認証済み本人のID、Volume ID、受信したトークン
 * @returns トークンが有効な場合はtrue、無効な場合はfalse
 * @throws 署名用秘密鍵が未設定、または不正な場合
 */
export function verifyBookRegistrationProof(input: VerifyBookRegistrationProofInput): boolean {
    const key = getBookRegistrationProofKey();

    const parts = input.proof.split(".");
    if (parts.length !== 3) return false;

    const [version, expiresAtText, signatureText] = parts;

    if (version !== "v1") return false;

    if (!/^[1-9][0-9]*$/.test(expiresAtText)) return false;

    const expiresAt = Number(expiresAtText);

    if (!Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) return false;

    if (!/^[A-Za-z0-9_-]{43}$/.test(signatureText)) return false;

    const receivedSignature = Buffer.from(signatureText, "base64url");
    if (receivedSignature.toString("base64url") !== signatureText) return false;

    const expectedSignature = calculateBookRegistrationSignature(input, expiresAt, key);
    if (receivedSignature.length !== expectedSignature.length) return false;

    return timingSafeEqual(receivedSignature, expectedSignature);
}

/** 書誌取得の前に、署名鍵が使用可能な設定であることを確認する。 */
export function assertBookRegistrationProofKeyConfigured(): void {
    getBookRegistrationProofKey();
}

// 秘密鍵を取得・検証し、16進数文字列をバイト列に変換する。
function getBookRegistrationProofKey(): Buffer {
    const hexSecret = process.env.BOOK_REGISTRATION_PROOF_SECRET;
    if (!hexSecret) {
        throw new Error("BOOK_REGISTRATION_PROOF_SECRET required");
    }

    if (!/^[0-9a-fA-F]+$/.test(hexSecret) || hexSecret.length < 64 || hexSecret.length % 2 !== 0) {
        throw new Error("BOOK_REGISTRATION_PROOF_SECRET is invalid");
    }

    // Buffer.fromは不正な16進数を途中まで変換することがあるため、先に形式を検証する。
    return Buffer.from(hexSecret, "hex");
}

// 署名を作成する
function calculateBookRegistrationSignature(
    input: CreateBookRegistrationProofInput,
    expiresAt: number,
    key: Buffer,
): Buffer {
    // 発行・検証で同じ直列化形式を使用し、署名対象の境界を明確にする。
    const target = JSON.stringify([
        "koyori:book-registration",
        "v1",
        input.userId,
        input.volumeId,
        expiresAt,
    ]);

    return createHmac("sha256", key).update(target).digest();
}
