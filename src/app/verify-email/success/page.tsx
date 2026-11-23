import Link from "next/link";

export const instant = false;

type PageProps = {
    searchParams: Promise<{
        error?: string | string[];
    }>;
};

export default async function VerifyEmailResultPage({
                                                        searchParams,
                                                    }: PageProps) {
    const params = await searchParams;
    const hasError = params.error !== undefined;

    return (
        <main className="flex min-h-screen items-center justify-center bg-stone-50 px-4 py-12 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
            <div className="w-full max-w-md">
                <div className="mb-8 text-center">
                    <Link href="/" className="text-3xl font-semibold">
                        Koyori
                    </Link>
                    <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
                        本と人を、言葉で結ぶ。
                    </p>
                </div>

                <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm dark:border-stone-800 dark:bg-stone-900">
                    {hasError ? (
                        <>
                            <h1 className="text-2xl font-semibold">
                                認証できませんでした
                            </h1>

                            <p className="mt-4 text-sm leading-7 text-stone-600 dark:text-stone-400">
                                この認証リンクは利用できません。
                                リンクが無効、または有効期限が切れている可能性があります。
                            </p>

                            <Link
                                href="/verify-email"
                                className="mt-8 block rounded-lg bg-amber-900 px-4 py-3 font-medium text-white"
                            >
                                認証メールを再送する
                            </Link>
                        </>
                    ) : (
                        <>
                            <h1 className="text-2xl font-semibold">
                                メール認証の確認
                            </h1>

                            <p className="mt-4 text-sm leading-7 text-stone-600 dark:text-stone-400">
                                認証メールのリンクからアクセスした方は、
                                ログインしてKoyoriをご利用ください。
                            </p>
                        </>
                    )}

                    <Link
                        href="/login"
                        className="mt-6 inline-block text-sm font-medium text-amber-800 underline dark:text-amber-400"
                    >
                        ログインする
                    </Link>
                </div>
            </div>
        </main>
    );
}
