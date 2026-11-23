
"use client";

import { useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { z } from "zod";

import { authClient } from "@/lib/auth-client";

const forgotPasswordSchema = z.object({
    email: z.email(),
});

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [success, setSuccess] = useState(false);
    const [emailError, setEmailError] = useState("");
    const [formError, setFormError] = useState("");

    const submittingRef = useRef(false);

    async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        if (submittingRef.current || success) return;

        const result = forgotPasswordSchema.safeParse({
            email: email.trim(),
        });

        if (!result.success) {
            setEmailError("メールアドレスの形式が正しくありません。");
            return;
        }

        submittingRef.current = true;
        setIsSubmitting(true);
        setEmailError("");
        setFormError("");

        try {
            const { error } = await authClient.requestPasswordReset({
                email: result.data.email,
                redirectTo: `${window.location.origin}/reset-password`,
            });

            if (error) {
                if (error.status === 429) {
                    setFormError(
                        "短時間に操作が集中しました。時間をおいてお試しください。"
                    );
                } else {
                    setFormError(
                        "申請を受け付けられませんでした。時間をおいてお試しください。"
                    );
                }
                return;
            }

            setSuccess(true);
        } catch {
            setFormError(
                "通信エラーが発生しました。もう一度お試しください。"
            );
        } finally {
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
                    {success ? (
                        <div role="status" className="space-y-5 text-center">
                            <h1 className="text-2xl font-semibold">
                                メールをご確認ください
                            </h1>

                            <p className="text-sm leading-7 text-stone-600 dark:text-stone-400">
                                再設定メールの申請を受け付けました。
                                登録されているメールアドレスの場合、
                                再設定用のリンクをお送りします。
                                メールが届かない場合は迷惑メールフォルダを確認し、
                                時間をおいて再申請してください。
                            </p>
                            <button
                                type="button"
                                onClick={() => {
                                    setEmail("");
                                    setEmailError("");
                                    setFormError("");
                                    setSuccess(false);
                                }}
                                className="text-sm text-amber-800 underline dark:text-amber-400"
                            >
                                別のメールアドレスで申請する・再申請する
                            </button>
                        </div>
                    ) : (
                        <>
                            <h1 className="text-center text-2xl font-semibold">
                                パスワードの再設定
                            </h1>

                            <p className="mt-4 text-center text-sm leading-7 text-stone-600 dark:text-stone-400">
                                登録したメールアドレスを入力してください。
                                パスワード再設定用のリンクをお送りします。
                            </p>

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
                                        disabled={isSubmitting}
                                        onChange={(event) => {
                                            setEmail(event.target.value);
                                            setEmailError("");
                                            setFormError("");
                                        }}
                                        aria-invalid={Boolean(emailError)}
                                        aria-describedby={
                                            emailError ? "email-error" : undefined
                                        }
                                        className="w-full rounded-lg border border-stone-300 bg-transparent px-3 py-3 outline-none focus:border-amber-700 dark:border-stone-700"
                                    />

                                    {emailError && (
                                        <p
                                            id="email-error"
                                            role="alert"
                                            className="mt-1 text-sm text-red-600"
                                        >
                                            {emailError}
                                        </p>
                                    )}
                                </div>

                                {formError && (
                                    <p role="alert" className="text-sm text-red-600">
                                        {formError}
                                    </p>
                                )}

                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="w-full rounded-lg bg-amber-900 px-4 py-3 font-medium text-white hover:bg-amber-950 disabled:opacity-50"
                                >
                                    {isSubmitting
                                        ? "送信中..."
                                        : "再設定メールを送信する"}
                                </button>
                            </form>
                        </>
                    )}

                    <div className="mt-6 text-center text-sm">
                        <Link
                            href="/login"
                            className="text-amber-800 underline dark:text-amber-400"
                        >
                            ログイン画面へ戻る
                        </Link>
                    </div>
                </div>
            </div>
        </main>
    );
}
