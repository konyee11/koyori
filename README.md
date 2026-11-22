
# Koyori（紙縒り）

**本と人を、言葉で結ぶ。**

Koyoriは、読了した本を手紙で推薦し、新しい読者との出会いを生み出すWebアプリケーションです。

手紙を受け取った人は、本を読み終えた後に感想を届けたり、次の読者へ新たな推薦の手紙を書いたりできます。

手紙を通じて読書体験が連鎖していくことを目指しています。

## 開発状況

開発中（MVP制作段階）

現在はNext.jsの初期構築が完了した段階です。

## 技術スタック

### 導入済み

- Next.js（App Router）
- React
- TypeScript
- Tailwind CSS
- pnpm
- ESLint

### 導入予定

- shadcn/ui
- PostgreSQL / Drizzle ORM
- Better Auth
- Zod
- Resend
- Cloudflare R2
- Vitest / React Testing Library / Playwright
- GitHub Actions
- Vercel / Neon

## ローカル開発

### 前提環境

- Node.js 24
- pnpm 12

### セットアップ

リポジトリをクローンします。

```bash
git clone https://github.com/konyee11/koyori.git
cd koyori
```

依存パッケージをインストールします。

```bash
pnpm install
```

開発サーバーを起動します。

```bash
pnpm dev
```

ブラウザで http://localhost:3000 を開きます。

### コードの検査

ESLint：

```bash
pnpm lint
```

TypeScript：

```bash
pnpm exec tsc --noEmit
```

## ライセンス

未定
