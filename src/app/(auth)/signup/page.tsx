"use client";

import { Field } from "@base-ui/react/field";
import { useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldError } from "@/components/ui/field-error";
import { InlineNotice } from "@/components/ui/inline-notice";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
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

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [success, setSuccess] = useState(false);
    const [errors, setErrors] = useState<FormErrors>({});

    const submittingRef = useRef(false);

    async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        if (submittingRef.current || success) return;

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
        } catch {
            setErrors({
                form: "通信エラーが発生しました。登録状況を確認してください。",
            });
            return;
        } finally {
            submittingRef.current = false;
            setIsSubmitting(false);
        }

        setSuccess(true);
        setPassword("");

        // 登録後の案内画面で送信先を表示するために保存する。
        // 認証トークンやパスワードは保存しない。
        try {
            sessionStorage.setItem("koyori:signup-email", result.data.email);
        } catch {
            // ストレージが利用できなくても登録処理は成功している。
        }

        try {
            router.push("/verify-email");
        } catch {
            // 登録は成功済み。自動遷移できない場合は案内内のリンクから進める。
        }
    }

    return (
        <div className="w-full max-w-md">
            <div className="mb-8 text-center">
                <Link href="/" className="text-3xl font-semibold tracking-wide">
                    Koyori
                </Link>
                <p className="mt-2 text-sm text-muted-foreground">
                    あなたの一冊が、誰かの次の一冊に。
                </p>
            </div>

            <Card className="gap-6">
                <h1 className="text-center text-2xl font-semibold">新規登録</h1>

                <form onSubmit={handleSubmit} noValidate className="space-y-5">
                    <Field.Root invalid={Boolean(errors.name)}>
                        <Field.Label className="mb-2 block text-sm font-medium">
                            ユーザー名
                        </Field.Label>
                        <Input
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
                            disabled={isSubmitting || success}
                            placeholder="2〜30文字"
                        />
                        {errors.name && (
                            <FieldError match role="alert">
                                {errors.name}
                            </FieldError>
                        )}
                    </Field.Root>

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
                            onChange={(event) => {
                                setEmail(event.target.value);
                                setErrors((prev) => ({ ...prev, email: undefined }));
                            }}
                            disabled={isSubmitting || success}
                            placeholder="you@example.com"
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
                            disabled={isSubmitting || success}
                            placeholder="12〜128文字"
                        />
                        {errors.password && (
                            <FieldError match role="alert">
                                {errors.password}
                            </FieldError>
                        )}
                    </Field.Root>

                    {errors.form && (
                        <InlineNotice compact role="alert" variant="error" heading={errors.form} />
                    )}

                    {success && (
                        <InlineNotice
                            role="status"
                            variant="success"
                            heading="登録を受け付けました。"
                        >
                            自動で移動しない場合は、
                            <a href="/verify-email" className="underline">
                                メール認証の案内画面
                            </a>
                            へお進みください。
                        </InlineNotice>
                    )}

                    <Button
                        type="submit"
                        className="w-full"
                        disabled={success}
                        loading={isSubmitting}
                        loadingLabel="登録中..."
                    >
                        新規登録する
                    </Button>
                </form>

                <p className="text-center text-sm text-muted-foreground">
                    すでにアカウントをお持ちですか？{" "}
                    <Link href="/login" className="font-medium underline">
                        ログイン
                    </Link>
                </p>
            </Card>
        </div>
    );
}
