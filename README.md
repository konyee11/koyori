# Koyori（紙縒り）

**あなたの一冊が、誰かの次の一冊に。**

Koyoriは、手紙を通じて新しい本と出会う読書サービスです。読み終えた本を手紙で推薦し、受け取った人は読了後に送り主へ感想を届けたり、次の読者に推薦の手紙を書いたりできます。Webアプリを設計・実装・検証し、安全に公開することを目指す個人開発プロジェクトです。

## MVPの主要機能

- 書籍を検索して読書を記録し、読了した本を手紙で推薦する。
- ランダムに届く手紙をきっかけに本と出会い、読了後に推薦を次の読者へつなぐ。
- 送り主に非公開の感想を届ける。通知・プロフィール・ブロック・退会など、利用と交流を支える機能も含む。

## 開発状況

MVPを開発中です。認証（登録・メール認証・ログイン・ログアウト・パスワード再設定）、オンボーディングのSTEP 1スキップと進捗ゲート、Google Booksの書籍検索・詳細取得Service、Book／ReadingRecordのDB基盤を実装済みです。

STEP 1スキップとReadingRecordの制約には実PostgreSQLでの検証記録があります。書籍Serviceの単体テストは通信をモックしています。[PR #12](https://github.com/konyee11/koyori/pull/12)・[PR #22](https://github.com/konyee11/koyori/pull/22)・[PR #15](https://github.com/konyee11/koyori/pull/15)

VercelとNeonで保護付きPreview／Productionを構築し、Previewでビルド・認証・DB接続、Productionで認証・メール送信・環境分離を確認しました。一般公開はP15の品質判定とユーザーの最終承認後に行います。[運用手順](docs/development/operations.md)・[Issue #20](https://github.com/konyee11/koyori/issues/20)

Issue #19でshadcn/ui（Base UI）・Motion・Storybook・UIテストを導入しました。Button・DialogとMotionの代表例をアプリから独立して確認できます。正式なトークンと共通UIは[Issue #28](https://github.com/konyee11/koyori/issues/28)、AppShellなどは[Issue #29](https://github.com/konyee11/koyori/issues/29)で整備します。

書籍検索のHTTP入口・画面、読書記録の登録フロー、手紙の推薦・受信、感想などは今後実装します。推薦元付きReadingRecordに必要な複合外部キー2本は[Issue #21](https://github.com/konyee11/koyori/issues/21)で追加し、実DBで検証します。主要フローのE2Eと残る本番相当環境の検証も今後の工程です。[実装計画](docs/roadmap.md)

## 技術スタック

| 領域               | 導入済み                                                                                              | 導入予定                  |
| ------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------- |
| Web・UI            | Next.js 16（App Router）、React 19、TypeScript、Tailwind CSS 4、shadcn/ui（Base UI）、Motion          |                           |
| DB・認証・外部連携 | PostgreSQL 18（ローカル）、Drizzle ORM／Kit、pg、Better Auth、Zod、Google Books API、Resend連携コード | Cloudflare R2／CDN、sharp |
| 開発・品質         | pnpm、ESLint、Prettier、Vitest、Storybook、React Testing Library、GitHub Actions                      | Playwright                |
| 配備・監視         | Docker Compose（ローカルDB）、Vercel、Neon                                                            | Sentry                    |

## システム構成

Next.jsの単一アプリに画面・サーバー処理・機能別のServiceを配置するモジュラーモノリスです。サーバーはDrizzleとpgでPostgreSQLへ接続し、Better Authをアプリ内で動かします。下図は配備先や画像処理など、今後導入する構成を含む設計図です。[基本設計](docs/design/architecture.md)

![Koyoriのシステム構成（導入予定のサービスを含む）](docs/assets/02-01-system-architecture.svg)

## 技術的な工夫

- Google Booksから受け取った値をZodで検証し、検索結果・書籍詳細をアプリ内で扱う型に変換します。書誌項目の欠損や上流のエラーも単体テストで扱います。
- STEP 1スキップは、サーバー側でセッションを確認し、トランザクション内でユーザー行をロックして進捗を更新します。別コネクションによるロック待機を実PostgreSQLで検証します。
- ReadingRecordは一意制約・外部キー・CHECK制約を設け、ユーザー内での記録の重複や状態と読了日時の不整合をDBで防ぎます。

## テスト・品質保証

`main`へのPushとPRで、GitHub Actionsが型検査・Lint・フォーマット・単体テスト・UIテスト、専用PostgreSQL 18での結合テスト、Git履歴の秘密情報検査を実行します。一般公開は実DB・E2E・本番相当環境などの証拠を確認して判定します。[テスト方針と実行手順](docs/development/testing.md)・[公開品質ゲート](https://github.com/konyee11/koyori/issues/10)

## ローカル開発

### 前提環境

- [mise](https://mise.jdx.dev/installing-mise.html)。Node.jsは[mise.toml](mise.toml)で26.13.1、pnpmは[package.json](package.json)の `packageManager` で12.16.1に固定します。miseとCIが同じ指定元を参照します。
- DockerとDocker Compose（ローカルPostgreSQL用）。

### セットアップ

リポジトリへのアクセス権を持つ状態でクローンし、依存関係とローカル設定を準備します。

```bash
git clone https://github.com/konyee11/koyori.git
cd koyori
mise trust
mise install
mise ls --current
mise exec -- node --version
mise exec -- pnpm --version
mise exec -- pnpm install --frozen-lockfile
cp .env.example .env.local
```

`mise ls --current`で、Node.jsの指定元が`mise.toml`、pnpmの指定元が`package.json`であることを確認します。pnpmの読み取りはリポジトリのmise設定で有効にしています。以降のコマンドは[miseを有効にしたシェル](https://mise.jdx.dev/shell-setup.html)で実行します。シェル設定を使わない場合は、各`pnpm`コマンドの前に`mise exec --`を付けます。

`.env.local`にローカルDB用の`POSTGRES_PASSWORD`を設定し、同じパスワードを`DATABASE_URL`に指定します。接続先の形式は`postgresql://koyori:YOUR_LOCAL_PASSWORD@127.0.0.1:5432/koyori`です。URLの予約文字をパスワードに使う場合は接続URL内でパーセントエンコードします。

`BETTER_AUTH_SECRET`には`openssl rand -hex 32`などで生成した値を設定します。メール送信を使う場合は`RESEND_API_KEY`・`RESEND_FROM_EMAIL`に開発用の値を設定し、Google Booksと実通信する場合は`GOOGLE_BOOKS_API_KEY`を設定します。開発用の値を使い、秘密情報はGitに含めないでください。

**PostgreSQL 17から移行する場合：** PostgreSQL 18では専用の新規ボリューム `postgres18_data` を使用し、`/var/lib/postgresql` にマウントします。旧ボリューム `postgres_data` のデータは自動的には移行されません。旧環境で `pg_dump --format=custom` によるバックアップを取得してから切り替え、`pg_restore` による復元・データ整合性確認・実DB結合テストを実施してください。移行・復旧の確認が完了するまで旧ボリュームとバックアップを保持し、`docker compose down -v` は実行しないでください。

```bash
docker compose --env-file .env.local up -d db
```

PostgreSQLが起動し、`DATABASE_URL`の接続先がローカルの`koyori`であることを確認してから、既存のマイグレーションを適用します。

```bash
pnpm exec drizzle-kit migrate
pnpm dev
```

ブラウザで[ローカル開発サーバー](http://localhost:3000)を開きます。変更後は`pnpm typecheck`、`pnpm lint`、`pnpm format:check`、`pnpm test`、`pnpm test:ui`で確認できます。

### Storybook

`pnpm storybook`で起動し、[ローカルのStorybook](http://localhost:6006)で代表部品を確認できます。`pnpm build-storybook`で静的ファイルを生成します。代表Storiesは実DBや認証の秘密情報に依存しません。

### WebStormでのランタイム設定

1. リポジトリルートのターミナルで`mise which node`と`mise which pnpm`を実行し、実行ファイルのパスを確認します。
2. **Settings → Languages & Frameworks → JavaScript Runtime**で、プロジェクトのNode.jsランタイムに`mise which node`の出力を指定します。Package managerには**pnpm**を選び、実行ファイルに`mise which pnpm`の出力を指定します。
3. npmの実行構成では、ランタイムとパッケージマネージャーにプロジェクト設定を使います。`dev`を実行し、ローカル開発サーバーが起動することを確認します。固定版の更新後は、同じコマンドでパスを確認し直します。

## 設計・開発資料

- [設計資料の索引](docs/README.md)・[要件定義](docs/requirements.md)・[実装計画](docs/roadmap.md)
- [開発ワークフロー](docs/development/workflow.md)・[テスト方針](docs/development/testing.md)・[運用手順](docs/development/operations.md)・[AIエージェント向け指示](AGENTS.md)

## ライセンス

Koyoriの独自部分の著作権は著作権者に帰属し、すべての権利を留保します。本リポジトリを通じた一般的な再利用許諾は付与しません。第三者のライブラリ・素材にはそれぞれのライセンスが適用されます。

テンプレート由来のコード・素材、UIライブラリと取り込みコードの出典・通知は[第三者ライセンス表示](THIRD_PARTY_NOTICES.md)に記載しています。`pnpm build`は原本をGit管理対象外の`public/third-party-notices.txt`にコピーしてからNext.jsをビルドします。生成した通知は`/third-party-notices.txt`で静的配信されます。
