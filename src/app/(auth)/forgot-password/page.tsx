"use client";

import { Field } from "@base-ui/react/field";
import { useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldError } from "@/components/ui/field-error";
import { InlineNotice } from "@/components/ui/inline-notice";
import { Input } from "@/components/ui/input";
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
                    setFormError("短時間に操作が集中しました。時間をおいてお試しください。");
                } else {
                    setFormError("申請を受け付けられませんでした。時間をおいてお試しください。");
                }
                return;
            }

            setSuccess(true);
        } catch {
            setFormError("通信エラーが発生しました。もう一度お試しください。");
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
                {success ? (
                    <div role="status" className="space-y-5 text-center">
                        <h1 className="text-2xl font-semibold">メールをご確認ください</h1>

                        <p className="text-sm leading-7 text-muted-foreground">
                            再設定メールの申請を受け付けました。
                            登録されているメールアドレスの場合、再設定用のリンクをお送りします。
                            メールが届かない場合は迷惑メールフォルダを確認し、
                            時間をおいて再申請してください。
                        </p>
                        <Button
                            variant="ghost"
                            type="button"
                            onClick={() => {
                                setEmail("");
                                setEmailError("");
                                setFormError("");
                                setSuccess(false);
                            }}
                            className="w-full whitespace-normal text-primary underline"
                        >
                            別のメールアドレスで申請する・再申請する
                        </Button>
                    </div>
                ) : (
                    <>
                        <h1 className="text-center text-2xl font-semibold">パスワードの再設定</h1>

                        <p className="text-center text-sm leading-7 text-muted-foreground">
                            登録したメールアドレスを入力してください。
                            パスワード再設定用のリンクをお送りします。
                        </p>

                        <form onSubmit={handleSubmit} noValidate className="space-y-5">
                            <Field.Root invalid={Boolean(emailError)}>
                                <Field.Label className="mb-2 block text-sm font-medium">
                                    メールアドレス
                                </Field.Label>

                                <Input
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
                                />

                                {emailError && (
                                    <FieldError match role="alert">
                                        {emailError}
                                    </FieldError>
                                )}
                            </Field.Root>

                            {formError && (
                                <InlineNotice
                                    compact
                                    role="alert"
                                    variant="error"
                                    heading={formError}
                                />
                            )}

                            <Button
                                type="submit"
                                className="w-full"
                                loading={isSubmitting}
                                loadingLabel="送信中..."
                            >
                                再設定メールを送信する
                            </Button>
                        </form>
                    </>
                )}

                <div className="text-center text-sm">
                    <Link href="/login" className="text-primary underline">
                        ログイン画面へ戻る
                    </Link>
                </div>
            </Card>
        </div>
    );
}
