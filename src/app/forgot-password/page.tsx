
import Link from "next/link";

export default function ForgotPasswordPage() {
    return (
        <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-stone-50 px-4 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
            <h1 className="text-2xl font-semibold">
                パスワードの再設定
            </h1>

            <p className="text-center text-stone-600 dark:text-stone-400">
                パスワード再設定機能は現在準備中です。
            </p>

            <Link
                href="/login"
                className="text-amber-800 underline dark:text-amber-400"
            >
                ログイン画面へ戻る
            </Link>
        </main>
    );
}
