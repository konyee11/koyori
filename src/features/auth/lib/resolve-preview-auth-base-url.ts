type PreviewAuthEnv = {
    VERCEL?: string;
    VERCEL_ENV?: string;
    VERCEL_BRANCH_URL?: string;
};

/**
 * Previewの固定オリジンをVercelのブランチURLから求める。
 * それ以外の環境ではBetter Authの既存設定を維持する。
 */
export function resolvePreviewAuthBaseUrl(env: PreviewAuthEnv): string | undefined {
    if (env.VERCEL_ENV !== "preview") return undefined;

    if (env.VERCEL !== "1") throw new Error("Invalid VERCEL environment");

    const host = env.VERCEL_BRANCH_URL;

    // Vercelのシステム環境変数にはスキームを含まないホスト名が入る。
    if (
        !host ||
        host.trim() !== host ||
        !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/.test(host)
    ) {
        throw new Error("Invalid VERCEL_BRANCH_URL for Preview authentication");
    }

    return `https://${host}`;
}
