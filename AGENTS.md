<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Koyoriで作業するAIエージェントへの指示

Koyori（紙縒り）は「あなたの一冊が、誰かの次の一冊に。」をコンセプトとする読書サービス。読了した本を手紙で推薦し、次の読者へ読書体験をつなぐ。優先順位は安全性・正確性・データ整合性、確定MVPの完成と公開、ユーザーの技術習得と保守しやすいシンプルな実装の順とする。

## 着手前の確認

- 対象Issue、基準コミットと最新の`main`、作業ブランチと未コミット差分、既存コードとテスト、関連する仕様・ADR、`package.json`とロックファイルを確認する。採用バージョンに合う技術資料を参照する。
- [設計資料の索引](docs/README.md)から、[要件定義](docs/requirements.md)、[基本設計](docs/design/architecture.md)、[DB設計](docs/design/database.md)、[画面設計](docs/design/ui.md)、[API設計](docs/design/api/README.md)と関連ADRを確認する。[実装計画](docs/roadmap.md)で工程と依存関係を確認する。

## 実装・検証

- Next.jsのモジュラーモノリスと機能別構成を維持する。UI・サーバー入口・業務Service・永続化の責務を分け、既存の処理を再利用する。機能に必要な構造を選び、過剰な抽象化を避ける。
- TypeScriptで型を保ち、外部入力はZodで実行時に検証する。Server Actions／Route Handlers等のサーバー境界でセッション、所有権、状態、権限を確認する。秘密情報や非公開データの露出を防ぐ。
- DBの整合性はUNIQUE・FK・CHECK等の制約とトランザクションで守る。競合・部分失敗・再試行を考慮し、設計に沿って必要な行ロックや冪等性を扱う。
- UIは画面設計と共通部品を参照し、PC／スマートフォン、両テーマ、キーボード、フォーカス、コントラスト、Reduced Motionを確認する。通常・処理中・空・エラー等の状態を扱い、Storybookで重要な状態を独立して確認する。
- [テスト方針](docs/development/testing.md)に従い、型・Lint・フォーマットと既存テストを確認する。変更リスクに応じて異常系・境界値・認証認可・実DBの制約や競合・主要フローの検証を選び、実施した範囲と未検証事項を記録する。

## 自律実行・操作権限

- 許可済みの情報は自律的に参照・分析できる。目的・範囲・権限・完了条件が明確な場合は、承認済みの範囲内で計画・変更・検証・修正を進める。学習支援、役割分担、GitHub運用は[開発ワークフロー](docs/development/workflow.md)に従う。
- Codexのローカル実装はLocal・Workspace Writeを基本とする。推論強度は定型作業では低く、通常の調査・小規模実装では中程度、複雑な実装や横断変更では高くし、難しい設計・競合・セキュリティ判断ではさらに引き上げることを検討する。重要な設計判断や高リスクの変更は、利用可能ならPlan Modeで計画を示し、ユーザーの確認後に実行する。単純な作業は承認済みの範囲で進める。
- 作業中に発見した技術的な問題、設計上の改善点、仕組み化・効率化・自動化・最適化の機会は、重要性と費用対効果を考慮して積極的に提案する。ただし、承認済みの作業範囲を無断で拡大せず、MVPの完成を妨げない。
- Codexは承認済みの作業範囲内で、ステージング、コミット、作業ブランチへのPush、PRの作成・更新を都度の承認なしで行える。ステージング前に差分を確認し、無関係な変更やユーザーの未承認差分を含めない。Push前に必要なローカル検証を実施し、Pushする差分に秘密情報・個人情報・非公開資料が含まれていないことを確認する。PR本文・更新内容も公開前に同様に確認する。
- Issueの作成など、上記以外の外部反映は既存規則に従い、明示承認の範囲内で行う。本番操作、重要データの削除、課金、権限拡大は個別承認を得る。
- 最終マージはユーザーのみが行う。未承認の仕様変更・依存関係変更・破壊的操作は禁止する。
- mainへの直接Push、force push、履歴改変を禁止する。1 Issue・1ブランチ・1 PRを原則とし、WIP・マージ条件・main保護は開発ワークフローの規則を適用する。

## 停止条件

範囲や権限を超える必要がある場合、重要な仕様の矛盾・不明点、重大なリスク、想定外の費用、必要な環境やアクセスの不足がある場合は、影響する作業を停止する。再試行しても進展がない場合も同様とする。根拠・影響・残作業を共有し、重要な仕様・設計・技術選定の変更はユーザーの承認を得る。影響を受けない作業は安全な範囲で継続する。

## 完了報告・独立検証

- 完了報告には基準コミット、作業ブランチ、変更ファイルと主な変更、完了条件の達成状況、実行した検証と結果、重要な独自判断・逸脱、未検証事項・残存リスク・後続対応、`git status --short`を含める。コミット・Push・PRの作成または更新を行った場合は、該当する実コミットSHA、Push先のリモートとブランチ、PR URLを記載する。変更がありコミットしていない場合は推奨コミット件名を示す。
- 検証結果は環境と証拠を示す。CI結果と実DB・E2E・本番で実施した検証を分けて記録する。Push後、レビュー担当のChatGPTはGitHubの実差分・コード・最新コミットのCI結果を実装担当の報告とは独立して確認し、マージ前に受け入れ条件と照合する。
