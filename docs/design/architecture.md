# 02｜基本設計 — Koyori（紙縒り）

> **正式資料**｜採用する技術、システム構成、実装上の責務・共通方針を定義する。
> **状態**：採用済みの基本設計方針を記載。2026-11-24に全14章・関連設計書・ADR・現行コードを照合し、本文を整理。実装時の具体化事項と未検証事項は第14章に示す。主要図解12点を整備済み。図解の表示確認と実装検証は別工程。
> **更新日**：2026-11-26
> **正本の分担**：業務仕様は[01_要件定義](../requirements.md)、物理DB・制約は[03_データベース設計](database.md)、画面操作は[04_画面設計](ui.md)、入出力・処理契約は[05_API設計](api/README.md)。採用理由と代替案はADRに記録する。

---

## 1. 設計の目的と原則

**コンセプト：あなたの一冊が、誰かの次の一冊に。** 読了本を手紙で推薦し、受取人が読書・感想・次世代への推薦につなげるWebアプリケーションを、安全に一般公開できるMVPとして実装する。

### 1.1 設計原則

| 原則                 | 方針                                                                               |
| -------------------- | ---------------------------------------------------------------------------------- |
| 安全性・整合性を優先 | 認証・認可、入力検証、DB制約、トランザクション、競合対策を確定仕様に従って実装する |
| MVPの完成・公開      | 個人開発に適した構成とし、必要のない独立サービスや先行抽象化を避ける               |
| 責務分離             | 画面と業務ルールを分離し、操作条件をサーバー側で保証する                           |
| 保守・テスト容易性   | 機能単位に変更できる構成とし、重要な業務ルールとDBの整合性を検証する               |
| 設計判断の説明可能性 | 重要な選定理由・代替案・トレードオフをADRに記録する                                |

設計の採用、コードへの実装、実DB・E2E検証、一般公開可能の判定は区別する。業務仕様は[01_要件定義](../requirements.md)を正本とする。機能ごとの詳細設計を必要な時点で具体化し、全資料の完成を実装開始の前提にしない。

---

## 2. 技術スタック

### 2.1 採用技術と責務

| 領域                  | 技術・方針                                          | 主な採用理由・責務                               | 留意点                                     |
| --------------------- | --------------------------------------------------- | ------------------------------------------------ | ------------------------------------------ |
| 全体構成              | Next.js単体のモジュラーモノリス                     | 単一アプリ内で機能ごとに責務を分離する           | 独立API・マイクロサービスをMVPに追加しない |
| Webアプリ             | Next.js App Router / React / TypeScript             | 画面・サーバー処理を一貫して型付きで開発する     | Server/Clientの境界を守る                  |
| サーバー入口          | Server Actions / Route Handlers                     | 画面からの更新とHTTP入口を用途別に実装する       | どちらも認証・認可・入力検証の対象         |
| 入力検証              | Zod                                                 | 実行時の外部入力検証と型の連携                   | TypeScriptの型だけで入力を信用しない       |
| UI                    | Tailwind CSS / shadcn/ui（Base UI）                 | レスポンシブ対応、必要な共通部品を選択して実装   | Issue #19でButton・Dialogを導入            |
| アニメーション        | Motion                                              | 共通UIとLP、独自の手紙演出で基盤を共有           | 代表例でReduced Motionを確認               |
| DB                    | PostgreSQL                                          | FK・UNIQUE・CHECK・Tx・行ロックで整合性を支える  | 具体的な競合対策を実DBで検証する           |
| ORM・マイグレーション | Drizzle ORM / Drizzle Kit                           | 型付きのSQLに近い操作とスキーマ管理              | 複雑なSQL・制約をORMに任せきりにしない     |
| DB接続                | node-postgres（`pg`） / `drizzle-orm/node-postgres` | 本番NeonとローカルPostgreSQLでコードを共通化する | Node.js Runtime、Pool・接続上限を実機検証  |
| 認証                  | Better Auth 1.7.28 / Drizzle Adapter 1.7.28         | メール認証・再設定・セッションを標準機能で扱う   | 完全固定、認可・退会は別途保証             |
| 書誌                  | Google Books API v1                                 | 検索・表示用の書誌取得元を統一する               | 利用条件・欠損・外部障害への対応           |
| メール                | Resend                                              | 認証・再設定メールの送信                         | ドメイン認証・送信失敗時の扱い             |
| 画像変換              | sharp                                               | サーバー側で入力検査・静止WebP変換を行う         | 固定版・Vercel実機での検証が必要           |
| 画像保存・配信        | Cloudflare R2 / Cloudflare CDN                      | S3互換ストレージと直接画像配信                   | 公開範囲・DBとの整合性・削除後処理         |
| アプリ配備            | Vercel                                              | Next.jsとの統合・Git連携・Preview                | 利用枠、アクセス制限、環境分離             |
| 本番DB                | Neon PostgreSQL                                     | マネージドPostgreSQLとプール接続                 | Txプーリングの制約・接続数・直接接続を検証 |
| エラー監視            | Sentry                                              | 公開前に例外監視を導入する                       | 機密情報・本文を送信しない                 |
| ログ                  | Vercel標準ログ                                      | サーバー実行状況を調査する                       | 保持期間・利用枠                           |
| CI/CD                 | GitHub Actions / Vercel Git連携                     | PR品質ゲート・検証環境への配備                   | CI成功と一般公開可能を区別                 |
| テスト                | Vitest / React Testing Library / Playwright（予定） | 単体・UI・E2Eと実PostgreSQL結合テスト            | 実行環境と範囲は第12.3節を参照             |
| 開発支援              | pnpm / ESLint / Prettier                            | 依存管理・静的検査・書式統一                     | ロックファイル、CIとローカルの整合性       |
| ローカル環境          | Mac上のNext.js / Docker Compose PostgreSQL          | アプリの開発体験とDBの再現性                     | 本番・検証・開発の秘密情報とデータを分離   |
| ドメイン              | 独自ドメイン                                        | 継続的に利用できる公開URL                        | 名称・DNS・取得先は未決定                  |

重要な設計判断：[001_アーキテクチャの選定](../adr/0001-architecture.md)・[002_認証基盤の選定](../adr/0002-authentication-platform.md)・[003_データベース接続方式](../adr/0003-database-connections.md)・[004_書誌情報の管理方式](../adr/0004-book-metadata.md)。その他の過去の比較は付録の旧版を参照する。StorybookはIssue #19で導入し、代表部品をアプリから独立して確認する。Figma・FigJamは設計ツールであり、アプリの実行時依存関係ではない。

現行のReactとReact DOMはともに19.3.1に固定する（[Issue #38](https://github.com/konyee11/koyori/issues/38)）。Next.jsは16.4.6を継続する。

### 2.2 実装との対応（2026-11-24時点）

以下は設計方針の変更ではなく、アプリのmainブランチを確認した時点の状況。具体的な依存バージョンは[package.json](https://github.com/konyee11/koyori/blob/cfb116f12b18f1c1ed04b3510ef5e25fff7bd73e/package.json)・[pnpm-lock.yaml](https://github.com/konyee11/koyori/blob/cfb116f12b18f1c1ed04b3510ef5e25fff7bd73e/pnpm-lock.yaml)を正本とする。

| 区分             | 確認結果                                                                                                                                                                                                                                                                    |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 基盤・依存導入   | Next.js 16.4.6、React 19.3.0、TypeScript、Tailwind CSS 4.3.3、pnpm 12.16.1、ESLint、Prettier、Zod、Vitest                                                                                                                                                                   |
| DB・認証         | `pg`、Drizzle ORM/Kit、Better Auth・Drizzle Adapter固定版、Resendの依存と関連コードが存在。監査時点のDocker ComposeはPostgreSQL 17。2026-12-02にPostgreSQL 18へ更新                                                                                                         |
| 書誌連携         | Google Booksの検索・詳細取得Serviceが存在（Issue #14完了）。HTTP入口・検索画面・読了登録とは区別                                                                                                                                                                            |
| CI               | 2026-11-24時点では型検査・Lint・フォーマット・単体テストをCIで実行し、実DB結合テストは別コマンドで実行していた。その後、[PR #31](https://github.com/konyee11/koyori/pull/31)でPostgreSQL 17結合テストとGitleaksによる秘密情報検査をCIへ追加した。現行構成は第13.1節を参照。 |
| 導入予定・未確認 | shadcn/ui、Storybook、React Testing Library、Playwright、sharp、R2連携、Sentryの導入はmainの構成で確認できない。Vercel・Neon・独自ドメインの実環境稼働はこの監査で未確認                                                                                                    |

**確認事項**：READMEはNode.js 24を前提とする一方、CIはNode.js 26を指定している。採用ランタイム・互換性・ローカル実環境を確認して統一する。ここではどちらかを無断で確定しない。READMEの導入済み／予定の記載も現状と差があるため、後続の開発基盤・運用監査で同期する。

---

## 3. システム構成

### 3.1 全体構成

アプリはVercel上のNext.js（Node.js Runtime）として動作し、サーバー側からNeon PostgreSQLと各外部サービスに接続する。プロフィール画像はCloudflareの画像用カスタムドメイン経由でブラウザへ直接配信する。認証はBetter AuthをNext.js内に組み込み、Resendでメールを送信する。

![システム全体構成図](../assets/02-01-system-architecture.svg)

内部ではServer Components・Server Actions／Route HandlersからService等を呼び、認証HTTP入口はBetter Authへ委譲する。ServiceとBetter AuthはDrizzle／pgを介してDBに接続する。Google Books・R2は機能側から連携し、認証メールはBetter Authの送信処理からResendへ委譲する。監視・ログはSentry・Vercel標準ログ、CI・デプロイはGitHub Actions・Vercel Git連携を使用する。

図は採用構成であり、全サービスが配備・稼働済みであることを示さない。Server Componentsからの初期読取は、内部のService／クエリを直接呼ぶことができ、Server ActionsやRoute Handlersを必ず経由する必要はない。外部連携の詳細は第9章、DB接続は第6.1節、CI/CDは第13章を参照する。AWSは将来の移行候補であり、現時点で採用済みの基盤ではない。

### 3.2 環境分離

![開発・検証・本番の環境分離](../assets/02-02-environment-isolation.svg)

| 環境         | アプリ・DB                                 | 方針                                                           |
| ------------ | ------------------------------------------ | -------------------------------------------------------------- |
| ローカル開発 | Mac上のNext.js / Docker Compose PostgreSQL | 開発用の設定・データを使用                                     |
| テスト       | Vitest等 / 専用PostgreSQL                  | 実DB制約・Tx・競合を検証。本番データを使わない                 |
| Preview      | Vercel Preview / Preview用Neon             | ProductionのDB・秘密情報と分離。アクセス制限を実機で検証       |
| Production   | Vercel / Neon / Cloudflare R2              | 一般公開前は保護された検証環境。品質判定を満たしてから一般公開 |

本番・Previewの構成は採用方針。実際のデプロイ保護・DB接続・外部サービス動作は導入時に確認する。早期デプロイと一般公開の区別は[06_実装計画](../roadmap.md)に従う。

---

## 4. アプリケーションアーキテクチャ

Next.js単体のモジュラーモノリスとする。機能単位に分離し、必要な機能にだけ適切なレイヤーを設ける。設計判断：[001_アーキテクチャの選定](../adr/0001-architecture.md)。

### 4.1 機能別構成

![モジュラーモノリスの内部構成](../assets/02-03-modular-monolith.svg)

| ディレクトリ                  | 責務                                         |
| ----------------------------- | -------------------------------------------- |
| `src/app/`                    | App Routerのページ・レイアウト・HTTP入口     |
| `src/features/auth/`          | アプリ固有の認証UI・入力検証・メール送信処理 |
| `src/features/onboarding/`    | 初回利用の進捗と操作                         |
| `src/features/books/`         | 書籍検索・書誌取得・外部応答の検証・正規化   |
| `src/features/profiles/`      | プロフィール・名刺（予定）                   |
| `src/features/letters/`       | 手紙の公開・削除（予定）                     |
| `src/features/deliveries/`    | 受信・開封・選択・配信履歴（予定）           |
| `src/features/reading/`       | 読書記録・推薦元（予定）                     |
| `src/features/feedback/`      | 感想（予定）                                 |
| `src/features/notifications/` | アプリ内通知（予定）                         |
| `src/features/blocks/`        | ブロック（予定）                             |
| `src/features/statistics/`    | 読者数・世代統計（予定）                     |
| `src/components/ui/`          | 共通UI部品（予定）                           |
| `src/db/`                     | PostgreSQL接続・Drizzleスキーマ              |
| `src/lib/`                    | アプリ共通の認証設定・クライアント等         |

上記は機能分割の方針であり、空フォルダを先に作成する指示ではない。実装に存在する配置は以下の通り。

```text
src/
├── app/                         # 現在はページを直接配置
│   ├── api/auth/[...all]/route.ts
│   ├── login/・signup/・verify-email/
│   ├── forgot-password/・reset-password/
│   ├── onboarding/
│   └── receive/
├── features/
│   ├── auth/                    # components・lib・schemas
│   ├── onboarding/              # actions・components・services
│   └── books/                   # services・schemas・types・normalizers
├── db/
│   ├── client.ts
│   ├── auth-schema.ts
│   └── schema.ts
└── lib/
    ├── auth.ts
    └── auth-client.ts
```

将来のルートグループや共通ディレクトリの分割は機能実装に合わせて行う。従来の配置例の `db/index.ts`・`lib/auth/` を新たに作る必要はない。現行コードを優先し、形式的な移動は行わない。

### 4.2 レイヤーの責務

![アプリケーションのレイヤー構成](../assets/02-04-application-layers.svg)

| 層                       | 担当                                                                  | 担当しないこと                                     |
| ------------------------ | --------------------------------------------------------------------- | -------------------------------------------------- |
| Client Components        | UI状態・イベント・入力の補助検証・ブラウザ内退避                      | 認可の最終判定、DBアクセス、秘密情報の利用         |
| Server Components        | サーバー側の画面描画・初期読取・アクセスの制御                        | 重要な業務更新、ブラウザ操作状態の管理             |
| Server Actions           | 画面の更新入口、認証・進捗・入力の検証、Service呼出し、UI向け応答     | 配信条件・日次制限などの業務ルール本体             |
| Route Handlers           | HTTP入口、HTTP契約・入力・権限の検証、Serviceや認証ライブラリへの委譲 | 全機能のREST API化、重要業務処理の無秩序な直接実装 |
| Service                  | 業務ルール、認可・状態確認、処理調整・Tx境界                          | 画面表示・HTTP固有の表現                           |
| DBアクセス関数 / Drizzle | SQL・永続化・検索・ロック                                             | 画面依存の制御                                     |
| PostgreSQL               | 制約・参照整合性・トランザクション                                    | すべての業務ルールの代替                           |

認証済みであるだけでは対象データへの操作権限を保証しない。Serviceには信頼できるサーバー側で確定した本人IDを渡す。操作の対象・所有権・業務状態はサーバーで再検証する。認可付き読取も適切な権限スコープで行う。

### 4.3 サービス層・機能間依存

- 複数機能にまたがる処理は操作の主体となる機能のServiceが調整する。他機能の必要な処理を関数として利用し、循環依存を避ける。
- Repositoryやインターフェースを全機能に強制しない。小規模なService内でDrizzleを利用することを許容し、複雑・再利用されるクエリのみ必要に応じて分離する。
- 同一Txに参加すべき処理は同じトランザクションコンテキストを共有する。外部API呼出しをDBロック保持中に行わない。
- サーバー専用のDB・認証・秘密情報を扱う処理はClient Componentへ取り込まない。ブラウザから呼べる入口は公開境界として扱う。

### 4.4 現行実装との対応

| 例             | 責務分担                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| STEP 1スキップ | [Action](https://github.com/konyee11/koyori/blob/cfb116f12b18f1c1ed04b3510ef5e25fff7bd73e/src/features/onboarding/actions/skip-step1.ts)がセッションから本人を取得し、[Service](https://github.com/konyee11/koyori/blob/cfb116f12b18f1c1ed04b3510ef5e25fff7bd73e/src/features/onboarding/services/skip-step1.ts)がTx・User行ロック・進捗検証・更新を担当する                                   |
| 書籍検索       | [search-books.ts](https://github.com/konyee11/koyori/blob/cfb116f12b18f1c1ed04b3510ef5e25fff7bd73e/src/features/books/services/search-books.ts)が外部応答を検証・重複排除・正規化し、[google-books-client.ts](https://github.com/konyee11/koyori/blob/cfb116f12b18f1c1ed04b3510ef5e25fff7bd73e/src/features/books/services/google-books-client.ts)がGoogleへの通信と通信エラーの分類を担当する |
| 認証           | [auth.ts](https://github.com/konyee11/koyori/blob/cfb116f12b18f1c1ed04b3510ef5e25fff7bd73e/src/lib/auth.ts)にBetter Auth設定を集約し、[認証Route Handler](https://github.com/konyee11/koyori/blob/cfb116f12b18f1c1ed04b3510ef5e25fff7bd73e/src/app/api/auth/%5B...all%5D/route.ts)が標準HTTP入口となる                                                                                         |
| 初期表示       | [receive/page.tsx](https://github.com/konyee11/koyori/blob/cfb116f12b18f1c1ed04b3510ef5e25fff7bd73e/src/app/receive/page.tsx)がセッションと進捗を確認し、許可されない場合にリダイレクトする。受信機能自体は未実装                                                                                                                                                                              |

現在のコードは機能別構成の初期段階。ページ内の単純な読取を直ちに全件Repository化する必要はない。認可や複数画面で再利用する進捗判定は機能実装に合わせて必要な範囲で整理する。

---

## 5. サーバー処理設計

### 5.1 画面からDBまでの処理経路

![読取・更新・HTTP連携の処理経路](../assets/02-05-request-flow.svg)

| 操作の種類         | 主な経路                                                                                        |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| 初期表示・一覧取得 | Server Component → Service／サーバー側クエリ → DB → 描画                                        |
| 画面からの更新     | Client Component／フォーム → Server Action → Service → DB（必要なTx）→ 結果を返す               |
| HTTP連携           | ブラウザ／外部サービス → Route Handler → Service／Better Auth → DBまたは外部サービス → HTTP応答 |

例えば「読んでみる」では、サーバーがセッション本人・受信履歴・選択可否・既存読書記録を確認し、必要なDB更新と通知条件を満たす場合の通知を一括で確定する。入力を画面で検証しただけでは操作を許可しない。

### 5.2 Server Actions・Route Handlers・Server Components

- **Server Actions**：手紙の公開・削除、受信要求、開封後の選択、読了登録、感想送信、名刺操作などの画面からの更新。未公開／未送信の入力退避はブラウザ内で完結する。
- **Server Components**：プロフィール、手紙・読書記録一覧などの初期データ取得。内部Service／クエリを直接利用できる。
- **Route Handlers**：Better Authの標準HTTP入口、外部Webhook等の必要なHTTP入口、書籍検索・詳細GET、プロフィール基本情報と任意画像の`POST /api/profile`（multipart）、通知一覧・未読件数のGET（第10.1節）。Google Booksの通信・正規化はBook Serviceへ委譲する。実際の入口・契約は各API設計に従う。
- **共通原則**：入口で認証・必要な進捗・入力を確認し、必要な認可と状態検証を副作用より前に行う。Serviceで状態依存条件をTx内に再検証する。公開・認証・オンボーディング・退会・書籍GET等の適用条件は個別契約に従う。

### 5.3 共通入出力・エラー処理

詳細の正本は[01_共通設計・作業整理](api/01-common-conventions.md)第3章。

| 項目                 | 方針                                                                                                                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 更新系Server Actions | `ActionResult<T>`。成功時は`success: true, data: T`、失敗時は`success: false, error: { code, message, fieldErrors? }`。結果データがない場合も`data: null`を返す |
| エラー               | 確定済みの9種類の`AppErrorCode`を使用する。SQL・スタック・秘密値・他人の情報を公開しない                                                                        |
| 認証・認可           | 通常更新はセッション→進捗→入力→対象の存在・アクセス範囲→操作資格→業務状態の応答優先順。例外は個別API契約に記す                                                  |
| 存在秘匿             | 非公開対象の不存在と権限不足は`NOT_FOUND`に統一。存在を開示してよい対象への禁止操作は`FORBIDDEN`                                                                |
| HTTP入口             | Route Handlerは個別のHTTPステータス・JSON契約を維持。Better Auth標準エンドポイントへ独自型を強制しない                                                          |
| DTO                  | 独自DTOはcamelCase。日時はUTCのISO 8601（末尾Z）、JST業務日付はYYYY-MM-DD。出版日の精度は捏造しない                                                             |
| 失敗・結果不明       | 想定内エラーは安全な結果を返す。通信断等で確定結果が不明な場合は成功と断定せず状態を再取得する                                                                  |

**実装照合事項**：現行のSTEP 1スキップActionはローカル型`SkipStep1Result`（成功時dataなし、失敗時messageのみ）を使用しており、正式な共通契約とは一致していない。これは設計変更ではなく実装差分。共通返却契約への整合を後続の機能実装・レビューで扱う。認証・進捗・DBロックの既存検証と利用者向け挙動は維持する。

---

## 6. データベース設計方針

### 6.1 接続方式

![PostgreSQLへの接続構成](../assets/02-06-database-connection.svg)

**採用**：本番Neon PostgreSQL／ローカルDocker Compose PostgreSQLの両方に対し、**`pg`の`Pool`と`drizzle-orm/node-postgres`を使う**。Next.jsのDBアクセス・Server Actions・業務Route Handler・Better AuthのDrizzle Adapterは、**必要なスキーマと接続を共有する単一のサーバー側DBモジュール**を利用する。個々の機能で別のNeon HTTP／WebSocket DBクライアントを無秩序に生成しない。

**本番とローカル**

- **本番／Preview**：Vercel **Node.js Runtime**のNext.jsからNeonの**Pooled connection string**（ホスト名の`-pooler`）へ、`pg.Pool`で接続する。NeonのPgBouncerは**トランザクション単位のプール**のため、`db.transaction(async tx => …)`の内部だけで同一コネクション・行ロック・SET LOCAL等のトランザクション状態を維持し、**セッション永続状態・セッション単位のアドバイザリロック等に依存しない**。DBの地理リージョンとVercel Functionリージョンはできるだけ近づける（具体リージョンは別途確認）。
- **ローカル／テスト**：Docker Compose PostgreSQLへの通常の`postgres://…@localhost:5432/…`接続。**同じ`src/db/client.ts`・Drizzle APIを使用**し、環境変数のURLだけを切り替える。ローカルでNeon専用WebSocketプロキシを構築しない。
- **マイグレーション**：Drizzle KitはCI／開発時の管理者専用操作とし、本番のアプリ実行コネクションとは分離する。Neonの**直接接続URL（`DATABASE_DIRECT_URL`候補）**を利用する設計とし、実際のDrizzle Kitの接続文字列・権限・TLS動作を導入時に検証する。環境変数に含まれるDB資格情報はGit・ログ・クライアントバンドルへ含めない。
- **ランタイム境界**：DBにアクセスするServer Actions／Route Handlers／Server ComponentsはNode.jsで実行。DBモジュールをClient Components・Edge Middleware・ブラウザへimportしない。必要なRoute Handlerでは`export const runtime = "nodejs"`を明示。Edge限定機能へ移行する場合のみDBドライバーを再検討する。
- **プール制御**：Node.jsプロセス単位の`pg.Pool`をモジュールで共有し、要求ごとに`new Pool()`を作らない。`max`、`idleTimeoutMillis`、`connectionTimeoutMillis`は、Vercelの同時実行・Neonの接続上限・ピーク時待機を計測して最終化する。現行の`src/db/client.ts`では`max: 5`、`idleTimeoutMillis: 10_000`、`connectionTimeoutMillis: 5_000`を設定している。本番／Previewの最終値は実測で判断し、無制限に作らない。接続エラー・タイムアウトでは失敗閉鎖し、退会処理を途中成功扱いしない。
- **分離**：試行枠予約を`db.transaction()`で短時間COMMITした後、パスワード再認証を行う。パスワードハッシュ計算、R2通信、メール送信を**行ロック保持中に行わない**。退会の削除TxはKoyoriが管理する（第8.7節）。Better Auth標準削除を同Txに参加させる方式ではない。`pg`の採用自体で退会全体の原子性を保証するものではない。

**検証項目（結果は実装・テスト記録で確認）**：①ローカルDockerとNeon pooled URLで`SELECT 1`、②`db.transaction()`で意図的な例外による全件ロールバック、③別接続での`FOR UPDATE`待ち・退会再認証の固定窓カウンター（6〜20並行要求）、④Neon PgBouncer経由のFK・CASCADE・SET LOCALとプール内の接続再利用、⑤Vercel Node.jsデプロイで接続数とタイムアウト・秘密情報非露出、⑥Better Auth 1.7.28 Drizzle Adapterと同一`db`インスタンスの互換性。**結果を確認するまで実動作保証済みとは記載しない**。

設計判断：[003_データベース接続方式](../adr/0003-database-connections.md)。接続コードはアプリの実装を正本とする。

### 6.2 データモデルと制約

`03_データベース設計.md` に既存の設計判断を記す。本節はその**要約**であり、ER図・制約・トランザクション等の正本は同文書とする。受信組の物理モデルは確定済み。

| 対象                   | 確定済みの方針                                                                                                                                                                                   | 主な理由・影響                                                                                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 業務エンティティ       | `User`、`Book`、`Letter`、`DeliveryBatch`、`ReceivedLetter`、`ReadingRecord`、`Feedback`、`Notification`、`ProfileBook`、`Block`、`DailyUsage` の**11種類**                                      | 受信組と履歴を別テーブルとして管理する                                                                                                                                                 |
| User・プロフィール     | Better Authの`user`に`name`・`image`・`bio`を集約する（`bio`は追加フィールド、**任意・最大200文字・改行可・未入力は`NULL`**）。独立`Profile`は設けず、心に残った本は`ProfileBook`で管理          | MVPで少数のプロフィール項目を扱うため、1対1テーブルと関連操作を削減する                                                                                                                |
| Better Auth            | 標準`user`を業務上のUserと兼用し、`session`・`account`・`verification`・`rateLimit`等の認証用テーブルは主要業務エンティティ数に含めない。固定版の生成スキーマと実DBを照合する                    | 認証基盤の既定スキーマとの重複や不整合を防ぐ                                                                                                                                           |
| 退会再認証の補助表     | `account_deletion_rate_limits`（user_id PK/FK CASCADE、window_started_at、attempt_count CHECK 1〜5）。主要業務11エンティティには含めない                                                         | Better Auth標準レート制限とは別に本人単位の固定窓試行枠を管理する。詳細はDB設計書・退会API第17.11〜17.15節                                                                             |
| 手紙の親子関係         | `Letter.parent_letter_id` と `generation` は**公開時のINSERTで確定**する。親を削除しても子孫の世代数は変更しない                                                                                 | 世代の連鎖を維持し、サーバー下書き状態を不要にする                                                                                                                                     |
| Letter詳細設計         | 宛名は**必須・最大50文字**、本文は**必須・1〜500文字・空白のみ不可**。Letterは公開済み／削除済みの2状態とし、`deleted_at`と各列のNULL可否をCHECKで整合させる。配信停止は削除と分離する           | 不正な入力・不完全な削除状態・重複公開を防止する。詳細はDB設計書                                                                                                                       |
| 公開済み手紙の削除     | `id`・`book_id`・`parent_letter_id`・`generation`・`deleted_at` を非公開の構造データとして保持し、投稿者への参照・宛名・本文を消去して新規配信を停止                                             | 他ユーザーの読書記録と子孫を残しつつ、削除した手紙の内容を露出させない                                                                                                                 |
| 配信履歴と読書記録     | `ReceivedLetter` と `ReadingRecord` を独立して管理する。同じ手紙の再配信を防ぎ、読書記録削除後も配信履歴を維持                                                                                   | 配信の重複防止と読書記録の再登録を両立する                                                                                                                                             |
| 心に残った本           | `ProfileBook` は本人の `ReadingRecord` を `(user_id, reading_record_id)` の複合外部キーで参照する。読了済みのみ・0〜10冊・表示順を管理し、読書記録削除時は名刺登録を削除                         | 名刺と読了記録の所有者整合性・削除整合性を維持する                                                                                                                                     |
| 日次の公開と受信組     | 手紙公開1日3通、受信組開始はJSTで1日最大1組、初回最大3通                                                                                                                                         | `DailyUsage`は公開枠、`DeliveryBatch`は受信組を管理する                                                                                                                                |
| 感想のブラウザ自動退避 | 未送信の本文はユーザー・読書記録ごとにブラウザ内へ一時退避し、送信時に初めてFeedbackをINSERTする。読書記録削除後も送信済みFeedbackは保持する                                                     | 手紙とUXを統一し、サーバー下書きの状態管理を削減する                                                                                                                                   |
| ReadingRecord詳細設計  | `id`、`user_id`、`book_id`、`source_letter_id`、`status`、`finished_at`の6カラム。`(user_id,book_id)`はUNIQUE。推薦元の手紙・同一書籍・本人の受信履歴との複合FKを採用                            | 再登録と削除を許容しながら、推薦元・書籍・受信者の整合性を維持する                                                                                                                     |
| Feedback詳細設計       | 8カラム（`opened_at TIMESTAMPTZ NULL DEFAULT NULL`を含む）。本文必須・最大1,000文字、送受信者は非NULLのUser FK（退会時CASCADE）。`reading_record_id`はUNIQUE・NULL許可。複合FKで推薦元一致を保証 | 初回開封時に受取人だけが`opened_at`を記録し、送信者へ開封状態を公開しない。読書記録削除では`reading_record_id`だけNULL化し送信済み感想を維持。列指定`ON DELETE SET NULL`は実DB検証対象 |
| Notification詳細設計   | 8カラム（`id`、受信者、発生元、書籍、種類、イベントキー、既読日時、作成日時）。受信者削除時CASCADE、発生元削除時SET NULL、Book削除時RESTRICT。3種のtype CHECKと受信者・イベントキーUNIQUE        | 退会者の情報を除去しつつ通知履歴を維持。`(recipient_user_id, created_at DESC)`の検索用複合インデックスを採用。送信時の整合性・通知の表示や元データの消失を検証                         |
| Block詳細設計          | 3カラム（`blocker_user_id`、`blocked_user_id`、`created_at`）。両ユーザーIDの複合主キー、自己ブロック禁止CHECK、両FKで退会時CASCADE                                                              | 余分なID・状態列は設けず、ブロック解除はDELETE、再ブロックは新規INSERT                                                                                                                 |

**実装・検証状況（2026-11-24）**：mainにはBookの3カラム・一意制約・空白拒否CHECK、Better AuthのUser・Account・Session・Verification・RateLimitと追加フィールドの定義、対応するマイグレーションが存在する。Account／SessionのUser参照CASCADEは生成SQLでも確認できる。2026-11-28の照合では、ReadingRecordの基盤も[PR #22](https://github.com/konyee11/koyori/pull/22)でmainに反映済み。推薦元の必須複合FK2本は[Issue #21](https://github.com/konyee11/koyori/issues/21)で追加・検証する。その他の業務テーブルの設計と実装状況はデータベース設計を参照する。実DBへの適用、制約の実動作、全業務フローの安全性は個別に検証する。

ReadingRecordのDB基盤は[Issue #16](https://github.com/konyee11/koyori/issues/16)の[PR #22](https://github.com/konyee11/koyori/pull/22)で実装済み。Letter・ReceivedLetterを参照する必須複合FK2本は、参照先テーブルの実装後に[Issue #21](https://github.com/konyee11/koyori/issues/21)で追加し、実DBで検証する。両方の追加と実DBでの検証が完了するまで、推薦元に非NULL値を書き込む業務処理を実装・公開しない。確定済みの制約は維持する。

設計判断：[006_プロフィール情報の管理方式](../adr/0006-profile-data.md)。物理構造の正本は[03_データベース設計](database.md)。未決定・未検証の詳細は第14章と各詳細設計書を参照する。

重点検証：ロック取得順・採番順・管理者停止／交換競合・読書記録再利用・推薦元再閲覧の権限・補償交換API試行制限・ブラウザ退避の複数タブ制御・認証スキーマの実DB適用・画像後処理・Feedbackの列指定SET NULL・各業務制約／集計SQL。通知の保持期間は公開前の決定事項。確定済みの物理カラム・インデックスを再び未決定とは扱わない。

### 6.3 トランザクション・排他制御・冪等性

![トランザクションと排他制御](../assets/02-07-transaction-locking.svg)

UIの連打防止だけでは複数タブ・複数端末・再送を制御できない。サーバー側で現在状態を検査し、同一Tx内の行ロック・UNIQUE・FK・CHECKを組み合わせる。

| 操作                         | 確定したロック順序・同期点                                                                                                          | 原子的に確定する処理                                        |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 受信組開始・開封・選択・交換 | 受信者UserをFOR UPDATE → 現在状態の再検証。配信時は候補LetterをFOR SHARE → 最新のBlock・候補状態を再確認                            | 受信組・選択・必要な読書記録／通知／配信履歴                |
| ブロック登録・解除           | ブロック者UserをFOR NO KEY UPDATE → 登録時は相手の在籍等を確認してINSERT、解除はDELETE                                              | Blockの変更。解除の0行DELETEも成功                          |
| 感想送信                     | 非ロック予備照会 → 送受信者UserをID文字列昇順で1行ずつFOR NO KEY UPDATE → ReadingRecord FOR UPDATE → Letter FOR UPDATE → 条件再検証 | Feedbackと通知条件を満たす場合のNotification                |
| 通常の読了登録               | 本人UserをFOR NO KEY UPDATE → ReadingRecordロック → Block再確認                                                                     | 読了更新と必要な通知                                        |
| その他の通知生成             | 発生元UserをFOR NO KEY UPDATE（既にFOR UPDATE取得済みなら追加不要） → Block再確認                                                   | 原因操作と必要な通知                                        |
| 手紙公開                     | 本人のfinished ReadingRecordをロック                                                                                                | DailyUsage条件付きUPSERTとLetter INSERT                     |
| 名刺追加・解除・並び替え     | 本人Userを最初にFOR UPDATE → 所有・読了・上限・現在ID集合等を操作に応じて検証                                                       | 欠番のある追加、解除・並び替えは全件DELETE＋再INSERT        |
| 読書記録削除                 | 本人Userを最初にFOR UPDATE → 対象ReadingRecordをロック・所有再検証                                                                  | 読書記録削除、名刺CASCADE、感想参照のみNULL化               |
| 退会                         | 別Txで試行枠予約 → 再認証 → 削除Txで本人User、Session、Credential Accountをロック・再検証                                           | 匿名化、本人の非FK認証情報清掃、User削除とFK連鎖（第8.7節） |

**ブロックと業務処理の同期**：AがBをブロックしたとき、B→Aの新規配信・感想を禁止し、A→Bの新規通知を抑止する。既存User行を共通同期点にし、ロック取得後に別SQLでBlockを再照会する。原則READ COMMITTEDを想定し、古い予備照会だけで成立させない。配信候補作者のUser行にはアプリ側の追加排他ロックを取らない。FK等による暗黙ロックは別であり、作者退会・Letter削除／停止との競合を実DBで検証する。詳細は[08_ブロック](api/08-blocking.md)第16.8〜16.10節を正本とする。

**抽選・日付**：PostgreSQLのORDER BY random()で1通ずつ抽選し、同じ受信組の既配信書籍を順次除外する。大規模データでの最適化は実測後に判断する。公開枠確保時はDBのclock_timestamp()を一度取得し、Letter.published_atとJSTのDailyUsage.usage_dateに同じ時刻を使用する。

**冪等性の範囲**：状態再検証、制約、Txで二重確定を防ぐ。完全なリクエスト単位のexactly-onceや専用冪等性キーはMVPで採用しない。通信結果不明時はDBの確定済み状態を確認し、無条件に再実行しない。

**デッドロック・外部I/O**：Txを短くし、複数Userのロックは確定した順序を守る。外部API・R2・メール・パスワード照合をロック保持中に実行しない。安全な操作に限りデッドロック時にTx全体を回数制限付きで再試行する。全体のロック循環、分離レベル、再試行上限、タイムアウト、FKの暗黙ロックは実DB検証対象であり、デッドロックが起きないとは保証しない。特に手紙公開時のReadingRecordロック・User FK参照と、退会時の先行Userロックとの競合について、具体的な全体ロック順序は実装前に検証する。個別APIで確定したロック順序を無断で変更しない。

設計判断：[008_排他制御と冪等性の実現方式](../adr/0008-locking-and-idempotency.md)。現行実装ではSTEP 1スキップServiceにUserのFOR UPDATEとTxが存在し、同時スキップの結合テストも存在する。この確認は未実装の受信・感想・退会等の競合検証を代替しない。

### 6.4 受信組・配信履歴のデータモデル

- **`DeliveryBatch`（`delivery_batches`）**：`id` UUID、`user_id` TEXT、`started_at` TIMESTAMPTZの3カラム。`started_date_jst`・`closed_at`カウンターを設けない。現在の受信組はそのユーザーの最新の受信組として判断する。`started_at`から計算したJST日付と`user_id`の式UNIQUEインデックスで、JSTで1日1組の制約を保証する。
- **`ReceivedLetter`（`received_letters`）**：`id` INTEGER自動採番、`user_id` TEXT、`letter_id` UUID、`batch_id` UUID、`slot_number` SMALLINT、`status` TEXT、`delivery_reason` TEXT、`delivered_at` TIMESTAMPTZの8カラム。`request_id`は設けない。
- **履歴の利用**：同じ受信組・スロットで最大`id`の履歴を現在表示する。`is_current`・配信順序専用カラムは設けない。
- **主要制約**：同一手紙再配信禁止の`UNIQUE (user_id, letter_id)`、受信者一致の`FOREIGN KEY (batch_id, user_id)`、参照先の`UNIQUE (id, user_id)`、初回配信のみの`(batch_id, slot_number)`部分UNIQUEインデックス、状態・理由・スロット番号のCHECK。
- **排他方針**：受信組開始・既存組の開封／選択／交換はまず対象の`User`行を`FOR UPDATE`でロックしてから状態を検証する。候補の`Letter`は`FOR SHARE`を利用する。整数採番IDによる順序判定、通信再試行時の二重確定防止・状態照会を実DBで検証する。完全な要求単位の冪等性は保証しない。

同組・同書籍の重複は単純なUNIQUE／CHECKだけでは保証できないため、サービス層と同一Txで制御する。`(user_id, started_at DESC)`、`(batch_id, slot_number, id DESC)`の検索用インデックスを設ける。設計判断：[007_受信組と配信履歴の管理方式](../adr/0007-delivery-batches-and-history.md)。物理構造は[03_データベース設計](database.md)を正本とする。

### 6.5 感想の参照整合性

- `(Feedback.reading_record_id, Feedback.source_letter_id)`から`ReadingRecord(id, source_letter_id)`への複合FKを採用し、推薦元の一致をDBで保証する。参照先に`UNIQUE (id, source_letter_id)`が必要。
- **読書記録削除時には`ON DELETE SET NULL (reading_record_id)`と列を限定する**。通常の`ON DELETE SET NULL`は複合FKの両カラムをNULLにするため、`Feedback.source_letter_id NOT NULL`と矛盾する。
- PostgreSQL 15以降が列指定に対応。Drizzle ORMの通常の`.onDelete('set null')`は列指定に対応しないため、**手書きSQLマイグレーション**でこの制約を定義する。通常の`.onDelete('set null')`だけで代用しない。
- `Feedback.sender_user_id`が読書記録の所有者であること、`recipient_user_id`が未削除の親手紙の作者であること、`ReadingRecord.status = finished`はサービス層で検証する。削除後の非公開感想の閲覧権限は送受信者IDで判定する。
- 複合FKのための別カラムや独立テーブルは設けない。感想開封状態は`opened_at`で管理する。受信一覧では本文を返さず、受取人の初回開封操作で`opened_at`を条件付き更新する。送信者に開封状態を返さない。読書記録の削除と同時送信・相手退会・通知作成の整合性、開封の二重操作、送信結果不明時の再試行は実DB結合テストで検証する。

---

## 7. 認証・認可設計

### 7.1 認証基盤・メール認証・再設定

**認証ライブラリの固定版（[Issue #38](https://github.com/konyee11/koyori/issues/38)）**：`better-auth@1.7.28`および`@better-auth/drizzle-adapter@1.7.28`を完全固定する。導入時は`--save-exact`相当でpackage.jsonとロックファイルを固定し、当該バージョンで生成した認証スキーマとアプリ独自の追加フィールドを検証する。バージョン選定と認証機能の実DB動作確認は区別し、実装・検証結果を別途確認する。

- **新規登録**：ユーザー名・メールアドレス・パスワードを入力。ユーザー名は2〜30文字・重複可、パスワードは12〜128文字・確認用入力欄なし。表示切り替えとパスワードマネージャーに対応する。文字数・Unicodeの判定や制御文字対策をサーバーでも実装する。
- **メール認証**：登録後は専用案内画面、Better Auth標準の認証リンク処理後は結果案内画面へ進む。自動ログインせず、結果案内URLへの直接アクセスだけで認証済みと断定しない。未認証ログイン時はセッションを発行せず、認証メールの明示再送を案内する。無効・期限切れリンクは共通エラー、認証済みアカウントの有効期限内の使用済みリンクは標準成功扱いとする。独自の使い捨て制御や自動再送は行わない。送信レート制限・ユーザー列挙対策を行う。
- **ログイン**：メールとパスワードを受け取り、認証失敗時は「メールアドレスまたはパスワードが正しくありません。」を共通表示。失敗した際はパスワード入力だけを消去する。未認証／不正な形式／一時障害は適切に区別する。
- **パスワード再設定**：`/forgot-password`から再設定メール申請。申請結果はアカウントの有無を明かさず、送信レート制限を適用する。受付成功はメール送信・到達を保証しない。送信失敗は機密情報を含まないログで把握し、監視と再申請手順を公開前に検証する。`/reset-password`では新しいパスワード1欄（12〜128文字）のみ。トークンの有効期限・使い捨てを検証し、無効リンクは共通エラー・再申請導線を表示する。
- **変更成功**：専用の完了画面で再ログインを案内し、自動ログイン／自動リダイレクトは行わない。**既存のすべてのセッションをサーバー側で失効**させる。再設定メールを申請しただけの時点では失効させない。
- **実装検証**：Better Auth採用バージョンでトークン消費、パスワード更新、全セッション失効の連携と失敗時の整合性を検証する。パスワード／トークンを`localStorage`やログへ保存しない。パスワード再設定の原子性・全端末失効は実DB／E2Eの結果で確認する。メール認証リンクの使用済み扱いとは区別する。

**認証のレート制限保存先**：Better Auth 1.7.28の`rateLimit.storage = "database"`を採用し、Vercelの複数インスタンスから同じNeon PostgreSQLを参照する。`rateLimit.enabled = true`を明示する。Redisなどの新規サービスはMVPで追加しない。Better Authが管理する`rateLimit`物理テーブルは業務エンティティ11種類には含めない。

- **対象の境界**：Better Authの標準HTTP認証エンドポイントへのクライアントリクエストを制限する。Koyori独自のServer Actions、書籍・通知のGET Route Handlers、およびサーバー側から`auth.api`を直接呼ぶ処理は、この設定だけで制限できるとみなさず、必要に応じて別のアプリ側保護を設ける。
- **認証エンドポイント別の制限値**：その他の認証操作は60秒100回、ログインは60秒5回、新規登録は60秒3回、メール認証の手動再送は300秒3回、パスワード再設定申請は300秒3回、再設定の確定は60秒5回とする。Better Authの`customRules`で個別指定し、共通上限`window: 60, max: 100`も明示する。
- **制限単位・残る検証**：接続元IPと認証経路に基づく制限を初期防御とする。信頼できるプロキシヘッダーのみ使用し、Vercel上の動作、固定版1.7.28での内部パス／ルール優先順位／429、複数IPから同じメールアドレスを狙う悪用への追加防御を検証する。これらの数値は**MVP公開時の初期値として確定**し、運用上の観測で変更が必要な場合は判断理由を記録する。
- **実装／検証**：Better Auth 1.7.28に合わせた認証スキーマを生成し、`rateLimit`テーブルをDrizzle Kitのマイグレーションに含める。連続アクセス時の429、再試行ヘッダー、別インスタンス間の共有、DB障害時の動作を検証する。

- **ログイン中のパスワード再設定**：登録済みメールアドレスへ再設定用リンクを送る従来の認証フローを再利用する。送信先は認証済みセッションから決定し、メール入力欄や現在のパスワード欄は設けない。リンクの有効期限・使い捨て・送信レート制限を設ける。

**実装照合（2026-11-24）**：`src/lib/auth.ts`に認証版の設定、`requireEmailVerification: true`、自動ログイン抑止、`revokeSessionsOnPasswordReset: true`、DB保存のレート制限と個別ルール、追加フィールドが存在する。設定の存在は本番のIP判定・トークン消費・全セッション失効・メール送信成功を保証しない。退会に必要な明示的なCookieキャッシュ無効化・標準削除無効化・HTTP経路の遮断は第8.7節の実装時に確認する。

設計判断：[002_認証基盤の選定](../adr/0002-authentication-platform.md)。

### 7.2 オンボーディング・進捗ゲート

**利用開始のフロー**：初回ログイン後、STEP 1（読了本の一括登録・任意）→STEP 2（心に残った本を最大10冊、選択順で一括保存・任意）→`/receive`。STEP 1をスキップするとSTEP 2も省略する。

**進捗の正本**：Better Authと共有する`user`テーブルに追加する`onboarding_status`（アプリの論理フィールド`onboardingStatus`）。`step1`／`step2`／`completed`の3値で、初期値は`step1`。専用テーブルは作らない。`03_データベース設計.md`に制約を記録する。

- `step1`：STEP 1の登録成功前。未保存の書籍選択は中断後に復元しない。
- `step2`：STEP 1で1冊以上の登録成功後。STEP 2の未保存の選択は中断後に復元しない。STEP 1への逆遷移は設けない。
- `completed`：STEP 1のスキップ、またはSTEP 2の一括保存成功／スキップで成立。通常のオンボーディング操作で以前の状態へ戻さない。
- **STEP 1の更新**：Google Books API由来の識別情報をサーバーで検証し、選択した読了本の**全件成功／全件失敗**と`step1 → step2`を**同じDBトランザクション**で確定する。一部成功は許容しない。いずれかが失敗すれば進捗も元の`step1`に留まる。ロック順と競合・結果不明時の再照会は書籍API設計第9.6節に従い、実DBで検証する。
- **STEP 2の更新**：選択順のID配列で`finished`の本人記録、最大10冊、重複・順序を検証し、`ProfileBook`への一括保存と`step2 → completed`を**同じDBトランザクション**で実行する。通常のプロフィール編集は1冊ごとに即時保存し、並び替えは確定時に自動保存する。
- **スキップ**：両STEPとも選択冊数にかかわらず確認ダイアログなしで実行する。進捗更新の成功前に未保存状態を消去しない。STEP 1のスキップでは`step1 → completed`、STEP 2のスキップでは`step2 → completed`。書籍・名刺には書き込まない。
- **通常画面へのアクセス**：Server Components・共通レイアウト等のサーバー側で認証と進捗を判定し、未完了の場合は`/onboarding`の現ステップへ誘導する。完了済みの`/onboarding`アクセスは`/receive`へ誘導する。公開／認証／メール再設定／ログアウト／ログイン済み本人の退会専用画面 `/settings/account/delete`・実行処理はゲートの例外とし、通常設定ページの認可を緩和せず、無限リダイレクトを防止する。
- **権限との分離**：ページ遷移の制御だけで業務APIの認可を代替しない。各アクションは本人確認・業務ルール検証を引き続き行う。APIの進捗別許可範囲は詳細設計で定義する。
- **専用ヘッダー**：Koyoriロゴ、ライト／ダーク切り替え、アカウントメニュー（ログアウト・退会専用確認画面への導線）。通常のメインナビ・通知・プロフィールへの導線を表示しない。

現行mainでは3値のCHECK・STEP 1スキップ・ページでの進捗判定が存在する。一括登録、STEP 2保存、全通常操作への進捗ゲート適用は後続実装・検証の対象。退会の例外は専用画面と実行Actionのみであり、通常設定画面全体を開放しない。

### 7.3 認可の責務

![認証・認可の処理境界](../assets/02-08-auth-boundary.svg)

ログイン状態と対象データの操作権限を分けて判定する。サービス層で本人・所有者・状態・公開範囲を再検証する。詳細は[01_共通設計・作業整理](api/01-common-conventions.md)および各機能のAPI設計を参照。

---

## 8. 主要機能の設計方針

### 8.1 書籍検索・読書記録

- **適用画面**：オンボーディングSTEP 1と通常の`/books/search`は、外部検索結果からの複数選択・一括登録を共通化する。1〜10冊を一括登録できる。書籍ごとの独立した即時登録ボタンは設けない。
- **選択済みの表示**：「選択中の本（○冊）」を**画面下部に固定し、初期状態では閉じた折りたたみパネル**で表示する（画面設計第1.6節）。パネル展開時に表紙・タイトル・著者、個別解除と「すべて解除」を表示し、選択が多い場合は内部をスクロールする。開閉や検索の変更は選択内容を消去しない。登録ボタンは開閉に関係なく表示し、0冊では無効とする。STEP 2でも同じパネルを使用する。
- **通常検索の登録対象**：本人の読書記録がない書籍のみ新規`finished`記録を作成する。既存`want_to_read`は「読んでみる」、`finished`は「読み終わった」の状態タグと登録済みチェックで明示し、検索結果には残すが選択不可とする。既存記録の`want_to_read → finished`は`/library`で行い、推薦元との紐づけを保持する。検索画面の新規登録は既存記録を上書きしない。
- **確定操作**：「○冊をまとめて登録する」の押下で確認ダイアログを挟まず登録を開始する。処理中は二重送信を防ぐ。
- **全件原子性**：両画面とも部分成功を認めず、1冊でも登録できない場合は**全件失敗**とする。認証、Google Volume ID・重複、本人の既存読書記録、オンボーディングの状態をサーバー側で検証する。書誌APIへの問い合わせとDBトランザクションは分け、必要なBook行の作成／取得・全ReadingRecord INSERTを同一DBトランザクションで確定する。途中の失敗ではロールバックし、既存の読書記録を変更しない。重複競合は`Book.google_volume_id`と`ReadingRecord(user_id,book_id)`の一意制約でも防ぐ。本人User先行ロックと書籍登録の手順は[DB設計](database.md)第4.3節、エラーの割当ては[書籍API設計](api/03-books-reading-records.md)第9.6節に従う。
- **STEP 1の進捗**：新規読了本1〜10冊の登録全件成功と`user.onboarding_status: step1 → step2`を同一トランザクションで確定する。失敗時は進捗を変えず選択状態を保持する。
- **書籍検証と利用枠（P06-A）**。検証済み書籍に、本人・Volume IDに紐づく有効期限30分の署名付きトークンを発行する。登録時は署名を確認し、必要な書籍だけを業務Tx外でGoogle Booksに再照会する。検索・詳細GETは1枠、一括登録は冊数分を同じ本人の60秒30枠から原子的に予約する。[ADR-024](../adr/0024-book-registration-proof.md)を参照する。
- **通常検索の成功**：`/books/search`に留まる。選択をクリアして選択一覧を折りたたみ、画面下部の固定領域を「○冊を登録しました」と「本棚を見る」を表示する成功状態に切り替える。検索キーワードと取得済み結果は保持する。コミット後に返る成功DTOを使って、登録した書籍の結果表示を登録済みチェックと「読み終わった」の状態タグへ更新する。`onboarding_status`は変更しない。
- **失敗・通信結果不明**：両画面とも選択・検索状態を維持し、原因を案内して再試行可能にする。登録不可となった書籍を特定できる場合は表示する。競合・結果不明時は既存の詳細GETで対象書籍の本人の登録状態を再照会し、未確認の成功を表示しない。リクエスト単位の完全なexactly-once保証は本節では宣言しない。

### 8.2 プロフィール・心に残った本

心に残った本は独立した読書リストではなく、本人の読了記録から最大10冊を選ぶ。本人プロフィールで直接並び替え、通常利用時はドロップ時に自動保存し、オンボーディングでは一括保存する。名刺から外しても読書記録は消さない。

- 初回ログイン後に、これまでに読んだ本を「読み終わった」として登録するよう案内する。**登録は任意・複数冊対応**とする。
- **STEP 1をスキップ**：心に残った本の設定画面は表示せず、サービス利用へ進む。
- **読了済み本を1冊以上登録**：登録済みの読了本から、心に残った本を選ぶ設定画面へ進める。**名刺設定も任意**で、最大10冊を選択順で保存する。
- 初回案内後も、読了済み本と心に残った本はいつでも追加・編集可能とする。初回案内を完了するために最低冊数は要求しない。
- 名刺の選択対象は、本人が「読み終わった」に登録している書籍のみ。名刺への追加・解除は**読書記録を変更しない**。
- 読書記録を削除した場合は、その記録を参照する名刺登録も解除する。名刺だけを解除しても読書記録は残す。
- 名刺に表示される本は読了済みのため、既存の**読書記録による配信除外条件**が適用される。名刺専用の配信除外条件は追加しない。
- **名刺の並び替え**：表紙のドラッグ＆ドロップで並び替え、ドロップ時に自動保存する。タッチ・キーボード操作にも対応する。サーバーではUser行をロックし、送信されたID集合が現在の名刺と一致することを検証したうえで、`ProfileBook`をトランザクション内で全件削除・順番どおりに再INSERTする。複数タブの同じ集合に対する更新は後から確定したものが勝ち、タブの再フォーカス時に表示を再取得する。保存失敗時にも再取得する。
- **欠番対策（ADR-015）**：読書記録削除も本人Userを最初にFOR UPDATEでロックする。CASCADEによる名刺の欠番は許容し、次回追加時に必要なら本人の名刺行だけ全件DELETE＋順序を維持して再INSERTし、末尾追加まで同一Txで確定する。解除・並び替えも既存の再割当て方式を維持する。追加カラムなし。詳細は[03_データベース設計](database.md)第8.1節。
- **DB設計への反映**：`ProfileBook` は本人の `ReadingRecord` を複合外部キーで参照する。`finished` 状態はサービス層で検証し、読書記録削除時は名刺登録を削除する。最大10冊・重複登録・表示順の制約をDBで保証する。詳細は `03_データベース設計.md` を参照する。

```text
初回利用
  └─ 読了済みの本を登録（任意）
      ├─ スキップ・0冊 → サービス利用開始
      └─ 1冊以上登録 → 心に残った本を選択（任意） → サービス利用開始
```

**採用理由**：名刺は読了記録を利用したプロフィール表示と位置づける。ユーザーに既読本の登録を強制せず、選べる本がない場合に空の設定画面を表示しない。名刺操作が読了通知や読書記録の変更を引き起こさないため、責務とデータ整合性が明確になる。

- **心に残った本**：本人のプロフィール画面で直接名刺を編集し、基本情報は別の専用編集ページで更新する。保存トランザクションは独立。1冊追加・解除は即時保存し、追加時は末尾に配置、並び替えは第8.2節に従う。各操作でユーザー行のロック／重複・最大10冊・読了確認を行い、競合による上限超過を防ぐ。

画像のアップロードと配信は第9.3節を参照する。

### 8.3 推薦手紙の公開・削除・世代継承

- 手紙のサーバー側下書きは設けない。公開要求を受けた時点で、**宛名必須・最大50文字（空白のみ不可）**、**本文必須・1〜500文字（空白のみ不可）**、本人の`finished`読書記録、同一ユーザー・同一書籍の未削除手紙の不存在、**JSTで1日3通**の公開上限を再検証する。宛名はサーバー側で前後の空白を取り除いて検証・保存し、ブラウザの検証結果を信用しない。
- 読書記録の`source_letter_id`から親Letterを参照し、親が削除済みでも保存された骨格（同一Book ID・世代数）を使って、`parent_letter_id`と`generation`を**公開時**に確定する。推薦元がなければ第1世代とする。クライアントからの親ID・世代数を信用しない。
- 本人の`finished`の`ReadingRecord`行をロックして公開資格を再検証する。DBで取得する同一の`clock_timestamp()`を`Letter.published_at`とJSTの`DailyUsage.usage_date`の基準に使い、日付境界のずれを防ぐ。Letterの**INSERT**とDailyUsageの条件付き加算を同一トランザクションで扱い、同時公開要求でも重複・上限超過を防ぐ。公開に失敗した場合は未公開のブラウザ入力を残す。
- 公開済みの手紙は編集不可。削除しても当日の公開枠は戻らない。日次公開枠のみが不足する場合は執筆・確認・ブラウザ内退避を許可し、公開だけを拒否する。執筆資格と公開資格を分離してサーバーで判定し、公開Actionで全条件を再検証する。予約・自動公開は追加しない。重点テストでは残数0の執筆・復元・確認、公開拒否と枠更新後の手動公開を確認する。

- 削除後は本文・宛名・投稿者との紐づけを削除し、新規配信を停止するが、既存の読書記録・子孫の手紙・世代関係は維持する。
- 世代数は親の世代＋1。削除によって既存の世代数を変えない。
- 削除時は`author_user_id`・宛名・本文・`published_at`・`delivery_suspended_at`をNULL化し、`id`・`book_id`・`parent_letter_id`・`generation`・`deleted_at`を非公開の構造データとして保持する。再作成した手紙へ旧手紙の統計・世代関係を引き継がない。設計判断：[009_手紙削除後の推薦連鎖の維持方式](../adr/0009-recommendation-chain-after-letter-deletion.md)。

### 8.4 受信・配信・補償交換

業務ルールは[01_要件定義](../requirements.md)第10章、操作契約は[05_受信・配信](api/05-receiving-delivery.md)第8章、DB構造は第6.4節を参照する。

| 処理         | 設計上の要点                                                                                                                                                               |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 新規受信組   | 本人の明示操作時のみ開始。JSTで1日最大1組、初回最大3通・3固定スロット。候補0件なら新組を作らず、1〜2通なら残りは恒久的に空欄                                               |
| 受信組の継続 | 有効な未選択手紙は日付を越えて維持。残っている間は新組開始不可。次へ進める状態と実際の新組開始による旧組終了を区別                                                         |
| 開封         | 本人の最新スロット履歴・選択状態・削除／停止状態を検証。未開封時は書誌・本文を返さない。選択済み封筒は再開封不可                                                           |
| 読んでみる   | 未登録なら推薦元付きwant_to_readを作成。既存want_to_readの推薦元がNULLなら設定、別推薦元は上書きしない。既存finishedは拒否。新たな成立かつ通知条件成立時のみ通知。補充なし |
| 見送る       | 任意読了登録OFFなら記録変更なし。ONなら未登録は推薦元なしfinishedを作成、既存want_to_readは推薦元を維持してfinishedへ更新、既存finishedは変更なし。通知・補充なし          |
| 補償交換     | 未選択の削除／管理者停止手紙を同スロットへ手動交換。業務上の回数上限なし、通常配信に含めない。候補なし・交換不成立なら有効な資格を維持                                     |
| 新組への移行 | 削除／停止だけの未選択手紙は開始を妨げない。新組開始時に旧組の未使用交換資格が終了。交換が先に成功したら新しい未選択手紙が開始を妨げる                                     |

配信候補から本人作成、削除、停止、既配信の同一Letter、本人がブロックした作者、現在の読書記録にあるBook、同じ受信組で過去に配信したBookを除外する。Google Volume IDの同一性を維持し、書誌APIの応答は受信成立の条件にしない。

通常配信は1組初回最大3通。補償交換は別枠。配信成立時に履歴を追加し、過去の履歴を上書きしない。選択済みの削除／停止手紙は交換しない。

受信者Userロックと候補Letterロックにより、受信組・選択・読書記録・配信履歴・必要な通知を同一Txで整合させる（第6.3節）。削除・停止補償APIの試行制限値、停止解除時の具体表示／交換資格、具体SQL・再送・競合は詳細設計と実DBで確認する。推薦元手紙の再閲覧は第8.6節に従う。

### 8.5 感想・通知・ブロック・統計

- 感想は推薦元付きの読了記録に対して1回のみ、送受信者だけが閲覧できる。サーバー側の感想下書きは設けず、送信時に初めてFeedbackをINSERTする。読了記録・推薦元・未削除の手紙・送り主の在籍・ブロック関係をサーバーで確認する。
- Feedbackの送信時は予備照会で送受信者を特定し、送受信者UserをID昇順で1行ずつFOR NO KEY UPDATE → ReadingRecord FOR UPDATE → Letter FOR UPDATEの順にロックし、条件を再確認する（第6.3節）。FeedbackのINSERTと通知条件を満たす場合の感想通知の作成を同一トランザクションで扱い、`UNIQUE (reading_record_id)`で同一読書記録からの重複送信を防ぐ。複合FKで読書記録と推薦手紙の一致を保証し、読書記録削除時は`reading_record_id`だけNULLにして送信済み感想を保持する。通信結果が不明な場合は送信状態を再確認する。
- 通知は業務イベントと整合するよう作成し、削除済みの手紙・退会者への新規送信を防ぐ。通知の作成と原因となる業務操作は同じDBトランザクションで行い、イベントキーのUNIQUE制約で二重通知を防止する。
- 通知の受信者が退会すれば通知を削除し、発生元だけが退会した場合は発生元ユーザーへの参照のみNULLにして通知を残す。退会後はユーザー名・画像を再表示しない。感想等の元データが削除された通知では、その詳細リンクを無効にする。
- ブロック関係はブロック者・被ブロック者の複合主キーで管理し、自己ブロックをCHECKで禁止する。いずれかの退会時は関係をCASCADEで削除する。
- 読者数は現在存在する読書記録に基づき集計する。読書記録削除後も既存の子孫の手紙は残す。

- **統計の設計**：対象手紙を推薦元とする現存ReadingRecordから直接読者数・want_to_read件数・finished件数を取得する。直接子の手紙数には削除済み子も含め、連鎖全体は対象自身と全子孫を含む読書記録数、最大到達世代数は絶対世代番号の最大値とする。受信だけでは加算しない。詳細6指標・一覧3指標・直接読者一覧は作者本人のみ。詳細ツリーや子孫読者の個人情報は公開しない。集計専用の永続化カラムは追加せず、集計SQLと性能は[04_手紙・推薦連鎖](api/04-letters-recommendation-chain.md)第13章に従って検証する。

**ブロック**：禁止方向と通知抑止方向は異なる（第6.3節）。既存記録・手紙・感想・世代関係は維持し、ブロック・解除を通知しない。通知の個別既読化と感想開封は別状態とし、再既読化で初回日時を上書きしない。詳細は[06_感想・通知](api/06-feedback-notifications.md)・[08_ブロック](api/08-blocking.md)を参照する。

受信感想と通知の表示認可は、本人スコープに現在のBlockを組み合わせてページング前に判定する。通知は発生元を基準とし、遷移先消失のみの場合と区別する。開封・既読化は受取人Userの `FOR NO KEY UPDATE` を同期点とし、原則 `READ COMMITTED` の同じTx・同じ接続で別SQLによる最新状態の再検証を行う。本人User消失時は更新せず、外部API通信はロック外。単なる読取への一律の排他ロックは行わない。[ADR-021](../adr/0021-block-visibility.md)参照。

### 8.6 管理者による配信停止・推薦手紙の再閲覧

- MVPでは**管理者画面を作成しない**。手紙の配信停止・停止解除は権限を制限した運用スクリプトで操作し、手紙ID・操作・日時・実行主体を適切な運用ログに記録する。実際の操作権限・ログ保存先は運用詳細で定義する。
- 管理者停止は`Letter.delivery_suspended_at`で管理し、投稿者による内容削除の`deleted_at`とは別。停止中の手紙は**既に配信済みでも宛名・本文を表示しない**。選択済みの読書記録・子孫の手紙は維持する。
- 未選択の停止中の手紙は、ユーザーの手動操作で同じスロットに交換できる。`ReceivedLetter.delivery_reason = 'moderation_replacement'`を利用する。交換せずに次の受信組を開始することも可能。
- 「読んでみる」を選んだ手紙は、読書リストの書籍詳細から再閲覧でき、読了後も利用できる。投稿者削除・管理者停止中は内容を表示しない。`ReadingRecord.source_letter_id`と認可で判定する。

### 8.7 アカウント退会

- **退会再認証**：ログイン中でも専用退会確認画面で現在のパスワードを入力させ、確認チェックに加えサーバーで照合する。照合成功までデータを削除しない。失敗時は入力内容の取り扱い・レート制限に注意する。`user.onboarding_status`が`step1`／`step2`でも本人の退会を許可し、退会専用画面・Actionを通常機能のオンボーディング完了ゲートから除外する。未完了者はオンボーディング専用ヘッダーのアカウントメニューから退会へ直接移動できる（[04_画面設計](ui.md)第1.5・10.3節）。通常の設定ページ（`/settings/account`・`/settings/profile`・`/settings/blocks`）は開放しない。独立した`/settings`は設けない（画面設計10.1節）。本人セッションと確認チェック・現在パスワードの入力形式を検証した後、専用補助表`account_deletion_rate_limits`で本人User ID単位・初回許可試行起点の300秒固定窓・最大5回の試行枠を別の短いTxで原子的に予約し、先にCOMMITする。パスワードそのものの照合は予約確定後に行う。制限超過・予約失敗時は再認証に進まない。再認証の失敗でも予約は規則どおり消費する。

**方式**：Better Authの標準認証／セッション取得／サーバー用パスワード確認APIは利用し、標準`deleteUser`は呼ばない。業務削除の調停は`src/features/auth/services/delete-account.ts`に集約し、`pg`＋`drizzle-orm/node-postgres`で**同一PostgreSQLトランザクション**に閉じ込める。Userの削除時にDBのFK参照動作（`ON DELETE CASCADE`／`SET NULL`）を活用し、認証Account／Sessionや業務従属行の削除SQLを重複実装しない。退会APIの現行処理契約は[09_アカウント退会](api/09-account-deletion.md)第17.17節を参照する。

設計判断：[005_アカウント退会方式](../adr/0005-account-deletion.md)。

**重要な適用条件（実DB未検証）**：

- Better Auth 1.7.28のUser参照FK（Account・Sessionとも`ON DELETE CASCADE`）を**実際の生成DrizzleスキーマとPostgreSQL制約で検証**。Koyori固有のFKも含め削除後の孤立情報と保持対象を監査する。
- 認証はDB保存のSessionに限定し、**`session.cookieCache`を無効**、`secondaryStorage`やstatelessセッションをMVP退会経路に導入しない。User削除後は全DB Sessionが消え、他端末も認証不能となることをE2Eで確認する。
- 本人IDは有効なサーバーセッションから決定。再認証前に資格情報のハッシュ／更新時点の照合用スナップショットを読み、Better Authの`verifyPassword`成功後、削除Tx内で対象User・Session・Credential Accountをロックしてスナップショットとの一致を再検証。パスワード変更／セッション失効との競合時は**退会を中止**する。ハッシュや現在パスワードをクライアント・通常ログ・DB補助表へ渡さない。
- Userの削除前に公開中Letterの本文・宛名・作者参照・公開日時等を既存の削除済みCHECKを満たすよう匿名化し、親子関係は維持。`verification`のようにUser FKを持たない認証情報は、固定版の識別子形式を監査して**本人分のみ**同Txで削除する。
- `user.deleteUser.enabled`は**false**を明示し、標準削除HTTPとトークンコールバックはRoute Handlerで明示的に拒否する（防御の多層化）。Koyoriの`deleteAccountAction`だけを入口とする。
- 旧画像キーをDB削除前に安全に確保し、DB COMMIT後にR2画像削除／CDN URLパージ、現ブラウザのCookie・本人の手紙と感想の入力退避データの消去を行う。他端末のブラウザ内データの遠隔消去は保証しない。COMMIT結果不明時は成功と断定しない。Cookieクリア失敗時もサーバー側Session削除によって再認証を許さない。画像後処理の再実行可能性は既存の運用方針を維持し、プロセス停止を含む復旧方法は公開前に検証する。

**実装照合（2026-11-24）**：認証スキーマ・マイグレーションにはAccount／SessionのUser参照CASCADEがある。一方、退会Service・専用試行制限テーブル・退会Actionはmainに存在せず、`auth.ts`には`session.cookieCache.enabled: false`・`user.deleteUser.enabled: false`の明示設定がなく、標準認証Route Handlerにも削除経路の個別拒否がない。既定値で有効／無効であるかとは区別し、確定設計の明示設定と遮断を退会実装時に必須対応とする。実DBのCASCADE・全セッション失効は未検証。

**公開ゲート**：固定窓試行制限、再認証結果と資格情報更新の競合、認証／業務データの全件ロールバック、User FK全連鎖、再設定トークン、同時業務更新、他端末セッション、Cookie、R2事後失敗をテストする。**この決定は設計上の採用であり、動作検証の成功ではない**。

---

## 9. 外部サービス連携

### 9.1 Google Books API

- Google Books API v1をMVPにおける**唯一の書誌検索・表示取得元**として採用する。NDL・有料APIとの併用は行わず、既存BR-17を維持する。
- BookテーブルにはKoyori内部UUID・Google Volume ID・作成日時のみを保持し、書誌情報はBook ServiceがGoogle APIから取得する。詳細は`03_データベース設計.md`を正本とする。
- Next.js側で書誌取得・正規化・429／タイムアウト処理・同一処理中の重複排除を共通化し、画面が直接外部APIへ依存しない。検索・検索結果詳細はGET Route Handler（`/api/books/search`、`/api/books/volumes/[volumeId]`）、画面上の検索状態はClient Component、初期表示・読書リストはServer Componentからのサーバー側クエリ、読了本の登録はServer Action。
- **外部書籍検索はオンボーディングSTEP 1と通常の書籍検索画面`/books/search`で共通仕様を採用**する。検索ボタン／Enterによる明示実行、初回最大10件、以後「もっと見る」で最大10件ずつ追加取得する。入力中／入力停止後の自動検索は行わず、日本語IMEの変換確定Enterでは検索しない。古い応答の破棄、通信エラー時の再試行、追加取得時の既存結果保持を共通化する。画面固有の選択・登録操作は[04_画面設計](ui.md)に従う。
- 検索中は結果領域のみローディングを表示する。オンボーディングSTEP 1で選択済みの本は再検索しても保持する。通常プロフィールの書籍選択では、本人の登録済み読了本を入力に応じて即時に絞り込む（[画面設計](ui.md)の07D-①）。
- P06-Bの読書リストは本人認可後、状態・推薦元・安定した順序で1ページ最大12冊をDBから取得する。DB照会は `src/features/reading/`、書誌情報取得は `src/features/books/` が担当する。表示対象のみ最大4件並列で取得・段階表示し、画像は適切なプレースホルダーと遅延読み込みを利用する。書誌取得失敗とDB取得失敗は区別し、専用HTTP APIは追加しない。[ADR-025](../adr/0025-library-reading-records.md)参照。
- 手紙の受信成立には書誌APIの応答を要求しない。受取人には**開封前に書籍情報・本文を開示しない**。開封後は本文と書誌取得を分離する。
- 書籍登録では、検索済みの候補をすぐ画面に表示しつつ、登録処理中にサーバーでVolume IDを確認し、DB書き込み完了後に成功表示する。
- P05の書籍GETにはキャッシュを導入せず、両GETの全HTTP応答に`Cache-Control: private, no-store`を付ける。Google APIの利用条件とキャッシュ指示は公開前に確認する。API障害時は書籍情報の取得エラー・再試行を表示し、DB上の読書記録・手紙・世代関係を失わない。
- 検索・詳細GETは認証済みの全進捗状態（`step1`・`step2`・`completed`）で許可し、進捗確認とそのためのDB照会を行わない。STEP 2の画面は本人の読了済み記録のみをサーバー側で取得して表示し（検索・絞り込みUIは設けない）、通常画面・更新系処理は各操作の進捗制御を維持する。両GETのDTOには、本人の読書状態と記録IDを一括照会から付与する。APIキーはサーバー環境変数で管理する。[03_書籍検索・読書記録](api/03-books-reading-records.md)第10章・[ADR-022](../adr/0022-book-get-onboarding.md)参照。
- P05では入力検証後に、両GET共通の本人ID単位の固定窓（60秒30枠）から1枠をPostgreSQLの`book_api_rate_limits`で予約する。予約が確定してからTx外でGoogle Booksを呼ぶ。制限超過は429、制限確認不能は500とし、どちらも上流へ送らない。Google側429は503とする。P06-Aで同じ窓を一括登録にも共用し（第8.1節）、P06-Bでは本棚・本人読書記録詳細の書誌取得にも表示対象件数分の一括予約を適用する。予約不能時は取得済みの本人読書記録を維持して書誌取得エラーを表示する。[DB設計](database.md)第4.4節・[ADR-023](../adr/0023-book-api-rate-limits.md)参照。
- **公開前確認**：Google Volume IDの長期保持の許諾範囲、キャッシュ指示、画像の表示条件。無期限の書誌データ保存は認められたと扱わない。

**実装照合（2026-11-24）**：mainの`src/features/books/services/google-books-client.ts`は固定Google Books v1ホスト、8秒のAbortSignalタイムアウト、`cache: "no-store"`、リダイレクト拒否、404・429・その他上流エラー・タイムアウト等の分類を持つ。`search-books.ts`はZod検証・不正項目除外・同一ページのVolume ID重複排除・次ページ判定、`get-book.ts`は応答IDの一致検証を行う。この照合はIssue #14のService範囲。GET入口、本人の読書状態付与、検索・詳細の実通信はP05の完了記録（Issue #59・PR #60）を参照する。UI・書籍登録はP06の対象。8秒は現行実装値であり、正式な運用上限の検証済み値ではない。

設計判断：[004_書誌情報の管理方式](../adr/0004-book-metadata.md)。

### 9.2 Resend

Better Authが生成する認証・再設定リンクをResendで送信する。トークン生成・検証はBetter Auth、送信処理はアプリ側のメール連携関数が担当する。独自のトークン管理・再設定API・キューは追加しない。

- サーバー環境変数で`RESEND_API_KEY`・`RESEND_FROM_EMAIL`を管理する。APIキーはクライアントへ露出させない。メールアドレス・認証トークン・リンク・秘密鍵をログへ記録せず、認証リンクは正規のメール送信経路でのみ取り扱う。
- 再設定申請の受付とメール送信・到達は区別する。登録有無・送信成否を画面で断定せず、受信トレイ／迷惑メール確認と明示的な再申請を案内する。429・通信失敗など受付自体の失敗は別に扱う。
- 送信障害は機密情報を含まないサーバーログで把握する。Serverlessでのメール送信処理の完了、送信ドメイン認証、障害監視、再申請手順を公開前に検証する。詳細は[01_要件定義](../requirements.md)第4章・[02_認証・オンボーディング](api/02-authentication-onboarding.md)第11章。

**実装照合（2026-11-24）**：`src/features/auth/lib/send-verification-email.ts`・`send-reset-password-email.ts`からResendを呼び出し、Better Auth設定で両方を利用している。失敗時に例外を投げ、認証メール側はエラー名・statusCodeを記録する。再設定メール側の例外捕捉・監視は基盤も含めて公開前に検証する。ローカルで無効APIキー時に再設定申請がHTTP 200を返した記録はAPI設計第11.9節にあり、配送成功とは扱わない。

### 9.3 Cloudflare R2・画像処理

![プロフィール画像のアップロード・変換](../assets/02-09-image-upload.svg)

#### 9.3.1 受付と検証

プロフィール基本情報と任意画像を、Node.js Runtimeの `POST /api/profile` Route Handlerへ単一multipart/form-dataで送信する。ログイン済み・オンボーディング完了済み本人のみ更新可能。名刺の保存とは独立する。

| 項目         | 確定条件                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| フォーム     | name・bioは各1件の文字列、avatarは0または1件のFile                                                                             |
| 厳密な受付   | 未知フィールド・重複・型不正を拒否。avatar省略は画像維持。空文字等を省略とみなさない                                           |
| 自己紹介     | 任意・最大200 Unicodeコードポイント（改行も1文字）・プレーンテキスト。空欄／空白のみはNULLへ正規化し、文章を無条件にtrimしない |
| 本文全体     | 3 MiB（3,145,728バイト）以下。multipart境界・ヘッダーを含む                                                                    |
| 元画像       | JPEG／PNG／WebPのみ、最大2 MiB（2,097,152バイト）                                                                              |
| 元画像画素数 | 幅×高さ16,000,000以下。容量制限とは独立                                                                                        |
| 認証・CSRF   | セッション本人・進捗・Origin／Host等を入口で検証。userId、任意URL、保存先キーをクライアントから受け入れない                    |

Content-Lengthがある場合は早期拒否に利用するが、欠落・虚偽・不一致にも対応し、実受信バイト数で上限を保証する。無制限のrequest.formData()展開だけに頼らない。全フィールドの件数・型・実体検証を終えるまでR2／DBを更新しない。具体的な上限付き解析方式とVercel環境の実際の制約は実装時に検証する。

#### 9.3.2 変換

| 項目           | 確定条件                                                           |
| -------------- | ------------------------------------------------------------------ |
| ライブラリ     | サーバー側sharp。limitInputPixels: 16_000_000を指定                |
| 保存           | 静止WebP、quality: 80、effort: 4                                   |
| 寸法           | 幅・高さ各512px以下。縦横比維持、非拡大、非切り抜き                |
| アニメーション | APNG・アニメーションWebPを拒否。GIF／SVGも非対応（2026-11-25改訂） |
| 画像情報       | EXIF向き補正、透過維持、不要メタデータ除去                         |

拡張子・MIMEだけでなく画像実体とデコード前の寸法を検証し、デコーダ側でも画素数制限を適用する。unlimited: trueは使用しない。出力の形式・寸法・単一フレームを検証する。入力時にAPNG・アニメーションWebPを実体から識別し、変換前に拒否する。静止画像だけを読み込む設定でアニメーション判定を代用しない。実ファイルで拒否を確認する。円形表示は中央基準のCSS object-fit: cover等で行い、元画像は切り抜かない。手動ズーム・位置調整・再調整UIや専用DB列・APIはMVP対象外。

#### 9.3.3 保存と障害対応

1. 認証・入力・画像を検証し、サーバー生成の新規キーへ変換済み画像をR2保存する。
2. DB Txで本人User行をロックし、現在の旧画像URLを読み、name・bio・imageを一括更新する。画像なしならname・bioのみ更新する。
3. DB更新の失敗が確定した場合は新規R2画像を削除し、旧画像を維持する。失敗時の後処理を記録する。確定結果が不明な通信断では成功／失敗を断定せず、現行参照の確認を行う。
4. DBコミット成功後、旧画像が現行参照でないことを確認してR2削除・CDNパージを行う（第9.4節）。外部I/OはDBロック保持中に行わない。

R2とPostgreSQLには共通Txがない。後処理の失敗を理由に成立済みのDB更新を取り消さない。同時更新・退会・コミット結果不明時に現行画像を誤削除しないことを実DB・外部連携試験で確認する。

#### 9.3.4 HTTP契約と負荷制限

成功はHTTP 200と`{ success: true, data: { name, bio, imageUrl } }`（bio・imageUrlはnull可）。失敗は対応する4xx／5xxと`{ success: false, error: { code, message, fieldErrors? } }`。入力不正・形式・容量超過等の400／401／403／413／415／422／429／500／503の詳細は[07_プロフィール・画像](api/07-profile-images.md)第14.19〜14.21節。未知・重複フィールドは422、アプリで検出した容量超過は413。認証情報を返さない。

Vercel WAFはPOST /api/profileだけに同一IP・固定窓60秒10回を設定し、初期Log観測の後に超過を429で拒否する。画像あり／なしとも対象。認証・認可・容量制限の代替にしない。基盤側413／429は独自JSONを保証しないためUIは非JSONも処理し、失敗時の入力・プレビューを保持する。実環境のルール枠・適用・誤ブロックを検証する。詳細は同API第14.22〜14.23節。

設計判断：[010_プロフィール画像のアップロード・変換方式](../adr/0010-profile-image-upload-and-conversion.md)。sharpの固定版、Vercel上のネイティブ依存・処理時間・メモリ、上限付きmultipart解析、画像処理・保存・競合・WAFの試験は未検証。

### 9.4 画像配信・CDNキャッシュ

![画像配信・キャッシュ・削除](../assets/02-10-image-delivery.svg)

#### 9.4.1 配信経路と公開境界

保存はブラウザ → Next.js → R2、取得はブラウザ → Cloudflare画像用カスタムドメイン／CDN → 公開プロフィール画像専用R2バケット。Next.jsの画像プロキシを標準経路としない。next/imageを利用する場合もunoptimized等で直接配信との整合を確認する。

- 公開URLを知る未ログイン者も取得できる。認証情報・非公開データ・任意ファイルを公開バケットに保存しない。書き込み・削除権限はサーバーのみ。
- 本番は独自画像サブドメイン、r2.devは開発・検証のみ利用可能。未登録・取得失敗は既定アバターへフォールバック。
- user.imageには絶対配信URLを保存する。サーバーが生成したキー・管理下のベースURLと許可パスのみ操作する。ドメイン変更時の既存URLは自動追従しないため移行手順を定める。

#### 9.4.2 キャッシュ設定

```http
Cache-Control: public, max-age=300, s-maxage=3600
Content-Type: image/webp
```

ブラウザ5分・CDN1時間。オリジンの指示を尊重し、Browser Cache TTLの強制上書きを避ける。FreeプランのEdge TTL上書き制約を考慮し、1時間の上書きルールを前提にしない。実際のCF-Cache-Status・Age・Cache-Control等を確認する。公開画像のみに適用し、認証付きAPIに流用しない。

#### 9.4.3 差し替え・退会後の削除

- 差し替えごとに新しいURLを発行し、DBコミット後に旧R2画像を物理削除する。旧画像が現行参照でないことを確認する。
- R2削除成功後にのみ、Cloudflare Purge APIで旧画像の対象URLをパージする。パージ権限は対象ZoneのCache Purgeへ限定し、任意URLを受け付けない。
- 失敗ステップとエラーを記録し、DBから消えた旧URL／キーを権限管理された運用領域で安全に特定・再実行できる手段を公開前に確定・検証する。公開ログやSentryへR2キー・認証トークン・署名付きURLを不用意に出さない。追加DBテーブル・定期ジョブ・キューはMVPでは採用しない。
- CDNパージはブラウザキャッシュを消去しない。全端末からの即時完全削除は保証しない。APIの成功応答だけを実際のキャッシュ削除の証明としない。

設計判断：[011_プロフィール画像の配信・キャッシュ管理方式](../adr/0011-profile-image-delivery-and-cache.md)。画像サブドメイン、DNS、URL移行、Cloudflareの実設定、再実行方法、失敗時・404キャッシュ・連続更新・退会時の動作は公開前に検証する。詳細は[07_プロフィール・画像](api/07-profile-images.md)第14.15〜14.17節。mainに画像更新・R2・CDN連携実装は確認できない。

---

## 10. フロントエンド設計方針

### 10.1 画面・テーマ・アクセシビリティ

**画面UIの正本**：[04_画面設計](ui.md)。本書は画面機能の処理境界・共通実装方針を扱い、画面ごとの文言・表示順・動作は画面設計書に記す。

- **共通ヘッダー**：ライト／ダーク切り替えボタンを通知ベルの左に配置する。ライト時は月、ダーク時は太陽アイコン。クリック時にアプリ全体のテーマを更新する。ログイン・新規登録を含む公開画面でもテーマを適用する。
- **テーマの保持**：初回は`prefers-color-scheme`に従い、明示的なユーザー選択後は`localStorage`に保存した`light`／`dark`を優先する。OS追従を再選択する専用UIはMVPでは設けない。DBにテーマ設定カラムを設けず、別端末同期は行わない。
- **画面描画**：初期テーマ判定による明暗のちらつきを避けるため、next-themesで初期描画前にHTMLのテーマクラスを適用する。Tailwindのdark variantとUIの意味別CSS変数で文字・背景・境界・危険色を管理し、便箋モーダルも両テーマで可読性を保つ。`prefers-reduced-motion`を尊重する。正式なテーマとトークンはIssue #28で整備する。
- **公開と表示文言の分離**：手紙のユーザー向け操作は「手紙を送る」「手紙を送りました」とする。一方、業務処理名は引き続き`publish`（公開）とし、公開成功後にランダム配信候補となるだけで、直ちに特定ユーザーへ届いたことを意味しない。
- **テーマ管理の実装方式（Issue #28）**：next-themesを採用し、Root LayoutをServer Componentとして維持したまま、Client ComponentのThemeProviderでテーマを管理する。HTML要素のクラス、CSS変数、Tailwind CSSのdark variantを連動させる。ユーザーの選択は`localStorage`の`koyori-theme`に保存する。初期描画前のテーマ適用とOS設定の監視はnext-themesに委任する。選定理由・トレードオフ・検証結果は[ADR-019](../adr/0019-ui-and-animation-libraries.md)を参照する。正式なテーマ切り替えボタンとCircular RevealはIssue #29で実装・検証する。演出は月／太陽アイコンを起点にSignature（600ms）を基準とし、Magic UIのAnimated Theme TogglerとView Transition APIとの統合を候補とする。イージングは実装時に調整し、Reduced Motion設定時・非対応環境では即時切り替えとする。

**共通UIの実装方針**：PC／スマートフォンに対応し、色・余白・書体・共通部品の意味を揃える。キーボード操作、フォーカス、タッチ操作、ラベル、十分なコントラスト、処理中・空状態・入力エラー・通信失敗を考慮する。Figma／FigJamでUX・画面を整理し、Issue #19で導入したshadcn/ui・Storybookを利用する。Storiesは実DB・秘密情報に依存せず、主要部品の状態を確認する。具体的なデザインシステム・追加UIライブラリはUI設計と実装計画で決める。

**外部UI部品・アニメーションの採用方針（2026-11-26最終確定、ADR-019）**：選定理由・代替案・検証条件は[019_UI・アニメーションライブラリの選定](../adr/0019-ui-and-animation-libraries.md)を参照。Motion（公開npmパッケージ `motion`）を共通アニメーション基盤とする。shadcn/uiを土台に、適切で高品質な外部コンポーネントを積極的に選択・調整する。単純な演出でも外部部品の利用を妨げず、CSS自作を優先する制約は設けない。CSS/Tailwindは外観調整や簡潔な実装に活用し、封筒・便箋・推薦連鎖等の独自体験は必要に応じMotion・SVG・CSSで実装する。Motion以外の追加アニメーションエンジンは原則不要。共通UIの追加候補はEased UIのMIT対象無料部品を第一候補とし、Motion Primitives等も部品単位で比較できる。LPはMotion Primitives・Magic UIのMIT対象公開部品を優先候補とする。Animate UI・React Bits・Aceternity UIは追加の再配布制限または独自条件があるため採用候補から除外する（2026-11-26、ライセンス方針改訂）。Issue #19では代表部品の互換性と操作を確認し、Button・DialogのプリミティブをBase UIに統一した。問題があればRadix UI等への切替を検討し、複数系統の混在は理由がある場合に限定する。追加の外部部品は必要に応じて選定する。部品単位で品質・依存関係・ライセンス・保守コストを確認し、同じ用途の部品を重複導入しない。採用する部品はKoyoriの共通コンポーネントとして管理し、各画面から共通部品を利用する。ソース取り込み済み部品はそのまま共通部品とし、不要なラッパーは追加しない。色・書体・余白・角丸・影・動きの速度／緩急／弾力の最小限のトークンを共有する。外部部品は全件自動置換せず個別に差分・既存CSS・操作を確認して採用する。ソース公開を妨げにくいMIT等の寛容なライセンスを優先し、追加の利用・再配布制限がある候補は原則除外する。無料とOSSを混同せず、各部品・依存・画像等の実バージョンのライセンス原文、著作権表示・必要な通知を確認・保持する。有料Pro部品はMVPでは採用しない。Eased UIは公開リポジトリ上のMIT対象部品のみとし、部品の成熟度・互換性・CSSへの影響も検証する。演出の速度・緩急を必要範囲で統一し、Reduced Motion・フォーカス・キーボード・タッチ・両テーマ・表示性能をStorybookと実画面で検証する。Server Componentを維持できる箇所は維持し、演出と認証認可・業務処理・成功判定を分離する。Motionは現行環境で代表例の動作とビルドを確認した。採用バージョンと検証範囲はADR-019を参照。

参考（2026-11-26確認）：[shadcn/uiのBase UI標準化](https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default)、[Eased UI公開リポジトリ・ライセンス](https://github.com/easedui/ui)、[Motion Primitives公開リポジトリ](https://github.com/ibelick/motion-primitives)、[Magic UI MITライセンス](https://github.com/magicuidesign/magicui/blob/main/LICENSE.md)、除外根拠：[Animate UI](https://github.com/imskyleen/animate-ui/blob/main/LICENSE.md)・[React Bits](https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md)・[Aceternity UI](https://ui.aceternity.com/licence)、[Motionのアクセシビリティ](https://motion.dev/docs/react-accessibility)。

**実装照合の履歴（2026-11-24）**：当時の`src/app/globals.css`はOSのprefers-color-schemeによる配色のみで、手動切り替え・localStorage保持は未実装。`src/app/layout.tsx`は初期テンプレートのlang="en"、Create Next Appのメタ情報を残している。日本語UIに対応する文書言語・メタ情報へ共通UI工程で更新する。shadcn/ui・Storybookは未導入。Figma上の設計・Storybookの部品表示は業務機能やE2Eの完成とは別に扱う。

**Issue #19時点の実装照合**。shadcn/uiの基盤CSSはアプリとStorybookで共用する。アプリ全体の手動テーマ切り替えと選択の保持は後続工程。ルートレイアウトには `lang="en"` と初期メタ情報が残っている。

画面ごとの操作や文言は[04_画面設計](ui.md)を正本とする。

AppShell・FocusLayout・AuthLayout・OnboardingLayoutと履歴管理は[画面設計](ui.md)第1章・[ADR-020](../adr/0020-routing-and-ui-state.md)に従う。画面と各サーバー入口で認証・必要な進捗・所有権を確認し、未完了のログイン済み本人に許可する退会専用確認の例外を維持する。推薦と感想はURL階層を共有し、Service・業務処理は分離する。感想のURL読取・prefetch・サーバー描画には開封の副作用を持たせない。

AuthLayoutは認証ルートの本文を中央配置する枠組みを担当し、OnboardingLayoutは初回設定用のヘッダーと本文領域を担当する。オンボーディングのヘッダーは共通部品を利用し、第1.5.1節の許可済み操作に限定する。セッション・進捗・退会例外の判定は各画面・サーバー入口の責務とする。

AppShellのヘッダーは通知ベルから非モーダルPopoverを開く。パネルとユーザーメニューは排他的なReactローカル状態として扱い、通知パネルの開閉ではURLや履歴を変更しない。Issue #29はこのUI基盤を整備する。P10ではパネルを開いたときの通知一覧取得と未読件数取得をGET Route Handlerへ接続し、既存設計のサーバー側クエリ・Service・DTO・認可を再利用する。既読化はServer Actionを維持する。パネル閉鎖時に一覧状態を破棄し、共有・永続一覧キャッシュを設けない。取得契機と古い応答の抑止は[通知API設計](api/06-feedback-notifications.md)第15.1節、見た目・フォーカス・履歴は[画面設計](ui.md)第7章に従う。

全画面に渡す出会いの状態は、既存 `getReceiveState` の判定を再利用した有効未選択数と新規受信資格の最小投影に限る。本文・宛名・作者等を含めず、共有キャッシュに保存しない。P03は状態を受け取れるUIを用意し、DB基盤が整ったP09で接続する。

### 10.2 手紙・感想の入力自動退避

- **方針**：手紙・感想とも、MVPではサーバー側の下書き保存／一覧／更新／削除を設けない。手紙は公開成功時にLetter、感想は送信成功時にFeedbackを初めてDBへ作成する。別端末同期を伴う正式な下書き管理はMVP対象外とする。
- **Client Component**：手紙は`ユーザーID × Book ID`、感想は`ユーザーID × ReadingRecord ID`でキーを分離し、必要な入力項目を`localStorage`に自動退避する（2026-11-25確定）。種別もキーで区別し、最終保存日時・必要最小限の制御情報を保持する。認証済み画面の利用時・復元時に最終保存から30日経過したデータを復元せず消去する。専用タイマー・サーバー処理は設けない。感想の送信先・送信可否・親の手紙情報はブラウザの保存内容に依存させない。認証トークンは保存しない。
- **初期表示・保存**：サーバーの本人・資格確認と編集ロック取得後に有効なデータを自動復元し、それまで空フォームを自動保存しない。連続入力は短いデバウンスでまとめる。保存済み／保存不能を表示する。未入力の初期状態・保存待ちの間は保存済みと表示せず、専用ローディング演出は設けない。資格・ロック確認後の自動復元時は通常の保存済み表示に統一し、専用の復元通知は設けない（2026-11-25簡素化）。保存失敗は次の入力変更時に再試行し、専用再試行ボタン・定期リトライなし。入力・確定操作は保存不能でも継続可能。制御可能な離脱時は未保存の変更を保存し、消失のおそれが残る場合に限り確認する。
- **プライバシーとアカウント分離**：明示的な破棄、当該ブラウザでのログアウト・退会成功で対応する退避データを消去し、別アカウントの内容を復元しない。作成対象の読書記録が削除された場合は同じブラウザ上の該当感想入力を消去する。他端末・別ブラウザのデータは遠隔消去できない。残存した古い退避データが次回の復元対象にならないよう、保存日時・現行のサーバー状態を検証する。全入力が空になったときは明示破棄として対象の退避を消去する。手紙は両欄が空の場合のみ、感想は本文が空の場合のみとし、一部の入力や空白を無断で切り捨てない。消去失敗は案内し、成功と断定しない。
- **複数タブ**：手紙・感想に限り、同一ブラウザ・オリジンの同じ本人×対象×種別でWeb Locks APIによる単一タブ編集を採用する。待機なしの取得（`ifAvailable`）で競合時は後のタブの編集・退避・確認・送信を不可にし、明示再開時にロック・最新資格・入力を確認する。確認モードでもロックを保持し、離脱・終了・無効化時に解放する。強制奪取・文章結合はなし。Web Locks APIが利用不能なら独自ロックは設けず自動退避・復元を無効にし、執筆・確定は許可する（競合による取得不可とは区別）。既存退避を上書きしない。消去は従来条件で試行し、不能時は案内する。
- **保存・消去競合**：保存と消去を共通処理で調整し、保留保存の取消・無効化情報の実書込み直前の確認と必要な排他を組み合わせ、別タブで消去済みの入力を復活させない。`storage`イベントは通知として使用し、通知のみで整合性を保証しない。ログアウト・退会・対象削除時に古い編集を無効化し、資格再取得後にのみ再開する。具体的なキー・無効化情報・短時間の保存／消去排他・ロック解放・例外処理は実装時に検証する。ブラウザロックは認証認可・DB制約・Txの代替ではない。
- **確定前の確認**：手紙は公開前に、感想は送信前に同一ページの読み取り専用確認モードを示す。再読込時は入力のみ復元し執筆モードから開始する。共通執筆UI・入力退避・編集ロックの処理を必要な範囲で再利用し、公開・送信Serviceは分離する。04Cで閲覧用便箋の描画を確認・受信／推薦元閲覧・送信済み詳細に共通化し、各画面の取得・認可と分離する。推薦手紙の公開枠は既存のremainingTodayを使う封筒3枠コンポーネントを執筆・確認で再利用する。確認開始・明示再確認時に既存の資格／公開状態取得処理を利用し、定期通信・自動再送を行わない。結果不明時は現存手紙・残数を再照会し、未成立と再試行資格を確認できるまで再送不可。詳細は画面設計第4.2節。送信成功以前に「送信済み」と表示しない。感想は送信後に編集・取消できないことを明記する。
- **手紙の公開**：本人の認証・Zod検証・読了記録・日次上限・重複・世代継承をサーバー側で再確認し、LetterのINSERTと日次利用数加算を原子的に処理する。公開成功を確認した場合に入力退避を消去する。明示破棄・ログアウト・退会時も対応する退避を消去する。
- **感想の送信**：本人の`finished`読書記録・推薦元・送信済みFeedbackの有無・推薦元の未削除状態・相手の在籍・ブロックをサーバー側で再確認する。宛名・送信先はDBから決定する。FeedbackのINSERTと通知条件を満たす場合のNotification作成を原子的に実行し、`UNIQUE (reading_record_id)`を最終防衛線とする。読書記録・手紙の削除との同時操作はDB側で整合させる。
- **送信完了（04D）**：手紙・感想は確定済みの成功応答を受けて同一ページ内の完了モードへ切り替える。Reactの一時状態に限定し、専用URL・成功状態の永続化・完了表示用API・追加詳細取得は設けない。既存の書籍情報・確定時の宛名／宛先・成功結果を利用し、共通の書籍表示・完了UIと短い演出（Motion・SVG・CSSから適切な方式を選択）を再利用する。確定後は保留保存を取り消して退避を消去・無効化し、編集ロックを解放する。ブラウザの消去失敗は別に扱い、DBの成功を失敗扱いしない。再訪・再読込・履歴復元時は最新の本人・資格・既存公開／送信状態に従い、旧成功状態を新たな成功と扱わない。遷移先の認可はサーバーで確認。詳細は画面設計第4.3・6.4節。
- **失敗・通信結果不明**：手紙の公開・感想の送信に失敗したときは入力を保持する。結果不明時は確定済み状態を再取得してから再試行する。成功確認時だけ当該退避データを消去し、別タブにも反映する。感想の送信済み状態が確認されたら古い本文を復元しない。
- **注意表示**：「入力内容はこのブラウザに一時保存されます。別端末と同期されず、ブラウザの設定・データ消去により失われる場合があります。」と案内する。共有端末ではブラウザ内の未送信文章に第三者がアクセスする可能性がある。`localStorage`等はJavaScriptから読み取れるため、XSS対策・安全なHTML描画を重視する。
- **影響**：手紙・感想の下書き用Server ActionsとDB状態管理を削減できる。ただし、自動退避・復元・アクセス権限の再検証・送信後の消去・複数タブ制御は実装する。

設計判断：[012_手紙・感想のブラウザ内入力退避方式](../adr/0012-browser-input-recovery.md)。04Bで保存手段・保持期限・競合UIを確定。ブラウザ互換性・ロックライフサイクル・保存／消去の競合防止、保存不可・複数タブ・別ユーザー・結果不明時のE2Eは未検証。現行mainに執筆・入力退避の機能実装は確認できない。

---

## 11. セキュリティ設計

### 11.1 認証・認可と公開範囲

認証はBetter Authに委ね、Koyori固有の操作権限はサーバー側で保証する。画面の非表示・ボタン無効化・ページリダイレクトは認可の代替としない。

| 対象                           | 保護方針                                                                                                                                                             |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 更新・読取の入口               | セッション本人、必要なオンボーディング進捗、入力、対象の所有者／許可された関係者、状態・資格を検証。クライアント指定の本人IDを信用しない                             |
| 手紙                           | 未開封時の本文・書誌の非開示、選択済み受信封筒の再開封禁止、本人・許可された受信者の範囲、削除・停止時の内容非表示を個別契約に従い保証                               |
| 感想                           | 送受信者以外は閲覧不可。受信感想は開封前に本文を返さない。送信資格・ブロックを最新状態で確認                                                                         |
| 読書記録・受信履歴・通知・統計 | 本人に限定する情報は本人の権限で取得し、非公開の世代ツリー・子孫読者情報・他人の記録を返さない                                                                       |
| プロフィール・画像             | 公開項目のみを公開。メールアドレス・認証情報を混入させない。公開画像の取得と更新権限を区別する                                                                       |
| 退会                           | 通常の進捗ゲートの例外は専用画面・実行処理のみ。本人セッション、確認チェック、現在パスワード、試行制限を必須とする。標準削除経路を無効化・遮断し、全セッションを失効 |

非公開対象は不存在と権限不足を同じNOT_FOUNDとして応答し、件数・メッセージ・所有者などから存在を推測できる情報を返さない。存在が公開情報等から正当に分かる対象への禁止操作はFORBIDDENを使う。既知の本人データの状態競合は個別契約に従う。詳細は[01_共通設計・作業整理](api/01-common-conventions.md)第3.5〜3.6節、[013_非公開情報の存在秘匿方式](../adr/0013-concealing-private-resource-existence.md)。

### 11.2 入力・攻撃対策

- Zod等でサーバー側の入力を検証し、PostgreSQL制約・行ロック・Txを併用する。文字数・許可値・IDの形式、所有権、日次制限、状態遷移を検証し、クライアントの検査結果に依存しない。
- SQLはDrizzleの型付き操作・パラメータ化されたSQLを用い、外部入力をSQL構文へ直接連結しない。
- 手紙・感想・自己紹介はテキストとして安全に表示する。外部書誌のHTML等もそのまま描画せず、安全な変換と検証を行う。ブラウザの退避内容はJavaScriptからアクセス可能であり、XSS対策・安全なHTML表示・スクリプト実行の制御が重要。
- Cookie・Origin／Host・CSRF対策は各HTTP入口の責務として検証する。Server Actionsでも認証・認可・入力検証を省略しない。画像の実体・総画素数・ファイル容量と本文容量の上限は第9.3節に従う。
- レート制限の適用範囲を区別する。Better AuthのDB保存レート制限は標準HTTP認証入口、退会は本人ID単位の300秒固定窓5回、プロフィール更新はVercel WAFのIP単位60秒10回。その他の書誌GET・補償交換等の具体値は実装・運用時に決定する。いずれも認可・業務上限の代替ではない。
- 非公開情報・未公開入力・パスワード・トークンを不用意にキャッシュしない。公開プロフィール画像のキャッシュ設定を認証付きAPIへ流用しない。

### 11.3 秘密情報・ログ・管理権限

- DB接続URL、Better Auth secret、外部サービスのAPIキー・認証情報はサーバー環境変数で管理し、クライアント、Git、ビルド成果物、エラー応答へ露出させない。実値入り.env.local等はGitに含めず、.env.exampleは必要な変数名と非機密の例示値のみ保持する。
- ログ・Sentryには手紙／感想本文、メールアドレス、パスワード、認証トークン・認証リンク、秘密情報を不用意に送らない。内部エラーの詳細はアクセス制限された運用領域で扱う。画像後処理の再実行に必要な対象の保持は第9.4節の方針に従う。
- 管理者による手紙の配信停止・解除は権限制限付き運用スクリプトで行い、対象・操作・日時を記録する。MVPで管理者画面を追加しない。実行権限・監査ログ保持・復旧手順は公開前に確定する。
- 環境分離、依存関係の互換性・脆弱性、秘密情報非露出、公開環境の通信保護を公開前に確認する。セキュリティ対策を採用したことと検証済みであることを区別する。

---

## 12. テスト方針

### 12.1 検証の分担

![テスト戦略と各テストの責務](../assets/02-11-testing-strategy.svg)

| テスト               | 技術                                   | 優先対象                                                             |
| -------------------- | -------------------------------------- | -------------------------------------------------------------------- |
| 単体テスト           | Vitest                                 | 入力検証、正規化、世代計算、業務ルール、入口の分岐                   |
| コンポーネントテスト | React Testing Library + Vitest         | 主要フォーム、エラー表示、操作状態、アクセシビリティ                 |
| DB結合テスト         | Vitest + テスト用PostgreSQL            | UNIQUE／FK／CHECK、原子性、同時操作・行ロック、削除後の参照整合性    |
| 外部連携検証         | 実環境・テスト用サービス・必要なモック | Google Books、Resend、R2、CDN、WAF、失敗時の後処理                   |
| E2E                  | Playwright                             | 登録・認証・初回設定、複数アカウントでの推薦連鎖、感想・退会、異常系 |

業務上の危険度を優先し、全関数に形式的なテストを強制しない。モックでDBロック・FK・外部サービスの実動作を証明したと扱わない。Storybookの状態表示は部品の確認であり、実DBやE2Eの代替ではない。

### 12.2 重点検証項目

**最優先**：同日受信組の重複開始防止、前組の未選択手紙による新組開始制限、2択・任意読了登録のON/OFFと原子性・通知抑止、削除交換の無制限・組切替時の資格終了、同一組Bookの重複排除、初回候補0〜2通、連打・複数タブ・通信断での二重配信防止、同時公開、所有者以外の操作拒否、手紙削除・退会後の世代関係維持、宛名の必須・50文字制限、公開／削除状態のCHECK制約。PostgreSQLを使った結合テストで競合を検証する。

**手紙・感想の入力退避の確認項目**：再読み込み後の復元、書籍／読書記録／アカウント間の分離、ログアウト／公開・送信成功後の消去、失敗時の保持、保存領域利用不能時の案内、別タブによる旧データ復活の防止。

**感想のDB・E2Eテスト**：同一読書記録からの二重送信、感想の別手紙ID混入を複合FKで拒否、`ON DELETE SET NULL (reading_record_id)`後の推薦元ID保持、送信直前の読書記録削除・元手紙削除・相手退会・ブロック、送信と通知条件を満たす場合の通知作成の原子性、通信結果不明時の送信状態照会、送信済み感想の読書記録削除後の保持、既送信時の古い入力復元防止。

**通知のDB・E2Eテスト**：受信者退会時の通知CASCADE、発生元退会時のactor SET NULLと他ユーザー宛通知の維持、Book参照中の削除拒否、type CHECK、同一`event_key`重複拒否、他人の通知の既読化拒否、2回目の既読操作で`read_at`を上書きしない、退会後の匿名表示、元Feedback消失時の詳細リンク非表示。

**ブロックのDB・E2Eテスト**：同一組み合わせの二重登録、自分自身のブロック拒否、A→BとB→Aの独立性、解除後の再ブロック、双方の退会時CASCADE、ブロック対象の新規配信除外・通知や感想送信の権限制御。

**初回利用・プロフィールの確認項目**：STEP 1のスキップ成功後に名刺設定を表示しないこと、1冊以上登録した際に任意で名刺を設定できること、読了済み以外の本を名刺に登録できないこと、読書記録削除時に名刺登録だけが解除されること。進捗3値の分岐、途中再開／別端末／直接URLアクセス／戻る操作、書籍と進捗・名刺と進捗の原子性、両STEPの選択あり／なしのスキップ、失敗時の選択保持、11冊目の選択禁止を検証する。STEP 1は再検索時の選択保持を確認する。STEP 2は本人の読了本を一覧表示し、検索・絞り込みUIが表示されないこと、固定選択パネルの開閉で選択と選択順を保持すること、解除後に再選択した本が末尾に追加されることを確認する。名刺のドラッグ＆ドロップ／タッチ・キーボード並び替え、ドロップ後の保存、複数タブからの競合、ID集合不一致時の拒否と表示再取得。

**業務処理の追加重点テスト**：手紙本文の未入力・空白のみ・501文字、JST0時をまたぐ公開時刻と日次カウンター、受信系User行ロックと配信候補`FOR SHARE`の競合、管理者停止手紙の表示禁止・交換・次組開始、同一本の既存`ReadingRecord`の3状態別対応、推薦元の非上書き、読書リスト再閲覧の権限確認、管理者停止・解除スクリプトの権限制限、退会途中失敗のロールバックとR2削除の再試行。

**認証UIの追加重点テスト**：名前・パスワードの長さと文字種、未認証メールのログイン拒否、メール認証リンクの無効／期限切れ拒否と認証済みの有効な使用済みリンクの標準成功扱い、再設定トークンの期限・使い捨て、申請画面でのユーザー列挙防止、再設定成功後の全既存セッションの失効、他端末からの保護リソース拒否、認証エラー時の入力保持・破棄、トークン漏えいの防止を検証する。

**書籍検索・一括登録の追加重点テスト**：ISBN-10／13・ハイフン付き入力の正規化と実API検索、選択領域全体の操作・背景／枠線／チェックの同期・キーボード操作、固定パネルが検索結果やスキップを覆わないこと、未保存選択のアプリ内離脱確認とキャンセル、通常検索の本人所有記録ID・詳細遷移時の認可・共有キャッシュ禁止、成功後の任意の本棚導線、明示検索／日本語IME、10件ずつの追加読み込み、検索結果0件と通信エラーの区別、追加ページ失敗時の結果保持、別検索後の古いレスポンス破棄、書誌情報欠損時の代替表示、行全体の選択と独立した詳細ボタン、読み取り専用詳細モーダル、スキップ成功／失敗時の状態管理を検証する。両画面で選択パネルの初期折りたたみ・展開時解除・検索を跨ぐ保持、通常検索での未登録／`want_to_read`／`finished`の状態別表示と選択拒否、通常検索の全件成功後の画面保持・状態更新、DBの重複競合・途中失敗での全件ロールバック・進捗未更新・結果不明時の再照会を確認する。

**追加の必須検証（確定設計の反映）**：

| 領域           | 重点項目                                                                                                                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 認可・存在秘匿 | 不存在／他人の非公開IDが同一NOT_FOUND、許可された当事者は閲覧可、公開対象の禁止操作、本文・件数等の漏えい防止                                                                                                                                                 |
| ブロック競合   | 逆方向同時登録、登録・解除と配信／感想／通知の先勝ち・後勝ち、ロック待機後の別SQL再照会、FK暗黙ロックと退会・削除の循環、限定的再試行                                                                                                                         |
| 退会           | 確認・再認証・試行予約の境界、パスワード更新とセッション失効の競合、途中障害注入と全件ROLLBACK、本人の非FKトークン清掃、標準削除HTTP遮断、全端末失効、世代維持、結果不明、画像後処理。[09_アカウント退会](api/09-account-deletion.md)第17.15・17.17.3節に従う |
| 画像           | 本文3 MiB／画像2 MiBの境界、Content-Length欠落・不一致、未知・重複フィールド、実体偽装、16MP、向き・透過・アニメーション入力拒否、静止WebP出力、DB／R2失敗と同時更新、非JSON 413／429                                                                         |
| 外部連携・運用 | 実環境の認証レート制限・WAF、Google Books利用条件・通信障害、メール送信完走と失敗監視、CDN TTL／パージ・安全な再実行、環境分離・復旧                                                                                                                          |
| UI・E2E        | PC／スマートフォン、ライト／ダーク、キーボード・タッチ、重要操作の失敗時保持、2アカウント以上で主要推薦フロー                                                                                                                                                 |

**UX再設計の追加検証（未実施）**。認可済みDTOとRSCの本文非露出、本人・進捗・退会例外、Blockの方向別条件と通知3状態、両コミット順・退会・FK・ロック失敗、取得状態と画面遷移を機能別契約に沿って検証する。

### 12.3 テスト基盤と検証記録

**Issue #19の構成**。単体テストはNode.js、UIテストは専用設定のjsdomとReact Testing Library、DB結合テストはNode.jsと専用の実PostgreSQLで実行する。コマンドと配置は[テスト方針](../development/testing.md)を参照。Storybookで部品の表示・操作を独立して確認する。PlaywrightによるE2Eは後続工程。検証範囲は[ADR-019](../adr/0019-ui-and-animation-libraries.md)に記録する。

**2026-11-24の監査記録**

| 項目           | 現状                                                                                                                                                                                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 単体テスト     | pnpm test。vitest.config.mtsはsrc/**/*.test.tsを対象。書誌・入力検証・スキップActionなど                                                                                                                                                                                                                                  |
| 実DB結合テスト | pnpm test:integration。vitest.integration.config.mtsはローカルkoyoriの接続設定からkoyori_testへ切り替え、対象DBを限定。STEP 1スキップServiceの6件成功報告は[PR #12](https://github.com/konyee11/koyori/pull/12)・[PR #13](https://github.com/konyee11/koyori/pull/13)に記録                                               |
| CI             | 2026-11-24時点では型検査・Lint・フォーマット・単体テストをCIで実行。[PR #15](https://github.com/konyee11/koyori/pull/15)にrun #14成功の確認記録がある。その後、[PR #31](https://github.com/konyee11/koyori/pull/31)でPostgreSQL 17結合テストとGitleaksによる秘密情報検査を追加。E2E・本番ビルドのCI導入は後続工程とする。 |
| 未導入／未検証 | RTL、Playwright、Storybook、未実装機能の結合／E2E、外部連携・本番相当環境                                                                                                                                                                                                                                                 |

個別PRの成功報告・CI記録はその時点の対象範囲に限る。この監査ではテストを再実行していない。受け入れ条件を確認した環境・日付・結果・証拠をIssue／PRに残す。一般公開判定は第13.4節に従う。

---

## 13. 開発・デプロイ・運用

### 13.1 開発環境・CI/CD

![CI/CDと一般公開までの流れ](../assets/02-12-ci-cd.svg)

Issue別ブランチ → 実装・ローカル検証 → PR → CI・差分レビュー → Preview確認（導入後） → 原則ユーザーがマージ → 保護されたProductionへ反映する。重要処理のPRではコードに対応する図とテスト結果・未検証事項を記録する。

| 項目             | 方針・現状                                                                                                                                                                                                                                                                  |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| pnpm             | ローカルのmiseとCIのpnpm/action-setupは[package.json](../../package.json)の `packageManager` を参照。CIは `frozen-lockfile` で依存解決                                                                                                                                      |
| Node.js          | ローカルとCIは[mise.toml](../../mise.toml)の26.13.1を参照。Vercelの指定と実環境確認は[Issue #20](https://github.com/konyee11/koyori/issues/20)で扱う                                                                                                                        |
| 現行CI           | `main` へのPushとPRで型検査・Lint・フォーマット・単体・UI・PostgreSQL 18結合テスト、Gitleaksの秘密情報検査を実行。checkoutは `persist-credentials: false`、権限は `contents: read`。[CI定義](../../.github/workflows/ci.yml)・[テスト方針](../development/testing.md)を参照 |
| 追加検証         | E2E・本番ビルドのCI導入は後続工程。変更に必要な実DB・E2E・本番相当の検証は、実施範囲と証拠を記録する                                                                                                                                                                        |
| README・環境変数 | [README](../../README.md)にmise・WebStormの設定とローカル開発手順を記載。`.env.example` にResend用の空の設定例を用意                                                                                                                                                        |
| 共通UI           | Figma／FigJamで設計し、shadcn/ui・Storybookで共通UIを実装・確認する。実装順は[06_実装計画](../roadmap.md)と整合させる                                                                                                                                                       |

CIでは依存インストール前にNode.jsとpnpmの実行バージョンをログ出力する。CI上の確認結果は対象コミットの実行ログで確認する。

### 13.2 環境分離・早期デプロイ

| 環境             | 方針                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| ローカル／テスト | Docker PostgreSQLと専用テストDBを分離。実データ・本番秘密情報を使わない                        |
| Preview          | Vercel Preview用Neonと秘密情報。本番DBを参照しない。PR別DB分離の要否は導入時に判断             |
| Production       | 独立Neonと本番用外部サービス設定。一般公開前はアクセス保護し、第三者の未認証アクセス拒否を検証 |

Vercel Git連携を採用し、MVP完成前でもアクセス制限付き検証用デプロイを許可する。アクセス保護の実環境・契約プランを検証し、安全性のない仮入口を一般公開しない。目標時期・実装順は[06_実装計画](../roadmap.md)第2.1節を正本とする。デプロイ成功は一般公開可能を意味しない。設計判断：[014_アクセス制限付き早期デプロイ方式](../adr/0014-restricted-early-deployment.md)。

### 13.3 DB移行・運用監視・復旧

- Drizzle Kitでマイグレーションを管理する。列指定ON DELETE SET NULL (reading_record_id)は手書きSQLで追加し、再生成でも失われないよう検証する。現段階は環境ごとに手動で適用する。本番適用前に破壊的変更・既存データへの影響・バックアップ／復旧・ロールバック方針を確認する。自動化は将来、必要性に応じて再検討する。手順と現行の保持期間は[運用手順](../development/operations.md)を参照する。
- Sentryによる例外監視とVercel標準ログを併用する。機密情報の除外、アラート・障害対応、料金・利用枠を公開前に検証する。現時点では導入済みとは扱わない。
- R2・CDNはDB Tx外で処理する。コミット直後のプロセス停止も含め、未完了対象の安全な保全・手動再実行を公開前に確定する。追加Outboxテーブル等は採用済みではない。
- 管理者スクリプトの権限・監査ログ、デモアカウント保護、通知保持・退会試行記録清掃、利用規約・プライバシーポリシー、Google Books利用条件を公開前に確認する。

### 13.4 一般公開の判定

正式な品質判定は[01_要件定義](../requirements.md)第18章・[06_実装計画](../roadmap.md)および[品質判定Issue #10](https://github.com/konyee11/koyori/issues/10)を用いる。確定MVP、認証・認可・機密情報保護、実DB整合性・競合、退会・画像後処理、主要E2E、外部連携・環境分離、監視・復旧を確認する。

各条件は対象環境・実施日・結果・証拠リンクを記録できた場合のみ完了とする。CI成功・PRマージ・Issue自動クローズだけで実DB／E2E／本番検証を完了扱いにしない。必須条件不足・未決定の公開阻害要因があれば一般公開を延期する。公開日より安全性を優先する。

---

## 14. 未決定事項・検証待ち

業務仕様の未決定事項は[01_要件定義](../requirements.md)第19章、詳細契約は各正式設計書、実装進捗・検証結果は[06_実装計画](../roadmap.md)とGitHub Issues／PRを正本とする。以下は基本設計上の管理区分であり、確定済みの条件を未決定に戻さない。

### 14.1 実装時に具体化する事項

| 領域         | 未決定・具体化対象                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| UI・UX       | ADR-019の確定方針に沿ったレイアウト・最小限のトークン・個別部品・テーマ実装の具体化、保存不能／競合の確定済み表示の実装・検証   |
| ブラウザ退避 | 04B確定済みのlocalStorage・30日・Web Locks APIの具体実装、消去競合・互換性・E2E検証                                             |
| 受信・統計   | 補償交換APIのレート制限、停止解除と交換の表示、一覧・直接読者のページング、具体SQL・追加索引・性能                              |
| 書誌取得     | 一括登録の外部再検証は最大5並列・2グループ、自動再試行なしで確定。その他の書誌取得の並列度・再試行は個別設計で定める（第9.1節） |
| 画像         | sharp固定版、上限付きmultipart解析方式、実行環境の互換性                                                                        |
| 開発基盤     | Vercelのランタイム指定と実環境確認（Issue #20）、E2E・本番ビルドのCIへの組み込み方                                              |

### 14.2 一般公開前に決定する運用事項

| 領域       | 未決定事項                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------- |
| DB・配備   | Pool設定の実機調整、PreviewのPR別DB分離、マイグレーション・バックアップ保持・復旧・保護設定 |
| 画像       | 画像用サブドメイン・DNS・URL移行、失敗対象を安全に保全・特定して再実行する方法              |
| 管理・監視 | 管理者操作権限・監査ログ・停止解除手順、監視・障害対応・デモアカウント保護                  |
| データ保持 | 通知保持期間、退会再認証試行記録の清掃・最長保持期間                                        |
| 公開       | 利用規約・プライバシーポリシー、Google Books利用条件への適合、初回公開範囲                  |

### 14.3 確定済み設計の検証待ち

DBの主要物理構造、排他方式、認証基盤、退会方式、画像制約・TTL・WAF値、共通ActionResult、オンボーディング進捗等は採用済み。未実装・未検証のものを新規判断として扱わない。具体SQL、実DB制約・競合・復旧、認証・全セッション失効、画像後処理、実環境のキャッシュ・外部サービス、全主要UI／E2Eは第12章と品質判定Issueに従い検証する。

### 14.4 現行実装との整合性確認事項

Node.js／README／環境変数サンプル、STEP 1スキップActionの共通返却契約、初期HTML言語・メタ情報、退会時の明示設定と標準削除入口の遮断を後続工程へ引き継ぐ。ReadingRecordのDB基盤はIssue #16・PR #22で実装・マージ済み。業務Service・E2Eは後続。参照先が未実装の必須複合FKは後続Issueで追加・実DB検証し、検証完了前に非NULLの推薦元を書き込む業務処理を公開しない。これらを設計書の編集だけで解消済みと扱わない。

---

## 付録｜関連資料・設計判断記録

- [01_要件定義](../requirements.md)・[03_データベース設計](database.md)・[04_画面設計](ui.md)・[05_API設計](api/README.md)・[06_実装計画](../roadmap.md)
- [001_アーキテクチャの選定](../adr/0001-architecture.md)・[002_認証基盤の選定](../adr/0002-authentication-platform.md)・[003_データベース接続方式](../adr/0003-database-connections.md)・[004_書誌情報の管理方式](../adr/0004-book-metadata.md)・[005_アカウント退会方式](../adr/0005-account-deletion.md)・[006_プロフィール情報の管理方式](../adr/0006-profile-data.md)・[007_受信組と配信履歴の管理方式](../adr/0007-delivery-batches-and-history.md)・[008_排他制御と冪等性の実現方式](../adr/0008-locking-and-idempotency.md)・[009_手紙削除後の推薦連鎖の維持方式](../adr/0009-recommendation-chain-after-letter-deletion.md)・[010_プロフィール画像のアップロード・変換方式](../adr/0010-profile-image-upload-and-conversion.md)・[011_プロフィール画像の配信・キャッシュ管理方式](../adr/0011-profile-image-delivery-and-cache.md)・[012_手紙・感想のブラウザ内入力退避方式](../adr/0012-browser-input-recovery.md)・[013_非公開情報の存在秘匿方式](../adr/0013-concealing-private-resource-existence.md)・[014_アクセス制限付き早期デプロイ方式](../adr/0014-restricted-early-deployment.md)

**再構成前の基本設計書（2026-11-24時点）**（移行対象外の旧版）。旧版には比較表、接続コード例、就職活動向け説明例、更新履歴が含まれる。現行仕様は本書・各正式設計書を参照する。

> **2026-11-25仕様更新**：受信2択・任意読了登録への変更理由は[016_受信時の選択と任意読了登録](../adr/0016-receive-selection-and-optional-reading-record.md)を参照。旧3択・既読再抽選は廃止。補償交換は維持。
