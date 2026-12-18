"use client";

import { Field } from "@base-ui/react/field";
import { Suspense, useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldError } from "@/components/ui/field-error";
import { InlineNotice } from "@/components/ui/inline-notice";
import { PasswordInput } from "@/components/ui/password-input";
import { authClient } from "@/lib/auth-client";

const resetPasswordSchema = z.object({
    password: z.string().min(12).max(128),
});

function ResetPasswordForm() {
    const searchParams = useSearchParams();
    const token = searchParams.get("token");
    const hasLinkError = searchParams.has("error");

    const [password, setPassword] = useState("");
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
                    setFormError("操作回数が上限に達しました。時間をおいてお試しください。");
                } else if (error.code === "INVALID_TOKEN") {
                    setInvalidToken(true);
                    setPassword("");
                } else {
                    setFormError("パスワードを変更できませんでした。もう一度お試しください。");
                }
                return;
            }

            setPassword("");
            window.location.replace("/reset-password/success");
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
                {linkInvalid ? (
                    <div className="space-y-5 text-center">
                        <h1 className="text-2xl font-semibold">リンクを利用できません</h1>

                        <p role="alert" className="text-sm leading-7 text-muted-foreground">
                            この再設定リンクは利用できません。
                            有効期限切れ、または使用済みの可能性があります。
                        </p>

                        <Button
                            nativeButton={false}
                            role="link"
                            render={<Link href="/forgot-password" />}
                            className="w-full"
                        >
                            再設定メールを申請する
                        </Button>
                    </div>
                ) : (
                    <>
                        <h1 className="text-center text-2xl font-semibold">
                            新しいパスワードの設定
                        </h1>

                        <p className="text-center text-sm text-muted-foreground">
                            新しいパスワードを12〜128文字で入力してください。
                        </p>

                        <form onSubmit={handleSubmit} noValidate className="space-y-5">
                            <Field.Root invalid={Boolean(passwordError)}>
                                <Field.Label className="mb-2 block text-sm font-medium">
                                    新しいパスワード
                                </Field.Label>

                                <PasswordInput
                                    id="password"
                                    name="password"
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
                                />

                                {passwordError && (
                                    <FieldError match role="alert">
                                        {passwordError}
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
                                loadingLabel="変更中..."
                            >
                                パスワードを変更する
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

export default function ResetPasswordPage() {
    return (
        <Suspense fallback={<div role="status">リンクを確認しています...</div>}>
            <ResetPasswordForm />
        </Suspense>
    );
}
