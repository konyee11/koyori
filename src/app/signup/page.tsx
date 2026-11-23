"use client";

import { useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";

import { authClient } from "@/lib/auth-client";
import { usernameSchema } from "@/features/auth/schemas/username";

const signupSchema = z.object({
    name: usernameSchema,
    email: z.email(),
    password: z.string().min(12).max(128),
});

type FormErrors = {
    name?: string;
    email?: string;
    password?: string;
    form?: string;
};

export default function SignupPage() {
    const router = useRouter();

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    const [showPassword, setShowPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errors, setErrors] = useState<FormErrors>({});

    const submittingRef = useRef(false);

    async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        if (submittingRef.current) return;

        const result = signupSchema.safeParse({
            name,
            email: email.trim(),
            password,
        });

        if (!result.success) {
            const fieldErrors = z.flattenError(result.error).fieldErrors;

            setErrors({
                name: fieldErrors.name?.[0],
                email: fieldErrors.email ? "メールアドレスの形式が正しくありません" : undefined,
                password: fieldErrors.password
                    ? "パスワードは12〜128文字で入力してください"
                    : undefined,
            });

            return;
        }

        submittingRef.current = true;
        setIsSubmitting(true);
        setErrors({});

        try {
            const { error } = await authClient.signUp.email({
                name: result.data.name,
                email: result.data.email,
                password: result.data.password,
                callbackURL: "/verify-email/success",
            });

            if (error) {
                setErrors({
                    form:
                        error.status === 429
                            ? "操作回数が上限に達しました。時間をおいて再度お試しください。"
                            : "登録を完了できませんでした。入力内容を確認してください。",
                });
                return;
            }

            // 登録後の案内画面で送信先を表示するために保存する。
            // 認証トークンやパスワードは保存しない。
            try {
                sessionStorage.setItem("koyori:signup-email", result.data.email);
            } catch {
                // ストレージが利用できなくても登録処理は成功している。
            }

            router.push("/verify-email");
        } catch {
            setErrors({
                form: "通信エラーが発生しました。登録状況を確認してください。",
            });
        } finally {
            submittingRef.current = false;
            setIsSubmitting(false);
        }
    }

    return (
        <main className="flex min-h-screen items-center justify-center bg-stone-50 px-4 py-12 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
            <div className="w-full max-w-md">
                <div className="mb-8 text-center">
                    <Link href="/" className="text-3xl font-semibold tracking-wide">
                        Koyori
                    </Link>
                    <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
                        本と人を、言葉で結ぶ。
                    </p>
                </div>

                <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm dark:border-stone-800 dark:bg-stone-900">
                    <h1 className="text-center text-2xl font-semibold">新規登録</h1>

                    <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
                        <div>
                            <label htmlFor="name" className="mb-2 block text-sm font-medium">
                                ユーザー名
                            </label>
                            <input
                                id="name"
                                name="name"
                                type="text"
                                autoComplete="nickname"
                                required
                                value={name}
                                onChange={(event) => {
                                    setName(event.target.value);
                                    setErrors((prev) => ({ ...prev, name: undefined }));
                                }}
                                aria-invalid={Boolean(errors.name)}
                                aria-describedby={errors.name ? "name-error" : undefined}
                                disabled={isSubmitting}
                                className="w-full rounded-lg border border-stone-300 bg-transparent px-3 py-3 outline-none focus:border-amber-700 dark:border-stone-700"
                                placeholder="2〜30文字"
                            />
                            {errors.name && (
                                <p
                                    id="name-error"
                                    role="alert"
                                    className="mt-1 text-sm text-red-600"
                                >
                                    {errors.name}
                                </p>
                            )}
                        </div>

                        <div>
                            <label htmlFor="email" className="mb-2 block text-sm font-medium">
                                メールアドレス
                            </label>
                            <input
                                id="email"
                                name="email"
                                type="email"
                                autoComplete="email"
                                required
                                value={email}
                                onChange={(event) => {
                                    setEmail(event.target.value);
                                    setErrors((prev) => ({ ...prev, email: undefined }));
                                }}
                                aria-invalid={Boolean(errors.email)}
                                aria-describedby={errors.email ? "email-error" : undefined}
                                disabled={isSubmitting}
                                className="w-full rounded-lg border border-stone-300 bg-transparent px-3 py-3 outline-none focus:border-amber-700 dark:border-stone-700"
                                placeholder="you@example.com"
                            />
                            {errors.email && (
                                <p
                                    id="email-error"
                                    role="alert"
                                    className="mt-1 text-sm text-red-600"
                                >
                                    {errors.email}
                                </p>
                            )}
                        </div>

                        <div>
                            <label htmlFor="password" className="mb-2 block text-sm font-medium">
                                パスワード
                            </label>
                            <div className="relative">
                                <input
                                    id="password"
                                    name="password"
                                    type={showPassword ? "text" : "password"}
                                    autoComplete="new-password"
                                    required
                                    value={password}
                                    onChange={(event) => {
                                        setPassword(event.target.value);
                                        setErrors((prev) => ({
                                            ...prev,
                                            password: undefined,
                                        }));
                                    }}
                                    aria-invalid={Boolean(errors.password)}
                                    aria-describedby={
                                        errors.password ? "password-error" : undefined
                                    }
                                    disabled={isSubmitting}
                                    className="w-full rounded-lg border border-stone-300 bg-transparent px-3 py-3 pr-16 outline-none focus:border-amber-700 dark:border-stone-700"
                                    placeholder="12〜128文字"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((prev) => !prev)}
                                    disabled={isSubmitting}
                                    aria-label={
                                        showPassword
                                            ? "パスワードを非表示にする"
                                            : "パスワードを表示する"
                                    }
                                    className="absolute inset-y-0 right-3 text-sm text-stone-600 hover:underline dark:text-stone-400"
                                >
                                    {showPassword ? "非表示" : "表示"}
                                </button>
                            </div>
                            {errors.password && (
                                <p
                                    id="password-error"
                                    role="alert"
                                    className="mt-1 text-sm text-red-600"
                                >
                                    {errors.password}
                                </p>
                            )}
                        </div>

                        {errors.form && (
                            <p role="alert" className="text-sm text-red-600">
                                {errors.form}
                            </p>
                        )}

                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="w-full rounded-lg bg-amber-900 px-4 py-3 font-medium text-white hover:bg-amber-950 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {isSubmitting ? "登録中..." : "新規登録する"}
                        </button>
                    </form>

                    <p className="mt-6 text-center text-sm text-stone-600 dark:text-stone-400">
                        すでにアカウントをお持ちですか？{" "}
                        <Link href="/login" className="font-medium underline">
                            ログイン
                        </Link>
                    </p>
                </div>
            </div>
        </main>
    );
}
