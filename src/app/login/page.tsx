
"use client";

import { useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { z } from "zod";

import { authClient } from "@/lib/auth-client";

const loginSchema = z.object({
    email: z.email(),
    password: z.string().min(1),
});

type FormErrors = {
    email?: string;
    password?: string;
    form?: string;
};

export default function LoginPage() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [success, setSuccess] = useState(false);
    const [errors, setErrors] = useState<FormErrors>({});
    const [emailUnverified, setEmailUnverified] = useState(false);

    const submittingRef = useRef(false);

    async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        if (submittingRef.current || success) return;

        const result = loginSchema.safeParse({
            email: email.trim(),
            password,
        });

        if (!result.success) {
            const fieldErrors = z.flattenError(result.error).fieldErrors;

            setErrors({
                email: fieldErrors.email
                    ? "メールアドレスの形式が正しくありません"
                    : undefined,
                password: fieldErrors.password
                    ? "パスワードを入力してください"
                    : undefined,
            });
            return;
        }

        submittingRef.current = true;
        setIsSubmitting(true);
        setErrors({});
        setEmailUnverified(false);

        try {
            const { error } = await authClient.signIn.email({
                email: result.data.email,
                password: result.data.password,
            });

            if (error) {
                if (error.status === 429) {
                    setErrors({
                        form: "短時間に操作が集中しました。時間をおいてお試しください。",
                    });
                } else if (error.code === "EMAIL_NOT_VERIFIED") {
                    setEmailUnverified(true);
                    setErrors({
                        form: "メールアドレスの認証が必要です。",
                    });
                } else if (error.status === 0 || error.status >= 500) {
                    setErrors({
                        form: "サーバーに接続できませんでした。時間をおいてお試しください。"
                    })
                } else {
                    setErrors({
                        form: "メールアドレスまたはパスワードが正しくありません。",
                    });
                }
                return;
            }

            setSuccess(true);
            window.location.replace("/onboarding");
        } catch {
            setErrors({
                form: "通信エラーが発生しました。もう一度お試しください。",
            });
        } finally {
            setPassword("");
            submittingRef.current = false;
            setIsSubmitting(false);
        }
    }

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

                <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm dark:border-stone-800 dark:bg-stone-900">
                    <h1 className="text-center text-2xl font-semibold">
                        ログイン
                    </h1>

                    <form
                        onSubmit={handleSubmit}
                        noValidate
                        className="mt-8 space-y-5"
                    >
                        <div>
                            <label
                                htmlFor="email"
                                className="mb-2 block text-sm font-medium"
                            >
                                メールアドレス
                            </label>
                            <input
                                id="email"
                                name="email"
                                type="email"
                                autoComplete="email"
                                required
                                value={email}
                                disabled={isSubmitting || success}
                                onChange={(event) => {
                                    setEmail(event.target.value);
                                    setErrors({});
                                    setEmailUnverified(false);
                                }}
                                aria-invalid={Boolean(errors.email)}
                                aria-describedby={errors.email ? "email-error" : undefined}
                                className="w-full rounded-lg border border-stone-300 bg-transparent px-3 py-3 outline-none focus:border-amber-700 dark:border-stone-700"
                            />
                            {errors.email && (
                                <p id="email-error" role="alert" className="mt-1 text-sm text-red-600">
                                    {errors.email}
                                </p>
                            )}
                        </div>

                        <div>
                            <label
                                htmlFor="password"
                                className="mb-2 block text-sm font-medium"
                            >
                                パスワード
                            </label>
                            <div className="relative">
                                <input
                                    id="password"
                                    name="password"
                                    type={showPassword ? "text" : "password"}
                                    autoComplete="current-password"
                                    required
                                    value={password}
                                    disabled={isSubmitting || success}
                                    onChange={(event) => {
                                        setPassword(event.target.value);
                                        setErrors({});
                                        setEmailUnverified(false);
                                    }}
                                    aria-invalid={Boolean(errors.password)}
                                    className="w-full rounded-lg border border-stone-300 bg-transparent px-3 py-3 pr-16 outline-none focus:border-amber-700 dark:border-stone-700"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((prev) => !prev)}
                                    disabled={isSubmitting || success}
                                    aria-label={
                                        showPassword
                                            ? "パスワードを非表示にする"
                                            : "パスワードを表示する"
                                    }
                                    className="absolute inset-y-0 right-3 text-sm text-stone-600 dark:text-stone-400"
                                >
                                    {showPassword ? "非表示" : "表示"}
                                </button>
                            </div>
                            {errors.password && (
                                <p role="alert" className="mt-1 text-sm text-red-600">
                                    {errors.password}
                                </p>
                            )}
                        </div>

                        {errors.form && (
                            <div role="alert" className="text-sm text-red-600">
                                <p>{errors.form}</p>
                                {emailUnverified && (
                                    <Link href="/verify-email" className="mt-2 inline-block underline">
                                        認証メールを再送する
                                    </Link>
                                )}
                            </div>
                        )}

                        {success && (
                            <p role="status" className="text-sm text-green-700 dark:text-green-400">
                                ログインに成功しました。
                                画面を移動しています。
                            </p>
                        )}

                        <button
                            type="submit"
                            disabled={isSubmitting || success}
                            className="w-full rounded-lg bg-amber-900 px-4 py-3 font-medium text-white hover:bg-amber-950 disabled:opacity-50"
                        >
                            {isSubmitting ? "ログイン中..." : "ログイン"}
                        </button>
                    </form>

                    <div className="mt-6 space-y-4 text-center text-sm">
                        <Link
                            href="/forgot-password"
                            className="block text-amber-800 underline dark:text-amber-400"
                        >
                            パスワードをお忘れですか？
                        </Link>

                        <p className="text-stone-600 dark:text-stone-400">
                            アカウントをお持ちでない方は{" "}
                            <Link href="/signup" className="font-medium underline">
                                新規登録
                            </Link>
                        </p>
                    </div>
                </div>
            </div>
        </main>
    );
}
