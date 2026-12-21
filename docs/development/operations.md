# Koyori 運用手順

保護付き Preview／Production の設定、配備、移行、復旧を扱う。開発の役割とマージ条件は[開発ワークフロー](workflow.md)、検証の選び方は[テスト方針](testing.md)を参照する。

## 1. 運用原則

| 環境              | DBと用途                                                                                            |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| Local Development | Docker Compose の PostgreSQL で開発DB `koyori` を使う。                                             |
| Local Test        | 専用DB `koyori_test` を使う。ローカルでは開発DBと名前を分離し、CIではジョブ専用のPostgreSQLを使う。 |
| Preview           | 保護付きVercel Previewと専用のNeonプロジェクト、Preview用の秘密情報を使う。                         |
| Production        | 保護付きVercel Productionと独立したNeonプロジェクト、Production用の秘密情報を使う。                 |

- Local Development／Local TestにはクラウドのDB資格情報や実ユーザーデータを持ち込まない。PreviewからProductionのDBを参照しない。
- Vercel Authenticationの `All Deployments` を適用し、ログインを必須にする。対象URLへのアクセスが保護されることと、共有リンク・例外・automation bypassによる意図しないアクセスがないことを確認する。保護が成立しない場合は第三者に公開しない。
- 保護付きデプロイの成功と一般公開の判定は別に記録する。一般公開は[P15](../roadmap.md#p15一般公開判定公開)／[Issue #10](https://github.com/konyee11/koyori/issues/10)で公開可と判定し、ユーザーが最終承認した後に行う。[ADR-014](../adr/0014-restricted-early-deployment.md)

## 2. インフラ構成

| サービス                      | 現行の構成                                                                                |
| ----------------------------- | ----------------------------------------------------------------------------------------- |
| Vercel Hobby                  | GitHub連携でPreview／Productionを配備する。Production branchは `main`。                   |
| Neon Free                     | Preview／Productionで独立したPostgreSQLプロジェクトを使う。                               |
| Resend Free                   | 認証メールとパスワード再設定メールに使う。                                                |
| Google Books API              | 書籍の検索・詳細取得Serviceで利用する。Vercel実ランタイムとアプリ画面を通した統合は後続。 |
| GitHub Actions                | 品質検証と秘密情報検査を実行する。                                                        |
| Docker Compose／PostgreSQL 18 | ローカル開発・結合テストに使う。[起動手順](../../README.md#ローカル開発)                  |

NeonとVercelのFunctionsの実行リージョンはシンガポールを使う構成。ビルドリージョンは別にBuild Logsで確認する。ローカルとCIはNode.js 26.13.1を使い、Vercelは26.xを設定している。VercelのNode.js実パッチは未確認。Vercelでpnpm 12.16.1のビルド実績がある。

R2・CDN・Sentryは導入予定。契約内容・保護機能・無料利用枠はサービス側の最新の管理画面で確認する。

## 3. 環境変数と秘密情報

| 環境変数                         | 区分   | 用途・適用先                                                                              |
| -------------------------------- | ------ | ----------------------------------------------------------------------------------------- |
| `KOYORI_PREVIEW_DB_HOST`         | Config | Preview Neonの許可Directホスト名。Preview／Productionの両方に同じ基準値を設定する。       |
| `KOYORI_PRODUCTION_DB_HOST`      | Config | Production Neonの許可Directホスト名。Preview／Productionの両方に同じ基準値を設定する。    |
| `DATABASE_URL`                   | Secret | 各環境のNeonアプリ用Pooled接続URL。                                                       |
| `BETTER_AUTH_SECRET`             | Secret | 各環境のBetter Authの署名等に使う秘密値。                                                 |
| `BETTER_AUTH_URL`                | Config | Productionで認証リンク等の基準となる保護付きアプリURL。Previewでは自動解決するため不要。  |
| `RESEND_API_KEY`                 | Secret | 各環境のメール送信用キー。                                                                |
| `RESEND_FROM_EMAIL`              | Config | 各環境で使用を許可された送信元。                                                          |
| `GOOGLE_BOOKS_API_KEY`           | Secret | 各環境の書誌Serviceがサーバー側で使用するキー。                                           |
| `BOOK_REGISTRATION_PROOF_SECRET` | Secret | P06-A実装の配備時に使用する、書籍検証トークン専用のサーバー側署名鍵。環境ごとに分離する。 |

許可ホストの2値は接続URLから独立した共通の基準情報として管理する。残る設定は対象環境ごとに管理し、資格情報は環境ごとに発行する。管理用Direct URLはローカルの移行設定に置き、Vercelに登録しない。

Previewの認証基準URLはVercelのシステム環境変数 `VERCEL_BRANCH_URL` から `https://` 付きのURLを構築し、Better Authの `baseURL` に明示する。Vercelのシステム環境変数へのアクセスを有効にする。値が未設定または不正な場合は処理を停止する。旧Preview用の `BETTER_AUTH_URL` が残っていても優先しない。認証検証には当該ブランチのURLを使い、デプロイ固有URLでの認証は対象外とする。リクエスト由来のホスト名・任意のサブドメインの信頼は追加しない。Production、ローカル、E2Eの認証基準URLは従来どおり設定する。[Vercelのシステム環境変数](https://vercel.com/docs/environment-variables/system-environment-variables#vercel_branch_url)

秘密情報を含むローカルファイルはGit管理対象外とし、権限を `600` にする。接続URL、秘密値、認証トークン、個人情報を文書・Issue・PR・ログに記録しない。

P06-A配備時は認証用秘密鍵と別の`BOOK_REGISTRATION_PROOF_SECRET`を対象環境に設定する。HMACに渡す鍵は32バイト以上とする。未設定・32バイト未満・不正値は内部エラーとなる。切替後に旧鍵の発行分を検証できない場合は、登録時に対象書籍を外部再検証するため、一時的なGoogle Books利用量の増加を確認する。実環境の値や発行済みトークンをログ・文書・CI出力へ載せない。

新旧の資格情報を併用できる場合は、①新規発行、②対象環境の設定更新、③保護付き再デプロイ、④動作確認、⑤旧資格情報の失効の順で行う。`BETTER_AUTH_SECRET` の変更は既存セッションや発行済みリンクの有効性に影響し得る。DBパスワード変更時は既存のPool接続と新規接続の両方を考慮する。いずれも旧デプロイの稼働や切り戻しへの影響を確認する。併用できない場合は切り替えと復旧の手順を事前に決める。漏洩時は被害抑制を優先し、必要に応じて先に失効する。新たな秘密管理サービスや自動ローテーションは導入しない。

## 4. デプロイ

1. GitHub Flowに従って作業ブランチからPRを作成する。
2. 最新コミットの必須CI（`quality`・`secret-scan`）と保護付きPreviewのアクセス制御・変更箇所の動作を確認する。
3. レビュー会話を解決し、`main` との整合を確認してユーザーの承認を得る。
4. DBの変更があれば、Productionの自動配備が始まる前にマイグレーションとの順序を決める。既存版と新しいスキーマの互換性を確認し、後方互換性がない変更は個別に移行・切り替えを計画する。
5. ユーザーがMerge commit方式でマージする。`main` からProductionへの反映後、対象コミット、アクセス保護、変更箇所と主要機能、ランタイムログを確認する。

旧アプリが新しいスキーマでも正常に動作し、新アプリが追加スキーマを必要とする場合（例として、旧アプリが参照しない新規テーブルの追加）は、次の順で進める。

1. Previewで移行と動作を検証し、PRレビューと必須CIを完了してユーザーの承認を得る。
2. [Productionの手順](#production)で手動マイグレーションを実行する。適用成功と旧アプリの正常性を確認する。マイグレーションが失敗した場合はマージを中止する。
3. ユーザーがPRをマージする。Productionの自動デプロイ後に新アプリの正常性を確認する。

環境変数の更新後は対象環境で保護付き再デプロイを実行する。設定不足でビルドが失敗したときは、対象環境と必須設定を確認して修正し、接続ガードを有効にしたまま再デプロイする。

## 5. DBマイグレーション

スキーマ変更 → SQL生成・レビュー → Local Development → Local Test／CI → Preview → PRレビュー・承認 → Productionへの安全な適用とデプロイ → 動作確認の順に進める。現段階では環境ごとに手動で適用する。[DB設計](../design/database.md#13-マイグレーション検証)・[ADR-003](../adr/0003-database-connections.md)

| ローカルファイル                | 用途                                                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------ |
| `.env.local`                    | ローカル開発用の `DATABASE_URL`。テスト用設定は開発DBを検証してから `koyori_test` に切り替える。 |
| `.env.migrate.preview.local`    | Preview管理用Directの `DATABASE_DIRECT_URL`。                                                    |
| `.env.migrate.production.local` | Production管理用Directの `DATABASE_DIRECT_URL`。                                                 |
| `.env.migrate.hosts.local`      | 資格情報から独立した両環境の許可Directホスト。Vercel側と同じ変数名を使う。                       |

Neon Consoleで対象のプロジェクト・ブランチ・DB `koyori` を確認する。アプリ用は `koyori_app`／Pooled、移行管理用は `neondb_owner`／Directを選んで別々に取得する。両環境のDirectホスト名をURLとは独立した許可ホスト設定と照合する。Pooledのホストは、ガードが対象環境の許可Directホストから求める `-pooler` 付きのホストと一致させる。

取得したURLはクエリを `sslmode=verify-full` の1項目に整える。`channel_binding` などの追加クエリを除き、ホスト名・DB・ロール・資格情報とそのエンコードを維持する。アプリ用Pooled URLはVercelの対象環境のみ、管理用Direct URLは対応するローカルファイルのみに保存して、保存先の環境と接続方式を確認する。Vercelのアプリ用Poolでは `enableChannelBinding` が有効。実通信での成立・必須化は未検証で、管理用Directは別経路として確認する。

リポジトリのルートから実行する。ローカルDBとツールの準備は[README](../../README.md#ローカル開発)、テストDBの作成は[テスト方針](testing.md#実postgresql結合テスト)を参照する。

### SQL生成

```bash
pnpm exec drizzle-kit generate --config=drizzle.config.ts
```

### Local Development

```bash
pnpm exec drizzle-kit migrate --config=drizzle.config.ts
```

### Local Test

```bash
pnpm exec drizzle-kit migrate --config=drizzle.test.config.ts
```

### Local E2E

[Playwright E2Eの準備](testing.md#playwright-e2e)に従ってローカルの `koyori_e2e` DBと同名の専用ロールを用意する。専用ロールで適用し、接続情報は `.env.e2e.local` の `KOYORI_E2E_DATABASE_URL` から読み込む。

```bash
KOYORI_E2E=1 pnpm exec drizzle-kit migrate --config=drizzle.e2e.config.ts
```

### Preview

```bash
KOYORI_MIGRATION_TARGET=preview \
pnpm exec drizzle-kit migrate --config=drizzle.cloud.config.ts
```

### Production

適用前に、移行履歴と対象SQL、既存データへの影響、スキーマ互換性、復元可能期間、復旧方法を確認する。実行後は移行履歴・スキーマと主要フローを確認し、対象環境・コミット・結果を記録する。

```bash
KOYORI_MIGRATION_TARGET=production \
KOYORI_CONFIRM_PRODUCTION_MIGRATION=production \
pnpm exec drizzle-kit migrate --config=drizzle.cloud.config.ts
```

Productionへの `drizzle-kit push` と自動マイグレーション、適用済みマイグレーションの無断変更、Preview未検証の変更のProduction適用、失敗原因・適用状態を確認しない再実行、接続ガードの迂回を禁止する。

## 6. バックアップと復旧

Preview／ProductionでNeonのPITRを利用する。Neon Freeの履歴保持は最大6時間で、変更履歴はプロジェクトあたり1 GBが上限。書き込み量によっては、実際の復元可能期間が6時間より短くなる。PITRはNeon内で期間内の状態を復元する機能であり、独立した長期バックアップは別途必要性を評価する。[NeonのHistory window](https://neon.com/docs/introduction/plans#history-window)

1. 障害の内容、影響するデータと環境、発生時刻を確認する。
2. 影響拡大や追加のデータ損失を防ぐため、必要に応じて書き込みを停止する。
3. Neon Consoleで設定上のHistory Windowと実際の最古の復元可能時点を確認し、必要な復元時点を選べるか確かめる。
4. 対象プロジェクト内で、復元時点を指定して独立した復元用ブランチを作成する。
5. 復元用ブランチのスキーマ、移行履歴、データ整合性を確認する。
6. 必要なデータだけの復旧や切り替えの方法を判断する。復元時点以降の正常なデータが失われる可能性、アプリとDBスキーマの互換性、接続ガードと許可ホストの整合を確認する。
7. ユーザー承認後に復旧を実施する。
8. 主要フローとデータの正常性を確認してから、不要な復元用ブランチを安全に削除し、作業結果を記録する。

アプリのデプロイ切り戻しはアプリ版を戻す操作で、DBの復元はデータとスキーマに影響する。アプリ単体で切り戻せるかを先に確認する。Preview／Productionの独立ブランチでの復元試験は実施済み。Production本体の直接巻き戻し、Vercelから復元ブランチへの切り替え、障害時のRTO・RPOは未検証。一般公開前に保持期間と復旧要件を再評価する。

## 7. 監視と利用枠

| サービス       | 標準画面・ログで確認する項目                     |
| -------------- | ------------------------------------------------ |
| GitHub Actions | CI失敗、秘密情報検出                             |
| Vercel         | HTTP 500系、DBエラー、CPU、メモリ、利用枠        |
| Neon           | 接続数、接続待機、デッドロック、Compute、Storage |
| Resend         | 配信失敗、バウンス、送信上限                     |
| Google Books   | 429、5xx、タイムアウト、API利用枠                |

PR・Push時はCI、デプロイ直後は主要機能とログを確認する。利用枠は開発期間中は週1回程度、一般公開直後は原則毎日、障害発生時は随時確認する。

Koyoriの利用枠監視基準は、70%未満を通常、70%以上90%未満を注意、90%以上を警戒とする。外部サービスの正式な制限は管理画面で確認する。APIキーを環境で分けても、ResendのアカウントやGoogle Cloudプロジェクトの利用枠は共有され得る。自動で有料プランに移行しない。

## 8. 障害対応

対象環境、対象コミット、発生時刻、影響範囲を確認し、作業と復旧結果を記録する。ログ・証跡に機密情報や個人情報を含めない。

| 障害                                 | 初動と復旧                                                                                                                                               |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vercelのビルド・デプロイ失敗         | Build Logsと対象コミット・環境を確認する。設定不足なら対象の値を確認し、保護を維持して再デプロイする。                                                   |
| アプリケーションの不具合             | ランタイムログ、直近の差分、再現条件を確認する。影響を抑え、DBとの互換性を確認して修正または保護付きデプロイを切り戻す。                                 |
| DB接続・TLS・Pool障害                | 対象環境、許可ホストとの照合、TLS証明書検証、Neonの接続数・待機・稼働状況を確認する。アイドル接続異常は既存Poolの `error` イベントが固定文言で記録する。 |
| マイグレーション失敗                 | 対象環境、移行履歴、スキーマとデータの適用状態を照合する。原因と状態を特定してから、修正・再実行・復旧を判断する。                                       |
| データの誤更新・消失                 | 追加の書き込みを必要に応じて止め、影響範囲と復元可能な時点を確認して復旧手順に進む。                                                                     |
| Resendの配信失敗・バウンス・送信上限 | 配信ログ、利用枠、送信元の許可と送信先を確認する。原因解消後、認証メールの再送やパスワード再設定の正規の再申請フローを使う。                             |
| Google Booksの429・5xx・タイムアウト | API利用枠、上流の稼働状況とログ、発生範囲を確認する。連続した再実行を抑え、利用枠や上流の復旧を確認してから再確認する。                                  |
| 秘密情報漏洩                         | 影響を受けた資格情報と環境、旧デプロイを特定する。必要に応じて先に失効し、利用履歴を確認して資格情報の更新と保護付き再デプロイを行う。                   |

DB書き込みとメール送信は無条件に自動再試行しない。COMMITの成否が不明な場合は、既存状態を確認してから再試行や復旧を判断する。

## 9. 検証証拠と残課題

接続ガード、保護付きPreview、Neon接続・移行の証拠は[PR #48](https://github.com/konyee11/koyori/pull/48)と[CI #52](https://github.com/konyee11/koyori/actions/runs/47356578532)を参照する。マージ後の `main` は[CI #53](https://github.com/konyee11/koyori/actions/runs/47362586217)で検証されている。受け入れ条件と残課題は[Issue #20](https://github.com/konyee11/koyori/issues/20)で追跡する。

### Production検証（2026-12-05 JST）

以下は対象 `main` `8bdc904` についてのユーザー共有記録。資料整備時の独立再実行は行っていない。

- 初回自動デプロイは許可ホスト設定不足をガードが検知して失敗した。環境変数の登録後、保護付きProductionデプロイに成功した。
- 新規登録、メール認証、ログイン・ログアウト、セッション管理、パスワード再設定を確認した。旧パスワードの拒否、既存セッションの失効、使用済み再設定リンクの拒否、ログイン制限と解除後の復帰を確認した。
- Preview／Productionのユーザーデータの分離と、DBへの認証データ保存を確認した。Production用Resendキーで認証メールと再設定メールが各1通Deliveredだった。
- Production用Google Booksキーを用いたローカル実通信で、検索結果10件、詳細取得、Volume ID一致、HTTPS表紙画像取得を確認した。
- Vercel・Neon・Resend・Google Booksの標準監視画面と利用状況を確認した。

### Production復元試験

ユーザー共有記録では、History Window 6時間のProductionから独立した復元用ブランチを作成し、`public` の7テーブル、マイグレーション履歴3件、ユーザー1件、メール認証済み1件、認証アカウント1件を確認した。元Productionの件数に変化はなかった。復元用ブランチの削除はユーザー報告による。正確な復元時点は未確認。

### 未検証事項

- Vercelにログイン済みで権限を持たない別アカウントのアクセス拒否と、VercelのNode.js実パッチ。
- Vercel実ランタイムでのDB接続障害・アイドル接続の異常切断。複数インスタンスでの接続上限・負荷、認証レート制限のIP取得・共有カウンターと競合。
- 実NeonのTLS異常系、実通信でのチャネルバインディングの成立・必須化、COMMITの成否不明時の業務処理の復旧と安全な再試行。
- Production本体の復元、Vercelを含む実切り替え、復旧所要時間。
- Google BooksのVercel実ランタイム・アプリ画面との統合。書籍GETの検証と詳細な認証回帰は[実装計画のP05](../roadmap.md#p05認証画面書籍getと登録用の共通処理)、書籍検索・選択画面と両GETの接続は[P06](../roadmap.md#p06読了本登録初回設定読書管理基盤)を参照する。
- 独自ドメイン認証と一般ユーザーへのメール配信。
- [P15](../roadmap.md#p15一般公開判定公開)／[Issue #10](https://github.com/konyee11/koyori/issues/10)の一般公開判定。

対応先は[Issue #20](https://github.com/konyee11/koyori/issues/20)と[実装計画](../roadmap.md)を参照し、工程が未確定の項目は確定後に記録する。
