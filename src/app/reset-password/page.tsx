
"use client";

import { Suspense, useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { z } from "zod";

import { authClient } from "@/lib/auth-client";

const resetPasswordSchema = z.object({
    password: z.string().min(12).max(128),
});

function ResetPasswordForm() {
    const searchParams = useSearchParams();
    const token = searchParams.get("token");
    const hasLinkError = searchParams.has("error");

    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [invalidToken, setInvalidToken] = useState(false);
    const [passwordError, setPasswordError] = useState("");
    const [formError, setFormError] = useState("");

    const submittingRef = useRef(false);
    const linkInvalid = !token || hasLinkError || invalidToken;

    async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        if (submittingRef.current || linkInvalid || !token) return;

        const result = resetPasswordSchema.safeParse({ password });

        if (!result.success) {
            setPasswordError("パスワードは12〜128文字で入力してください。");
            return;
        }

        submittingRef.current = true;
        setIsSubmitting(true);
        setPasswordError("");
        setFormError("");

        try {
            const { error } = await authClient.resetPassword({
                newPassword: result.data.password,
                token,
            });

            if (error) {
                if (error.status === 429) {
                    setFormError(
                        "操作回数が上限に達しました。時間をおいてお試しください。"
                    );
                } else if (error.code === "INVALID_TOKEN") {
                    setInvalidToken(true);
                    setPassword("");
                } else {
                    setFormError(
                        "パスワードを変更できませんでした。もう一度お試しください。"
                    );
                }
                return;
            }

            setPassword("");
            window.location.replace("/reset-password/success");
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
                    {linkInvalid ? (
                        <div className="space-y-5 text-center">
                            <h1 className="text-2xl font-semibold">
                                リンクを利用できません
                            </h1>

                            <p role="alert" className="text-sm leading-7 text-stone-600 dark:text-stone-400">
                                この再設定リンクは利用できません。
                                有効期限切れ、または使用済みの可能性があります。
                            </p>

                            <Link
                                href="/forgot-password"
                                className="block rounded-lg bg-amber-900 px-4 py-3 font-medium text-white"
                            >
                                再設定メールを申請する
                            </Link>
                        </div>
                    ) : (
                        <>
                            <h1 className="text-center text-2xl font-semibold">
                                新しいパスワードの設定
                            </h1>

                            <p className="mt-4 text-center text-sm text-stone-600 dark:text-stone-400">
                                新しいパスワードを12〜128文字で入力してください。
                            </p>

                            <form
                                onSubmit={handleSubmit}
                                noValidate
                                className="mt-8 space-y-5"
                            >
                                <div>
                                    <label
                                        htmlFor="password"
                                        className="mb-2 block text-sm font-medium"
                                    >
                                        新しいパスワード
                                    </label>

                                    <div className="relative">
                                        <input
                                            id="password"
                                            name="password"
                                            type={showPassword ? "text" : "password"}
                                            autoComplete="new-password"
                                            required
                                            minLength={12}
                                            maxLength={128}
                                            value={password}
                                            disabled={isSubmitting}
                                            onChange={(event) => {
                                                setPassword(event.target.value);
                                                setPasswordError("");
                                                setFormError("");
                                            }}
                                            aria-invalid={Boolean(passwordError)}
                                            aria-describedby={
                                                passwordError ? "password-error" : undefined
                                            }
                                            className="w-full rounded-lg border border-stone-300 bg-transparent px-3 py-3 pr-16 outline-none focus:border-amber-700 dark:border-stone-700"
                                        />

                                        <button
                                            type="button"
                                            disabled={isSubmitting}
                                            onClick={() => setShowPassword((prev) => !prev)}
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

                                    {passwordError && (
                                        <p
                                            id="password-error"
                                            role="alert"
                                            className="mt-1 text-sm text-red-600"
                                        >
                                            {passwordError}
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
                                        ? "変更中..."
                                        : "パスワードを変更する"}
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

export default function ResetPasswordPage() {
    return (
        <Suspense fallback={
                      <main className="flex min-h-screen items-center justify-center">
                          リンクを確認しています...
                      </main>
                  }>
            <ResetPasswordForm />
        </Suspense>
    );
}
