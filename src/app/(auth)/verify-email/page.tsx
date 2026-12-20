"use client";

import { Field } from "@base-ui/react/field";
import { useEffect, useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldError } from "@/components/ui/field-error";
import { InlineNotice } from "@/components/ui/inline-notice";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

type ResendStatus = "idle" | "accepted" | "invalid-email" | "rate-limit" | "error";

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
        <div className="w-full max-w-md">
            <div className="mb-8 text-center">
                <Link href="/" className="text-3xl font-semibold">
                    Koyori
                </Link>
                <p className="mt-2 text-sm text-muted-foreground">
                    あなたの一冊が、誰かの次の一冊に。
                </p>
            </div>

            <Card className="gap-5">
                <h1 className="text-center text-2xl font-semibold">メールをご確認ください</h1>

                <p className="text-sm leading-7 text-muted-foreground">
                    新規登録後は、認証メールに記載されたリンクから
                    メールアドレスを認証してください。
                    メールが届いていない場合は、以下から再送できます。
                </p>

                <p className="text-sm leading-7 text-muted-foreground">
                    メールが届かない場合は、迷惑メールフォルダもご確認ください。
                </p>

                <form onSubmit={handleResend} noValidate className="space-y-4">
                    <Field.Root invalid={status === "invalid-email"}>
                        <Field.Label className="mb-2 block text-sm font-medium">
                            送信先メールアドレス
                        </Field.Label>

                        <Input
                            ref={emailRef}
                            id="email"
                            name="email"
                            type="email"
                            autoComplete="email"
                            required
                            disabled={isSubmitting}
                            onChange={() => setStatus("idle")}
                            placeholder="you@example.com"
                        />
                        {status === "invalid-email" && (
                            <FieldError match role="alert">
                                正しいメールアドレスを入力してください。
                            </FieldError>
                        )}
                    </Field.Root>

                    {status === "accepted" && (
                        <InlineNotice
                            role="status"
                            variant="success"
                            heading="再送リクエストを受け付けました。"
                        >
                            対象のアカウントがある場合は、認証メールが送信されます。
                        </InlineNotice>
                    )}
                    {(status === "rate-limit" || status === "error") && (
                        <InlineNotice
                            compact
                            role="alert"
                            variant="error"
                            heading={
                                status === "rate-limit"
                                    ? "送信回数の上限に達しました。時間をおいてお試しください。"
                                    : "再送処理に失敗しました。時間をおいてお試しください。"
                            }
                        />
                    )}

                    <Button
                        type="submit"
                        className="w-full"
                        loading={isSubmitting}
                        loadingLabel="送信中..."
                    >
                        認証メールを再送する
                    </Button>
                </form>

                <div className="text-center">
                    <Link href="/login" className="text-sm font-medium text-primary underline">
                        ログイン画面へ戻る
                    </Link>
                </div>
            </Card>
        </div>
    );
}
