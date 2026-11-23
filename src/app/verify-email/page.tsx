"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { z } from "zod";

import { authClient } from "@/lib/auth-client";

type ResendStatus =
    | "idle"
    | "accepted"
    | "invalid-email"
    | "rate-limit"
    | "error";

export default function VerifyEmailPage() {
    const emailRef = useRef<HTMLInputElement>(null);
    const submittingRef = useRef(false);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [status, setStatus] = useState<ResendStatus>("idle");

    useEffect(() => {
        const storedEmail = sessionStorage.getItem("koyori:signup-email");

        if (storedEmail && emailRef.current) {
            emailRef.current.value = storedEmail;
        }
    }, []);

    async function handleResend(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        if (submittingRef.current) return;

        const formData = new FormData(event.currentTarget);
        const email = String(formData.get("email") ?? "").trim();

        if (!z.email().safeParse(email).success) {
            setStatus("invalid-email");
            return;
        }

        submittingRef.current = true;
        setIsSubmitting(true);
        setStatus("idle");

        try {
            const { error } = await authClient.sendVerificationEmail({
                email,
                callbackURL: "/verify-email/success",
            });

            if (error) {
                setStatus(error.status === 429 ? "rate-limit" : "error");
                return;
            }

            setStatus("accepted");
        } catch {
            setStatus("error");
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
                    <h1 className="text-center text-2xl font-semibold">
                        メールをご確認ください
                    </h1>

                    <p className="mt-4 text-sm leading-7 text-stone-600 dark:text-stone-400">
                        新規登録後は、認証メールに記載されたリンクから
                        メールアドレスを認証してください。
                        メールが届いていない場合は、以下から再送できます。
                    </p>

                    <p className="mt-4 text-sm leading-7 text-stone-600 dark:text-stone-400">
                        メールが届かない場合は、迷惑メールフォルダも
                        ご確認ください。
                    </p>

                    <form onSubmit={handleResend} noValidate className="mt-8 space-y-4">
                        <div>
                            <label
                                htmlFor="email"
                                className="mb-2 block text-sm font-medium"
                            >
                                送信先メールアドレス
                            </label>

                            <input
                                ref={emailRef}
                                id="email"
                                name="email"
                                type="email"
                                autoComplete="email"
                                required
                                disabled={isSubmitting}
                                onChange={() => setStatus("idle")}
                                placeholder="you@example.com"
                                className="w-full rounded-lg border border-stone-300 bg-transparent px-3 py-3 outline-none focus:border-amber-700 dark:border-stone-700"
                            />
                        </div>

                        {status !== "idle" && (
                            <p role="status" className="text-sm leading-6">
                                {status === "accepted" &&
                                    "再送リクエストを受け付けました。対象のアカウントがある場合は、認証メールが送信されます。"}

                                {status === "invalid-email" &&
                                    "正しいメールアドレスを入力してください。"}

                                {status === "rate-limit" &&
                                    "送信回数の上限に達しました。時間をおいてお試しください。"}

                                {status === "error" &&
                                    "再送処理に失敗しました。時間をおいてお試しください。"}
                            </p>
                        )}

                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="w-full rounded-lg bg-amber-900 px-4 py-3 font-medium text-white hover:bg-amber-950 disabled:opacity-50"
                        >
                            {isSubmitting ? "送信中..." : "認証メールを再送する"}
                        </button>
                    </form>

                    <div className="mt-6 text-center">
                        <Link
                            href="/login"
                            className="text-sm font-medium text-amber-800 underline dark:text-amber-400"
                        >
                            ログイン画面へ戻る
                        </Link>
                    </div>
                </div>
            </div>
        </main>
    );
}