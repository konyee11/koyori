# Koyori 設計・開発資料

[Issue #24](https://github.com/konyee11/koyori/issues/24)で移行した正式設計書、実装計画、API分冊、ADR、図解と、開発運用資料の索引。

## 正本と参照先

- 正式設計書・ADR・実装計画の唯一の正本は、Koyoriリポジトリの `docs/`。業務仕様は要件定義、技術構成と責務は基本設計、DB・画面・API契約は各設計書を参照する。実装計画は工程・依存関係・終了条件を扱う。
- 実装の正本は、Koyoriリポジトリのソースコード。
- 開発進捗と検証の証拠は、GitHub Issues・Projects・PR・CIで管理する。
- FigmaではUX・UI・技術図解を管理する。業務仕様の確認には要件定義を参照する。
- 開発ノートと学習資料は別に管理する。

## 移行時の記録

- API 05-10は退会旧案の検討履歴。現行の退会APIは05-09を参照する。ADR本文の番号と決定履歴は維持し、ファイル名では番号を4桁にそろえた。
- 移行対象は以下の文書35件と図解55点。図解は元のファイル名を維持した。旧版の参照名と章節は履歴として残し、移行対象外の旧版へのリンクは外した。

## 正式設計書・実装計画

| 移行元                   | 移行先                                                   |
| ------------------------ | -------------------------------------------------------- |
| `01_要件定義.md`         | [業務仕様・MVPの境界](requirements.md)                   |
| `02_基本設計.md`         | [技術構成・責務・設計方針](design/architecture.md)       |
| `03_データベース設計.md` | [データ構造・制約・トランザクション](design/database.md) |
| `04_画面設計.md`         | [画面・操作・状態・遷移](design/ui.md)                   |
| `05_API設計.md`          | [APIの索引・契約の参照先](design/api/README.md)          |
| `06_実装計画.md`         | [工程・依存関係・完了条件](roadmap.md)                   |

## 開発運用

| 資料                                        | 扱う内容                                                       |
| ------------------------------------------- | -------------------------------------------------------------- |
| [開発ワークフロー](development/workflow.md) | 役割分担、AI協働、学習、GitHubでの開発・レビュー・進捗管理     |
| [テスト方針](development/testing.md)        | リスクに応じた検証の選び方、テストの配置・実行手順、品質ゲート |
| [運用手順](development/operations.md)       | 環境分離、配備、DB移行、復旧、監視、障害対応                   |
| [AIエージェント向け指示](../AGENTS.md)      | 作業開始時の参照先、実装・検証の原則、変更権限、完了報告       |
| [プロジェクトREADME](../README.md)          | サービス概要、現在の実装・技術構成、ローカル起動手順           |

基本設計の実装照合・開発環境に関する記述は当時の確認記録。現在の導入状況と起動手順はプロジェクトREADMEを参照する。

## API分冊

| 移行元                             | 移行先                                                                                         |
| ---------------------------------- | ---------------------------------------------------------------------------------------------- |
| `API/01_共通設計・作業整理.md`     | [design/api/01-common-conventions.md](design/api/01-common-conventions.md)                     |
| `API/02_認証・オンボーディング.md` | [design/api/02-authentication-onboarding.md](design/api/02-authentication-onboarding.md)       |
| `API/03_書籍検索・読書記録.md`     | [design/api/03-books-reading-records.md](design/api/03-books-reading-records.md)               |
| `API/04_手紙・推薦連鎖.md`         | [design/api/04-letters-recommendation-chain.md](design/api/04-letters-recommendation-chain.md) |
| `API/05_受信・配信.md`             | [design/api/05-receiving-delivery.md](design/api/05-receiving-delivery.md)                     |
| `API/06_感想・通知.md`             | [design/api/06-feedback-notifications.md](design/api/06-feedback-notifications.md)             |
| `API/07_プロフィール・画像.md`     | [design/api/07-profile-images.md](design/api/07-profile-images.md)                             |
| `API/08_ブロック.md`               | [design/api/08-blocking.md](design/api/08-blocking.md)                                         |
| `API/09_アカウント退会.md`         | [design/api/09-account-deletion.md](design/api/09-account-deletion.md)                         |
| `API/10_退会旧案の検討履歴.md`     | [design/api/10-account-deletion-history.md](design/api/10-account-deletion-history.md)         |

## 設計判断記録（ADR）

| 移行元                                                        | 移行先                                                                                                                 |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `Decisions/001_アーキテクチャの選定.md`                       | [adr/0001-architecture.md](adr/0001-architecture.md)                                                                   |
| `Decisions/002_認証基盤の選定.md`                             | [adr/0002-authentication-platform.md](adr/0002-authentication-platform.md)                                             |
| `Decisions/003_データベース接続方式.md`                       | [adr/0003-database-connections.md](adr/0003-database-connections.md)                                                   |
| `Decisions/004_書誌情報の管理方式.md`                         | [adr/0004-book-metadata.md](adr/0004-book-metadata.md)                                                                 |
| `Decisions/005_アカウント退会方式.md`                         | [adr/0005-account-deletion.md](adr/0005-account-deletion.md)                                                           |
| `Decisions/006_プロフィール情報の管理方式.md`                 | [adr/0006-profile-data.md](adr/0006-profile-data.md)                                                                   |
| `Decisions/007_受信組と配信履歴の管理方式.md`                 | [adr/0007-delivery-batches-and-history.md](adr/0007-delivery-batches-and-history.md)                                   |
| `Decisions/008_排他制御と冪等性の実現方式.md`                 | [adr/0008-locking-and-idempotency.md](adr/0008-locking-and-idempotency.md)                                             |
| `Decisions/009_手紙削除後の推薦連鎖の維持方式.md`             | [adr/0009-recommendation-chain-after-letter-deletion.md](adr/0009-recommendation-chain-after-letter-deletion.md)       |
| `Decisions/010_プロフィール画像のアップロード・変換方式.md`   | [adr/0010-profile-image-upload-and-conversion.md](adr/0010-profile-image-upload-and-conversion.md)                     |
| `Decisions/011_プロフィール画像の配信・キャッシュ管理方式.md` | [adr/0011-profile-image-delivery-and-cache.md](adr/0011-profile-image-delivery-and-cache.md)                           |
| `Decisions/012_手紙・感想のブラウザ内入力退避方式.md`         | [adr/0012-browser-input-recovery.md](adr/0012-browser-input-recovery.md)                                               |
| `Decisions/013_非公開情報の存在秘匿方式.md`                   | [adr/0013-concealing-private-resource-existence.md](adr/0013-concealing-private-resource-existence.md)                 |
| `Decisions/014_アクセス制限付き早期デプロイ方式.md`           | [adr/0014-restricted-early-deployment.md](adr/0014-restricted-early-deployment.md)                                     |
| `Decisions/015_名刺の表示順と欠番管理方式.md`                 | [adr/0015-profile-book-order-and-gaps.md](adr/0015-profile-book-order-and-gaps.md)                                     |
| `Decisions/016_受信時の選択と任意読了登録.md`                 | [adr/0016-receive-selection-and-optional-reading-record.md](adr/0016-receive-selection-and-optional-reading-record.md) |
| `Decisions/017_CSVインポートの採用時期.md`                    | [adr/0017-csv-import-timing.md](adr/0017-csv-import-timing.md)                                                         |
| `Decisions/018_メールアドレス変更の採用時期.md`               | [adr/0018-email-change-timing.md](adr/0018-email-change-timing.md)                                                     |
| `Decisions/019_UI・アニメーションライブラリの選定.md`         | [adr/0019-ui-and-animation-libraries.md](adr/0019-ui-and-animation-libraries.md)                                       |

移行後の追加ADR：[020 画面ルーティングとUI状態管理](adr/0020-routing-and-ui-state.md)・[021 ブロックによる既存データの表示制限](adr/0021-block-visibility.md)・[022 書籍検索・詳細GETのオンボーディング進捗確認廃止](adr/0022-book-get-onboarding.md)・[023 書籍GETの本人単位レート制限](adr/0023-book-api-rate-limits.md)・[024 読了本一括登録の書籍検証と利用枠](adr/0024-book-registration-proof.md)・[025 本棚の読書記録取得・並び順と書誌取得](adr/0025-library-reading-records.md)。

## 図解

[`docs/assets/`](assets/) に正式設計用SVGを収録する。個々の図は対応する設計書・API分冊から参照する。Issue #18のUX再設計に対応するSVG 12点は更新済み。正式仕様は対応する設計書の本文・API分冊・ADRを優先する。
