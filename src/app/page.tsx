
export default function Home() {
  return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center">
        <h1 className="text-4xl font-bold">
          Koyori
        </h1>

        <p className="text-xl text-zinc-600 dark:text-zinc-300">
          本と人を、言葉で結ぶ。
        </p>

        <p className="max-w-md text-zinc-600 dark:text-zinc-300">
          読み終えた本を手紙で薦め、
          新しい読者へとつなぐサービスです。
        </p>
      </main>
  );
}
