# ADR-019｜UI・アニメーションライブラリの選定

| 項目       | 内容                                                                                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 状態       | 採用方針確定（2026-11-26、ユーザー承認）。個別部品・導入バージョン・実装方式はP03で検証                                                                                                                             |
| 対象       | LP・共通UI・独自体験のアニメーション                                                                                                                                                                                |
| 関連設計書 | [02_基本設計](../design/architecture.md)・[04_画面設計](../design/ui.md)・[06_実装計画](../roadmap.md)                                                                                                              |
| 関連Issue  | [#17](https://github.com/konyee11/koyori/issues/17)・[#18](https://github.com/konyee11/koyori/issues/18)・[#19](https://github.com/konyee11/koyori/issues/19) ・[#28](https://github.com/konyee11/koyori/issues/28) |

## 1. 背景・課題

LPではKoyoriの世界観・サービスの魅力を印象的に伝え、アプリ本体では静けさ・温かみと触れて楽しい操作を両立する。温かみ、静けさ、楽しさ、物語性、丁寧さを判断基準とする。MVP公開を遅らせず、ソース公開も想定して外部部品のライセンスと保守コストを管理する。

## 2. 比較・選定理由

| 案                                         | 評価                                                                                 |
| ------------------------------------------ | ------------------------------------------------------------------------------------ |
| CSS自作中心                                | 追加依存は少ないが自然な動きや状態遷移の作り込みに時間がかかる                       |
| shadcn/ui・Motion基盤＋選択的に外部部品    | **採用**。操作基盤と演出を統一し、必要な部品だけで表現力と開発効率を両立             |
| 多数のUI基盤・アニメーションエンジンを併用 | 表現の選択肢は広いが依存・操作・保守の重複が増える                                   |
| 制限付きライセンスの部品を採用             | 利用自体を禁止されているとは限らないが、ソース公開時の条件管理を簡素にするため候補外 |

## 3. 決定

- Tailwind CSS・shadcn/uiを外観・共通UIの基盤とし、Motion（npmの `motion`）を共通アニメーション基盤とする。CSS自作を優先する制約は設けない。
- UIプリミティブはBase UIを第一候補とし、必要な部品・互換性・操作を確認して原則一系統に統一。問題があればRadix UI等を検討。
- 共通UIの追加候補はEased UIのMIT対象無料部品を第一候補。LPはMotion Primitives・Magic UIのMIT対象公開部品を優先候補とする。採用は部品単位であり、全件導入・自動置換はしない。成熟度・保守性・依存・CSSへの影響を評価し、適切でない部品はshadcn/ui・Motion等で補完する。
- Animate UI・React Bits（MIT＋Commons Clause）・Aceternity UI（独自条件）は候補から除外。MIT等の寛容なライセンスを優先し、有料Pro部品はMVP対象外。取り込む版・部品・依存・画像・フォントの利用条件と著作権表示・通知を確認し保持する。
- 共通部品と最小限の色・書体・余白・角丸・影・動きのトークンを共有。不要なラッパー、同用途の重複、追加アニメーションエンジンの先行導入を避ける。LP専用の演出は通常画面に不要な依存を持ち込まない。
- 封筒・便箋・推薦連鎖等は必要に応じ独自実装する。ページトランジション（横方向ワイプ等）はP03の検討候補であり、全画面への導入・具体方式は未確定。既存の業務仕様・成功時の演出条件は維持する。
- Figmaで設計し、Storybookと実画面で検証する。Server Componentを維持できる箇所は維持し、演出を業務処理・認可・成功判定の条件にしない。

## 4. トレードオフ・検証条件

外部部品の取り込みは実装速度を高める一方、アプリ側でのソース保守、依存更新、ライセンス確認、デザイン調整が必要になる。共通基盤に寄せ、必要なものだけ採用することで負担を抑える。

P03（#18・#19）で実環境のNext.js・React・Tailwindとの互換性、ビルド・CI、代表部品の両テーマ・レスポンシブ・Reduced Motion・キーボード・フォーカス・状態表示・表示性能を確認する。ページ遷移演出を採用する場合は通信待ち、連続操作、戻る／進む、認証遷移等を検証し、演出なしでも操作が成立するようにする。Issue #19で確認した範囲は第5節に記録する。

**Issue #18の追記**。ページ遷移の方針は [画面設計](../design/ui.md)のOrganic Flowを採用する。Motion・CSSと部品選定の採用方針は維持する。大きな演出は1遷移あたり原則1つとし、読込・サーバー処理を待たせず、成功確認後だけ成功演出を表示する。暫定トークンは代表画面で調整し、初回表示・再読込時の抑制、Reduced Motion、連続操作、古い応答、フォーカス、通信失敗を検証する。

## 5. Issue #19の導入・検証記録

| 領域      | 採用結果（ロックファイルの解決版）                                                                                                                                                                    |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI        | shadcn 4.24.0（`base-nova`）、Base UI 1.9.0、Lucide React 1.87.0、class-variance-authority 0.7.1、cn 0.5.2、tw-animate-css 1.4.0。Button・DialogのプリミティブはBase UIに統一し、Radix UIの混在はない |
| Storybook | Storybook・@storybook/nextjs-vite 11.0.2、Vite 8.4.1、@tailwindcss/vite 4.3.3。アプリとCSSを共有し、Button・Dialog・Motionの代表StoriesをCSF4で記述                                                   |
| Motion    | motion・framer-motion・motion-dom 15.0.1、motion-utils 15.0.0。代表例で `AnimatePresence`、`MotionConfig`、`useReducedMotion` を使い、表示・非表示を検証                                              |
| UIテスト  | Vitest 5.1.1、React Testing Library 16.3.3、DOM Testing Library 10.4.2、user-event 14.6.14、jest-dom 8.0.0、jsdom 31.0.1。実行環境とCIの構成は[テスト方針](../development/testing.md)を参照           |

**ユーザー共有のローカル検証結果**。現行Next.js・React・Tailwindの構成で、型検査・Lint・書式チェック、単体262件、UI16件（Button 6件・Dialog 10件）、実PostgreSQL結合14件、Next.js本番ビルド、Storybook静的ビルドが成功した。Storybookの開発・静的配信で代表部品のキーボード、フォーカス、両テーマ、モバイル表示、Reduced Motionを確認した。固定インストールは成功し、前後のロックファイルのSHA-256は一致した。

**ライセンス**。[第三者ライセンス表示](../../THIRD_PARTY_NOTICES.md)に、shadcn/ui由来コードの出典・著作権・ライセンス、LucideのISCとFeather由来のMITなどを保持する。`pnpm build`でコピーする公開用通知は、ローカル本番モードの`/third-party-notices.txt`でHTTP 200・`text/plain`・原本との完全一致を確認したとの報告がある。アプリ内の閲覧導線はIssue #28で整備する。

**残る検証・後続工程**。Issue #19の最新CI、PR上の詳細レビュー、Vercelでの通知の生成・配信、Playwright E2E、アプリ全体のアクセシビリティ・Reduced Motion、全配布対象のライセンス網羅性は未確認。Storybook静的ビルドにはモジュールディレクティブ・チャンクサイズなどの警告が残る。正式なトークン・共通UIは[Issue #28](https://github.com/konyee11/koyori/issues/28)、AppShellなどは[Issue #29](https://github.com/konyee11/koyori/issues/29)で扱う。

**PR #51のレビュー対応（2026-12-06）**。Buttonの押下時の移動・transitionとDialogの開閉アニメーションをTailwind CSSの `motion-safe:` で制御し、OSのReduced Motion設定を尊重する。通常設定・動き抑制設定での実ブラウザ検証9項目、UIテスト16件、型検査・Lintが成功した。修正後の最新CIとVercel Previewでの検証は未確認。

## 6. Issue #28のテーマ管理基盤

### 6.1 比較・選定理由

| 案                          | 評価                                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------------------ |
| CSSのメディアクエリのみ     | OS設定への追従は可能だが、ユーザーによる手動選択と設定保持を満たせない                           |
| JavaScript・Reactによる自作 | 外部依存を追加せず実現できるが、初期描画、設定保持、OS設定の監視、ハイドレーションへの対応が必要 |
| next-themes                 | **採用**。テーマ管理に必要な処理を委任し、実装工数と保守負担を削減する                           |

### 6.2 決定

- next-themes 0.4.6（MIT）を採用する。
- `src/components/providers/theme-provider.tsx` にテーマ管理用のClient Componentを配置する。
- Root LayoutはServer Componentとして維持する。
- HTML要素の `light`／`dark` クラス、CSS変数、Tailwind CSSのdark variantによってテーマを適用する。
- 初回はOS設定に追従し、ユーザーが明示的に選択したテーマは `localStorage` の `koyori-theme` に保存して優先する。
- 初期描画前のテーマ適用とColor Schemeの設定はnext-themesに委任する。
- テーマ変更時の意図しないCSSトランジションを抑制する。
- 初期テーマ適用に伴うHTML要素の属性差異に対応するため、`suppressHydrationWarning` をHTML要素に限定して指定する。
- テーマの端末間同期やOS追従を再選択する専用UIはMVPの対象外とする。
- 正式なテーマ切り替えボタンと演出はIssue #29で実装・検証する（第6.5節）。

### 6.3 トレードオフ

外部依存と更新管理の負担が増える一方、テーマ管理固有の処理をライブラリに委任できる。既存のNext.js・Reactとの互換性を確認したうえで、MVPの完成速度と保守性を優先する。

ライブラリの更新時には、初期描画、テーマ切り替え、設定保持、ハイドレーションへの影響を確認する。

### 6.4 検証記録（2026-12-07）

ユーザー共有のローカル検証結果として、以下を確認した。

- 初回のOS設定への追従と、OS設定変更時の自動更新。
- 手動によるライト／ダークテーマの切り替え。
- localStorageへの保存、再読み込み・画面遷移後の設定保持。
- OS設定よりも保存されたユーザー選択を優先する動作。
- ローカル本番モードでのハイドレーション警告・実行時エラーがないこと。
- 低速通信・キャッシュ無効時における、両テーマの初期描画。Performanceのスクリーンショット記録範囲では、意図しないテーマの表示は確認されなかった。
- MITライセンス原文の保持と、公開用ライセンスファイルのHTTP配信。
- 本番依存関係の既知の脆弱性0件。開発依存関係を含む監査では既存のIssue #50に対応するModerate 1件のみ検出された。

検証中に古いCSSが配信される現象が発生したが、クリーンビルドによって解消した。古いCSSが配信された具体的な原因は未特定。

Vercel環境、最新CI、ストレージ利用不能時の挙動は未確認。

### 6.5 テーマ切り替えの演出（Issue #29、2026-12-17採用）

[画面設計第1.3節](../design/ui.md)のCircular Revealに、Magic UIの[Animated Theme Toggler](https://github.com/magicuidesign/magicui/blob/6874efdc42dec5d5d52005743abc69bf0e8c9fe7/apps/www/registry/magicui/animated-theme-toggler.tsx)の円形処理と[補助CSS](https://github.com/magicuidesign/magicui/blob/6874efdc42dec5d5d52005743abc69bf0e8c9fe7/apps/www/styles/globals.css)を採用した。既存のReact・Button・Lucideで実装でき、分数倍率での中心ずれと描画開始時のちらつきに対処できる。参照コミット、変更箇所、著作権表示、MIT原文は[第三者ライセンス表示](../../THIRD_PARTY_NOTICES.md#magic-ui--animated-theme-toggler)に記録した。

- テーマの確定・初期適用・保存は引き続きnext-themesに委ねる。View Transitionの更新コールバックでテーマを反映し、`ready` 後に `Element.animate()` で新しい画面を月／太陽の中心から最遠隅まで広げる。座標と半径は割合、時間はSignature（600ms）、イージングは `ease-in-out` とする。
- 標準フェードの抑止と開始時のクリップはテーマ遷移中のルートに限定する。演出中の再操作は無視し、終了・失敗・アンマウント時に後処理する。Reduced Motion、装飾アニメーション無効、非対応環境では即時反映し、遷移失敗時も選択を反映する。

**ローカル検証（2026-12-17）**。Chrome 159の静的Storybookで幅320／390／960／1280px、デバイス倍率1.5／2／1.25／1をそれぞれ組み合わせ、両方向で600msの円形マスクを確認した。300ms時点の画像で円の内外の背景色を照合し、標準フェードの停止を確認した。連打、キーボード、フォーカス、タップ、再読み込み後の保存値、通知・ユーザーメニューからの切り替え、動作設定、API無効化・例外時の即時反映、別のView Transitionの標準フェードを確認した。破棄後の遅延応答はUIテストで検証した。Next.js本番ビルドでは両ヘッダーのルートに補助CSSが含まれることを確認した。Safari・Firefox・実機での描画は未検証。

## 7. 参考資料

- [shadcn/ui](https://ui.shadcn.com/)
- [Base UI](https://base-ui.com/)
- [Motionの導入](https://motion.dev/docs/react-installation)
- [Eased UI](https://eased.dev/)
- [Motion Primitives](https://motion-primitives.com/)
- [Magic UI](https://magicui.design/)
- [next-themes](https://github.com/pacocoursey/next-themes)
- 個別ライセンスの参照先は[02_基本設計](../design/architecture.md)に記載。
