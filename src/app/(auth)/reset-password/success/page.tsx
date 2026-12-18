import { CheckIcon } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function ResetPasswordSuccessPage() {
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
                <CheckIcon aria-hidden="true" className="mx-auto size-10 text-success" />

                <h1 className="text-2xl font-semibold">パスワードを変更しました</h1>

                <p className="text-sm leading-7 text-muted-foreground">
                    パスワードの変更が完了しました。新しいパスワードで再度ログインしてください。
                </p>

                <Button
                    nativeButton={false}
                    role="link"
                    render={<Link href="/login" />}
                    className="w-full"
                >
                    ログインする
                </Button>
            </Card>
        </div>
    );
}
