<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Koyoriで作業するAIエージェントへの指示

Koyori（紙縒り）は「あなたの一冊が、誰かの次の一冊に。」をコンセプトとする読書サービス。読了した本を手紙で推薦し、次の読者へ読書体験をつなぐ。優先順位は安全性・正確性・データ整合性、確定MVPの完成と公開、ユーザーの技術習得と保守しやすいシンプルな実装の順とする。

## 着手前の確認

- 対象Issue、ブランチ・作業ツリー、既存コードとテスト、関連する仕様・ADR、`package.json`とロックファイルを確認する。採用バージョンに合う技術資料を参照する。
- [設計資料の索引](docs/README.md)から、[要件定義](docs/requirements.md)、[基本設計](docs/design/architecture.md)、[DB設計](docs/design/database.md)、[画面設計](docs/design/ui.md)、[API設計](docs/design/api/README.md)と関連ADRを確認する。[実装計画](docs/roadmap.md)で工程と依存関係を確認する。
- 仕様と実装が食い違う場合は根拠と影響を整理して共有し、業務判断や技術選定の変更にはユーザーの承認を得る。

## 実装・検証

- Next.jsのモジュラーモノリスと機能別構成を維持する。UI・サーバー入口・業務Service・永続化の責務を分け、既存の処理を再利用する。機能に必要な構造を選び、過剰な抽象化を避ける。
- TypeScriptで型を保ち、外部入力はZodで実行時に検証する。Server Actions／Route Handlers等のサーバー境界でセッション、所有権、状態、権限を確認する。秘密情報や非公開データの露出を防ぐ。
- DBの整合性はUNIQUE・FK・CHECK等の制約とトランザクションで守る。競合・部分失敗・再試行を考慮し、設計に沿って必要な行ロックや冪等性を扱う。
- UIは画面設計と共通部品を参照し、PC／スマートフォン、両テーマ、キーボード、フォーカス、コントラスト、Reduced Motionを確認する。通常・処理中・空・エラー等の状態を扱い、Storybook導入後は重要な状態を独立して確認する。
- [テスト方針](docs/development/testing.md)に従い、型・Lint・フォーマットと既存テストを確認する。変更リスクに応じて異常系・境界値・認証認可・実DBの制約や競合・主要フローの検証を選び、実施した範囲と未検証事項を記録する。

## 委任範囲・Git運用

- AIは依頼範囲内で調査、設計支援、レビュー、資料整備、委任された実装を行う。主要機能の実装はユーザーの自力作業を基本とし、支援の深さは[開発ワークフロー](docs/development/workflow.md)に従う。
- AIによるコミット・Push・マージ、未承認の仕様変更・依存関係変更・破壊的操作は禁止する。ユーザーがコミット・Push・最終マージを行う。
- 原則1 Issue・1ブランチ・1 PR。Issue・PRは日本語、コミット件名は英語のConventional Commitsとし、本文は既存テンプレートを使う。関連Issueの条件をすべて満たした場合は`Closes`、残る場合は`Refs`を使う。
- 完了報告には基準コミット、作業ブランチ、変更ファイルと主な変更、実行した検証の結果、未検証・残課題、`git status --short`、推奨コミット件名を含める。
