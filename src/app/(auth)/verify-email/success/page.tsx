import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const instant = false;

type PageProps = {
    searchParams: Promise<{
        error?: string | string[];
    }>;
};

export default async function VerifyEmailResultPage({ searchParams }: PageProps) {
    const params = await searchParams;
    const hasError = params.error !== undefined;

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

            <Card className="gap-5 text-center">
                {hasError ? (
                    <>
                        <h1 className="text-2xl font-semibold">認証できませんでした</h1>

                        <p className="text-sm leading-7 text-muted-foreground">
                            この認証リンクは利用できません。
                            リンクが無効、または有効期限が切れている可能性があります。
                        </p>

                        <Button
                            nativeButton={false}
                            role="link"
                            render={<Link href="/verify-email" />}
                            className="w-full"
                        >
                            認証メールを再送する
                        </Button>
                    </>
                ) : (
                    <>
                        <h1 className="text-2xl font-semibold">メール認証の確認</h1>

                        <p className="text-sm leading-7 text-muted-foreground">
                            認証メールのリンクからアクセスした方は、
                            ログインしてKoyoriをご利用ください。
                        </p>
                    </>
                )}

                <Link
                    href="/login"
                    className="inline-block text-sm font-medium text-primary underline"
                >
                    ログインする
                </Link>
            </Card>
        </div>
    );
}
