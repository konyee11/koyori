# テスト方針

利用者への影響、データ破損や権限逸脱の可能性、障害時の復旧の難しさを基に検証を選ぶ。変更に応じて単体・実DB結合・E2E・手動確認を組み合わせる。

## テストの責務と導入状況

| 手段                           | 確認すること                                             | 現状                                                                                              |
| ------------------------------ | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| TypeScript                     | 型の整合性                                               | `pnpm typecheck`                                                                                  |
| ESLint・Prettier               | コード品質・書式                                         | `pnpm lint`、`pnpm format:check`                                                                  |
| Vitest単体                     | 業務ルール、入力検証、データ変換                         | `pnpm test`（Node.js）                                                                            |
| 実PostgreSQL結合               | DB制約、行ロック、トランザクション、競合                 | `pnpm test:integration`（Node.jsと専用の実PostgreSQL）。STEP 1スキップとReadingRecordのテストあり |
| GitHub Actions                 | 継続的な品質検証                                         | `main`へのPushとPRで型検査・Lint・フォーマット・単体・UI・実DB結合テスト・秘密情報検査を実行      |
| Storybook                      | アプリと独立した部品の表示・状態・手動操作               | `pnpm storybook`、`pnpm build-storybook`。代表Storiesは実DB・認証の秘密情報に依存しない           |
| React Testing Library + Vitest | 利用者の操作とUIの振る舞いの回帰                         | `pnpm test:ui`（jsdom）。Button・Dialogを対象                                                     |
| Playwright                     | 実ブラウザ・サーバーを通るE2Eフロー                      | `pnpm test:e2e`（Chromium）。ログイン画面の表示と主要認証フローを検証                             |
| Preview／Production相当環境    | 実外部サービス、アクセス保護、環境差、ビルド・監視・復旧 | [Issue #20](https://github.com/konyee11/koyori/issues/20)以降で整備・検証予定                     |

[CI](../../.github/workflows/ci.yml)の `quality` ジョブは、ロックファイルを固定して依存関係を導入し、既存の品質チェック、`UI Test`ステップ（`pnpm test:ui`）、PostgreSQL 18の結合テストを実行する。ジョブごとに専用の `koyori_test` を用意し、一時的な接続設定を既存ガードに通したうえで、Drizzleのマイグレーションと結合テストを実行する。本番ビルド・主要E2Eは今後の拡張対象とする。

secret-scan ジョブは、PR・Pushで追加されたコミットのパッチを、マージコミットの差分も含めてGitleaksに渡す。履歴と検査の完了を確認できない場合はジョブを失敗させ、検出内容はログやレポートに残さない。CIの権限は必要最小限とする。

### 実行環境と配置

- 単体は [vitest.config.mts](../../vitest.config.mts) で `src/**/*.test.ts` を実行する。
- UIは [vitest.ui.config.mts](../../vitest.ui.config.mts) で `src/**/*.test.tsx` を実行する。[tests/ui/setup.ts](../../tests/ui/setup.ts) でjest-domのマッチャーを追加し、各テスト後に `cleanup` する。
- 実DB結合は [vitest.integration.config.mts](../../vitest.integration.config.mts) で `tests/integration/**/*.test.ts` を実行する。
- Storybookは `src/**/*.stories.tsx` を読み、アプリと同じ [globals.css](../../src/app/globals.css) で部品の表示・状態を確認する。UIテストは操作の回帰を検知する。実ブラウザ・サーバー・DBを通る操作はPlaywright E2Eで検証する。

### 依存関係の更新・監査

[Dependabot](../../.github/dependabot.yml)でnpm依存関係とGitHub Actionsのバージョン更新を週次で確認する。現行のpnpm 12が出力する2文書形式のロックファイルでは、バージョン更新は利用できる一方、依存グラフに基づくアラートとセキュリティ更新には制約がある。必要に応じ、ローカルで `pnpm audit` を併用する。[GitHubのpnpm対応範囲](https://docs.github.com/en/code-security/reference/supply-chain-security/supported-ecosystems-and-repositories#pnpm)

[pnpm-workspace.yaml](../../pnpm-workspace.yaml) の `minimumReleaseAge: 1440` と `minimumReleaseAgeStrict: true` で公開後24時間未満の版を制限し、既存の `allowBuilds` を維持する。Issue #19の依存変更に `overrides` や脆弱性の監査除外は含まれない。Issue #19のユーザー共有監査では `pnpm audit` にModerate 1件が残り、`pnpm audit --prod` では既知の脆弱性の検出はなかった。対象の `esbuild 0.18.20` にはBetter Authに関連する依存経路もあるため、本番での影響はこの監査結果だけでは判定できない。残存リスクは[Issue #50](https://github.com/konyee11/koyori/issues/50)で管理する。

## テスト規約

- 単体・UIテストとStoriesは対象コードの近くに置く。E2Eは`tests/e2e/`に配置する。
- 正常系・異常系・境界値・認証認可・競合から、失敗した場合の影響が大きいケースを優先する。テストケースの説明は日本語、識別子は英語とする。
- 正式仕様に基づいてテストの期待値を決める。AIが失敗を隠すためにテストを削除・スキップしたり、期待値を無断で変更したりすることを禁止する。
- 重要な業務ロジックではテスト先行を活用し、不具合修正では再現テストを優先する。全機能への厳格なTDDは求めない。
- 必要な依存だけをモック化する。テストデータを隔離し、CIを含むテストで本番データ・実ユーザーデータ・本番の秘密情報を使わない。テストの実行順や以前の実行状態に依存させず、再現性と回帰防止を重視する。
- 数値的なカバレッジ目標や、すべての関数を形式的にテストする要件は設けない。

## 実PostgreSQL結合テスト

[ローカル開発手順](../../README.md#ローカル開発)でDocker ComposeのPostgreSQL 18を起動する。`.env.local`にはローカル開発DB `koyori` の接続情報を設定する。接続先ガードはPostgreSQLのURL、`localhost`または`127.0.0.1`、既定ポートまたは5432、DB名`koyori`を確認したうえで、接続先DB名を`koyori_test`へ切り替える。Drizzle KitとVitestのテスト用設定は、どちらも`.env.local`から`DATABASE_URL`を直接読み、上記の検証と切り替えを行う。接続情報の取得元は`.env.local`に固定される。[Vitest結合テスト設定](../../vitest.integration.config.mts)・[Drizzleテスト用設定](../../drizzle.test.config.ts)

`koyori_test`が存在しない場合は一度だけ作成する。

```bash
docker compose --env-file .env.local exec db createdb -U koyori koyori_test
```

テスト用設定で既存のマイグレーションを適用し、結合テストを実行する。

```bash
pnpm exec drizzle-kit migrate --config drizzle.test.config.ts
pnpm test:integration
```

各テストは専用の行を作り、作成したIDに基づいて個別に削除する。競合は複数コネクションで検証し、ロック待機・解除後の結果や、エラー時のロールバックを確認する。

## P06-A 読了本の一括登録で追加する検証

- 単体・HTTP／Action契約。0／1／10／11冊、重複、Volume IDの境界と不正文字、トークンの欠落・128／129文字、期限境界、改変・本人不一致・別Volume ID・用途／バージョン不一致・署名長の不一致・32バイト未満の鍵を含む設定不備。書誌型、従来のGET認証・応答・`private, no-store`と、検証済み書籍へのトークン付与も確認する。
- 外部再検証。全件有効なら0呼び出し、混在時は必要な書籍のみ。最大5並列・2グループ、失敗グループの全結果を待って次グループを中止、個別8秒と自動再試行なし。不存在・Koyori側枠不足・Google側429／不正応答／タイムアウト・内部エラーを区別する。
- 隔離した実PostgreSQL。GETと一括登録の共通枠、残枠不足での全拒否、同時予約・期限切替・退会によるカウンター削除、予約後失敗時にも枠が残ること、外部検証失敗時の業務書き込みなし、対象書籍に既登録（両状態）が混在する場合の全拒否、対象外の既登録は判定に含めないこと、Bookの並行作成・既存行再利用、別ユーザーの独立性、ReadingRecord途中失敗と競合の全件ロールバックを確認する。通常登録では進捗不変、後続のSTEP 1接続時は進捗更新と保存の原子性・スキップ競合を確認する。
- 成功DTOと結果不明。DBコミット確認後のDTO、競合・結果不明時の既存詳細GETによる対象書籍の本人状態再照会、盲目的な再送の抑止を確認する。後続の画面接続では成功DTOで表示を更新でき、成功確認のみのGoogle Books再取得が発生しないことを確認する。

本節は今後の検証項目。[Issue #61](https://github.com/konyee11/koyori/issues/61)の実装時に、モック・実DB・外部実通信の証拠を区別する。

## Playwright E2E

初回はローカルPostgreSQLにE2E専用のデータベースとログインロールを作成する。ロールにクラスタの管理権限は付与しない。

```bash
docker compose --env-file .env.local exec db createuser -U koyori --pwprompt --no-superuser --no-createdb --no-createrole --no-inherit koyori_e2e
docker compose --env-file .env.local exec db createdb -U koyori --owner=koyori_e2e --template=template0 koyori_e2e
docker compose --env-file .env.local exec db psql -U koyori -d postgres -c 'REVOKE ALL ON DATABASE koyori_e2e FROM PUBLIC'
```

リポジトリ直下のGit管理外ファイル `.env.e2e.local` を権限 `600` で作り、`KOYORI_E2E_DATABASE_URL=postgresql://koyori_e2e:<URLエンコード済みパスワード>@127.0.0.1:5432/koyori_e2e` を設定する。URLは専用ファイルから読み、通常の `DATABASE_URL` は使わない。

```bash
KOYORI_E2E=1 pnpm exec drizzle-kit migrate --config=drizzle.e2e.config.ts
PLAYWRIGHT_SKIP_BROWSER_GC=1 pnpm exec playwright install chromium
pnpm test:e2e
```

Playwrightが `KOYORI_E2E=1` と `NODE_ENV=production` を設定し、`127.0.0.1:3100` でビルド済みのNext.jsを起動・終了する。ポートを空けてから実行する。接続ガードはローカルの `koyori_e2e` DB・専用ロールのみ許可する。認証シークレットは起動時に生成し、通常のdotenvファイルとシェルの外部サービス資格情報はサーバーに渡さない。E2EモードではResendへの送信を拒否する。

Chromiumの1 workerで、保護画面の認証、実ログイン・ログアウト、初回設定への誘導とSTEP 1スキップを検証する。メール送信を避けるため、メール認証済みのテストアカウントを専用DBに準備する。各テストが作成したユーザー、関連するセッションとアカウント、レート制限のテスト行は終了後に削除する。認証状態はファイルへ保存せず、トレース・動画・スクリーンショットも既定で無効にする。認証状態の保存用 `playwright/.auth/`、テスト結果、レポートはGitの管理対象外とする。

新規登録・メール認証・パスワード再設定のブラウザ検証と、Firefox・WebKitの確認は後続作業とする。

## UX再設計の検証（実装工程で実施）

- Storybook／UIではP03のナビの0〜3件、資格とHaloの独立、未接続・状態不明、両テーマ、読み上げ、連続操作・フォーカス・Reduced Motionを確認する。P09で実際の受信状態を接続して開封・選択・削除・停止・交換を確認する。
- 実PostgreSQLでは本人・現在のReadingRecord／Bookの取得境界、必須複合FK、再登録時の非再紐付け、元Letter削除後の感想、Blockをページング前に適用した件数・直接ID認可を検証する。開封／既読化とBlockの両コミット順、日時保持、本人User消失、退会・暗黙FK・デッドロック・タイムアウトも対象とする。
- E2Eでは執筆資格と公開資格、通知の通常・遷移先消失・Block非表示、匿名化、解除後の表示、古い応答・再取得失敗、タブ・直接URL・戻る／進む、URL読取やprefetchによる開封非発生、送信側の開封情報非露出、通常画面の進捗ゲートと退会専用確認の例外を検証する。

期待値は[画面設計](../design/ui.md)・[API設計](../design/api/README.md)・[ADR-020](../adr/0020-routing-and-ui-state.md)・[ADR-021](../adr/0021-block-visibility.md)を参照する。

## 品質ゲート

- 認証・認可は直接のAction／HTTP呼び出しも対象とし、本人・所有権・進捗や権限を越える操作を拒否できることを確認する。DB整合性は制約・競合・ロールバックを実DBで検証する。
- 退会は再認証・全セッション失効・単一DBトランザクションの原子性を検証する。画像はDB確定後の外部後処理と、途中停止・失敗後の安全な再実行まで確認する。詳しい必須条件は[実装計画の品質ゲート](../roadmap.md#5-実装公開までの検証基準品質ゲート)に従う。
- PRやIssueに対象環境、実施日、結果、証拠へのリンクを残す。CI、実DB、E2E、本番相当環境はそれぞれの実施結果を記載し、未実施・未検証項目には理由と対応先を添える。
- 一般公開は[Issue #10](https://github.com/konyee11/koyori/issues/10)で判定する。必須項目の証拠が不足している場合は公開を延期する。
