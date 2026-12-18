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
import { PasswordInput } from "@/components/ui/password-input";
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
                email: fieldErrors.email ? "メールアドレスの形式が正しくありません" : undefined,
                password: fieldErrors.password ? "パスワードを入力してください" : undefined,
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
                        form: "サーバーに接続できませんでした。時間をおいてお試しください。",
                    });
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
        <div className="w-full max-w-md">
            <div className="mb-8 text-center">
                <Link href="/" className="text-3xl font-semibold">
                    Koyori
                </Link>
                <p className="mt-2 text-sm text-muted-foreground">
                    あなたの一冊が、誰かの次の一冊に。
                </p>
            </div>

            <Card className="gap-6">
                <h1 className="text-center text-2xl font-semibold">ログイン</h1>

                <form onSubmit={handleSubmit} noValidate className="space-y-5">
                    <Field.Root invalid={Boolean(errors.email)}>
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
                            disabled={isSubmitting || success}
                            onChange={(event) => {
                                setEmail(event.target.value);
                                setErrors({});
                                setEmailUnverified(false);
                            }}
                        />
                        {errors.email && (
                            <FieldError match role="alert">
                                {errors.email}
                            </FieldError>
                        )}
                    </Field.Root>

                    <Field.Root invalid={Boolean(errors.password)}>
                        <Field.Label className="mb-2 block text-sm font-medium">
                            パスワード
                        </Field.Label>
                        <PasswordInput
                            id="password"
                            name="password"
                            autoComplete="current-password"
                            required
                            value={password}
                            disabled={isSubmitting || success}
                            onChange={(event) => {
                                setPassword(event.target.value);
                                setErrors({});
                                setEmailUnverified(false);
                            }}
                        />
                        {errors.password && (
                            <FieldError match role="alert">
                                {errors.password}
                            </FieldError>
                        )}
                    </Field.Root>

                    {errors.form && (
                        <InlineNotice
                            compact={!emailUnverified}
                            role="alert"
                            variant="error"
                            heading={errors.form}
                        >
                            {emailUnverified && (
                                <Link href="/verify-email" className="inline-block underline">
                                    認証メールを再送する
                                </Link>
                            )}
                        </InlineNotice>
                    )}

                    {success && (
                        <InlineNotice
                            role="status"
                            variant="success"
                            heading="ログインに成功しました。画面を移動しています。"
                        />
                    )}

                    <Button
                        type="submit"
                        className="w-full"
                        disabled={success}
                        loading={isSubmitting}
                        loadingLabel="ログイン中..."
                    >
                        ログイン
                    </Button>
                </form>

                <div className="space-y-4 text-center text-sm">
                    <Link href="/forgot-password" className="block text-primary underline">
                        パスワードをお忘れですか？
                    </Link>

                    <p className="text-muted-foreground">
                        アカウントをお持ちでない方は{" "}
                        <Link href="/signup" className="font-medium underline">
                            新規登録
                        </Link>
                    </p>
                </div>
            </Card>
        </div>
    );
}
