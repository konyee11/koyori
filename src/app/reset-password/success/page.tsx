
import Link from "next/link";

export default function ResetPasswordSuccessPage() {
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
                    <div className="mb-5 text-4xl text-green-700 dark:text-green-400">
                        ✓
                    </div>

                    <h1 className="text-2xl font-semibold">
                        パスワードを変更しました
                    </h1>

                    <p className="mt-4 text-sm leading-7 text-stone-600 dark:text-stone-400">
                        パスワードの変更が完了しました。
                        新しいパスワードで再度ログインしてください。
                    </p>

                    <Link
                        href="/login"
                        className="mt-8 block rounded-lg bg-amber-900 px-4 py-3 font-medium text-white hover:bg-amber-950"
                    >
                        ログインする
                    </Link>
                </div>
            </div>
        </main>
    );
}
