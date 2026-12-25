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

/** Retry-Afterの秒数形式を検証し、不正値や欠損はnullとして扱う。 */
export function parseRetryAfter(value: string | null): number | null {
    if (value === null) return null;
    // Number()が空文字や指数表記なども受理するため、変換前に数字だけか確認する。
    if (!/^\d+$/.test(value)) return null;

    const number = Number(value);

    if (!Number.isSafeInteger(number)) return null;

    // setTimeoutの待機時間（ミリ秒）が符号付き32ビット整数の上限を超えないようにする。
    if (number > Math.floor(2_147_483_647 / 1000)) return null;

    return number;
}

/** HTTPエラーに応じた待機秒数を返す。0は待機不要を表す。 */
export function getRetryDelaySeconds(error: BookApiError): number {
    switch (error.status) {
        case 429:
            // ヘッダー欠損・不正時はKoyoriのAPI契約に従い60秒待機する。
            return error.retryAfterSeconds ?? 60;
        case 502:
        case 503:
        case 504:
            // 上流障害では短時間の連続操作を抑制する。
            return 5;
        default:
            return 0;
    }
}
