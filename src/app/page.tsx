import Link from "next/link";

export default function Home() {
    return (
        <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-6 py-12 text-center text-foreground">
            <h1 className="font-brand text-4xl">Koyori</h1>

            <p className="font-heading text-xl font-medium">あなたの一冊が、誰かの次の一冊に。</p>

            <p className="max-w-md text-muted-foreground">
                手紙を通じて、新しい本と出会う読書サービス
            </p>

            <div className="flex flex-wrap items-center justify-center gap-4">
                <Link
                    href="/signup"
                    className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-6 font-bold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                >
                    はじめる
                </Link>

                <Link
                    href="/login"
                    className="inline-flex min-h-11 items-center justify-center rounded-md px-6 text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                >
                    ログイン
                </Link>
            </div>

            <a
                href="/third-party-notices.txt"
                className="text-(length:--text-small) leading-(--leading-label) text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
                オープンソースライセンス
            </a>
        </main>
    );
}
