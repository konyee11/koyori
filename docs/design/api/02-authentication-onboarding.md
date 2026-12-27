# 05-02｜認証・オンボーディング

> **API設計の分冊**：[05_API設計](README.md)（索引）から参照してください。原文の章・節番号を維持しています。
> **仕様の優先順位**：[01_要件定義](../../requirements.md)を業務仕様の正本とし、後から確定した判断は古い「未決定」「検討案」より優先します。設計済み・未実装・未検証を区別します。

---

## 11. 認証・オンボーディングAPI（主要契約確定・2026-11-24精査）

> **正本**：要件定義第4〜5章、基本設計第7章、画面設計1.4・1.5。業務仕様は確定済み。Better Auth 1.7.28の採用・主要設定と認証HTTP制限は確定。登録・メール認証・ログイン・ログアウト・再設定・STEP 1スキップはmainに実装あり。STEP 1登録・STEP 2・ログイン中の再設定申請・退会導線は後続実装。実装・検証状況は第11.15節、未検証の標準機能の挙動は第11.16節を参照する。

### 11.1 責務分担

| 領域                           | 入口（方針）                                | 担当                             |
| ------------------------------ | ------------------------------------------- | -------------------------------- |
| 新規登録・ログイン・ログアウト | Better Authの標準HTTP入口・公式クライアント | 認証情報・セッション             |
| メール確認・再送               | Better Auth／Resendの連携                   | トークン・送信処理               |
| パスワード再設定               | Better Authの標準フローを優先               | 申請・検証・変更・セッション失効 |
| 初回利用の進捗取得             | Server Component側のクエリ                  | 本人の進捗読取                   |
| STEP 1の読了本登録・スキップ   | Server Actions + Reading Service            | 読了記録と進捗更新               |
| STEP 2の名刺保存・スキップ     | Server Actions + Profile Service            | ProfileBookと進捗更新            |

認証システムを独自に再実装しない。Koyori独自のユーザー名制約は共通ZodスキーマとBetter Authの登録before hookで強制する。画面遷移はサーバーの進捗判定、業務更新はServiceで扱う。クライアントだけのページ遷移制御を認可の代わりにしない。

### 11.2 認証で守る確定仕様

- 登録入力：ユーザー名は前後空白除去後のUnicodeコードポイント2〜30文字（重複可、制御文字・改行・表示方向偽装制御文字を拒否）。登録とプロフィール変更で同じ規則を適用する、メール、パスワード12〜128文字。文字種の強制・パスワード確認欄は設けない。
- 登録後はメール確認画面。認証成功後も**自動ログインしない**。未認証者のログインにはセッションを発行しない。
- メール再送は本人の明示操作のみ。無効・期限切れ・使用済みリンクでも自動再送しない。レート制限とアカウント列挙防止を適用する。メール認証済みの有効な使用済みリンクはBetter Auth 1.7.28の標準成功扱いを受け入れる（2026-11-23改定）。
- パスワード再設定メール申請では登録有無を明かさず、HTTP 200を**申請受付**として扱い、メール送信成功は保証しない。送信失敗は利用者向けのアカウント存在判別材料にせず、サーバーで記録・監視する。パスワード変更成功後は専用完了画面、**全既存セッションをサーバー側で失効**。申請・変更失敗時には失効しない。
- ログイン中の再設定申請では、送信先を本人の認証済みセッションから決定する。パスワード・トークンをブラウザ永続領域やログへ保存しない。
- 登録メールアドレス変更はMVP対象外・一般公開後の優先拡張機能（[018_メールアドレス変更の採用時期](../../adr/0018-email-change-timing.md)）。Better Auth標準変更機能を有効化せず、直接HTTP呼出し等による迂回変更ができないことを公開前に確認する。

**実装と検証の区別**：上記設定・画面・標準API呼出しはmainに存在する。設定の存在だけでは認証後のセッション発行有無・再設定トークン消費・全Session失効の原子性を証明しない。検証記録は第11.15節。独自認証APIは追加しない。

### 11.3 オンボーディングAction一覧（関数名は設計案）

| 関数（案）                         | 入力                                            | 要求する現在状態 | 同一DBトランザクション内の更新          |
| ---------------------------------- | ----------------------------------------------- | ---------------- | --------------------------------------- |
| STEP 1読了本登録Action（後続工程） | `RegisterBooksAsFinishedInput`（分冊03第9.6節） | step1            | 本人の未登録読了本を全件登録し、step2へ |
| skipOnboardingStep1Action          | なし                                            | step1            | completedへ。STEP 2は省略               |
| completeOnboardingStep2Action      | ReadingRecord UUIDの順序付き配列（1〜10冊）     | step2            | ProfileBook一括保存、completedへ        |
| skipOnboardingStep2Action          | なし                                            | step2            | completedへ。名刺を保存しない           |

- STEP 1の検索には第10章の**GET Route Handler**を使う。通常書籍検索と共有するのはReading Serviceの登録ロジックであり、Server Action同士を直接呼び合う構成にはしない。
- STEP 1も重複のない1〜10冊に共通利用枠を予約し、署名付き書籍検証トークンの確認と必要時のGoogle Books再検証を**業務Txの開始前**に行う。呼び出し元が業務Txで本人User行を先にロックして進捗を再確認する。同じTxで`registerBooksAsFinishedInTransaction`を使い、対象書籍の既登録を再確認してBook・ReadingRecordを登録する。同じTxで`step2`への進捗更新を確定し、途中失敗は全件ロールバックする。P06-A（#61）は共通処理と通常登録の入口を整備し、STEP 1の入口への接続は後続工程で行う。
- STEP 2の候補は本人の既存finished記録のみ。画面は選択順のReadingRecord UUID配列を送る。解除後に再選択した本は配列の末尾に入れる。送信されたUUIDはサーバーで本人所有・finished状態・重複なし・最大10冊・順序を検証する。ProfileBookとcompletedへの変更は同じトランザクション。ADR-015に従い本人Userを最初にFOR UPDATEでロックし、進捗・本人の読了記録・重複・上限をロック後の最新状態で再検証する。送信された順序をposition 1〜Nに割り当て、DB設計第8章の制約と名刺操作／読書記録削除の共通同期を維持する。
- STEP 1・STEP 2とも選択冊数にかかわらず確認ダイアログなしでスキップする。成功するまで画面の選択状態を保持する。スキップは進捗のみを更新し、登録済みの読書記録を維持する。
- 複数タブの保存とスキップが競合した場合は、**本人のUser行を最初にロック**して現在の進捗を再検証し、片方だけを成立させる。通信結果が不明なら進捗と保存済み状態を再取得する。
- ユーザーID、進捗の更新後の値、通知条件をクライアントに指定させない。
- 独自更新Actionは第3章のActionResultに準拠する。読了本の共通登録DTO・個別エラー割当ては分冊03第9.6節を参照する。各画面の入口固有の成功処理は接続時に確認する。

### 11.4 API認可と画面ゲート

認証済み本人に対する許可範囲を示す。

| 進捗        | 書籍検索・詳細GET | 初回設定Action       | 通常画面・通常更新Action |
| ----------- | ----------------- | -------------------- | ------------------------ |
| `step1`     | 許可              | STEP 1のみ           | 拒否・STEP 1へ誘導       |
| `step2`     | 許可              | STEP 2のみ           | 拒否・STEP 2へ誘導       |
| `completed` | 許可              | 初回設定Actionは拒否 | 許可                     |

**退会専用例外（2026-11-21・A案確定）**：上記3状態の**いずれでも**、認証済み本人には退会専用画面 `/settings/account/delete` の表示と`deleteAccountAction`を許可する（URLは2026-11-25確定）。親パス `/settings/account` の通常利用ゲートは維持する。未認証は拒否。通常のオンボーディング未完了時の`ONBOARDING_REQUIRED`を退会操作に適用しない。`confirmed === true`と**現在パスワードの再認証**は必須（第17.1・17.3節）。

未認証ユーザーには業務操作を許可しない。公開・認証・メール再設定・ログアウトに加え、**ログイン済み本人の退会専用確認画面・退会実行Actionはオンボーディングゲートの例外（2026-11-21・A案確定、第17.3節）**。`step1`・`step2`でも退会可能だが、通常の設定ページ（`/settings/account`・`/settings/profile`・`/settings/blocks`）や通常業務Actionは開放しない。Server Componentのリダイレクトと、各Action内部の認証・認可・現在のパスワード再認証は別々に必要。

進捗はBetter Auth共有User行のonboarding_statusを正本とし、クライアントから渡された進捗や古いSession付随値だけに依存しない。書籍検索・詳細GETは進捗確認の対象外とする（[分冊03 第10.4節](03-books-reading-records.md#104-認証本人読書状態レート制限)）。STEP 2の画面は引き続き、本人の読了済みReadingRecordのみをサーバー側で取得して表示する。検索・絞り込みUIは設けない。ログイン中の再設定申請は通常アカウント設定の導線と本人メールを使用し、サーバー内部呼出しには認証HTTPレート制限が自動適用されない。

### 11.5 主なテスト（実施状況は第11.15〜11.16節）

1. メール未認証でログインセッションを発行せず、認証成功後は自動ログインしない。
2. 登録・再設定入力の形式／長さ、名前のUnicode／制御文字、メール認証トークンの無効・期限切れ拒否、認証済みアカウントの有効な使用済みリンクの案内を検証する。パスワード再設定トークンの使い捨ては別途検証する。
3. パスワード再設定成功時は他端末を含む全セッションを失効、申請・失敗時は維持する。
4. STEP 1は1〜10冊の登録と進捗更新が全件成功／全件失敗。スキップ成功でSTEP 2を省略する。
5. STEP 2は本人のfinished本だけ最大10冊を選択順で保存し、進捗を同時にcompletedにする。
6. 複数タブからのスキップ・登録競合で進捗が不正遷移しない。
7. 未完了の通常画面直接URL、再読込、再ログイン、別端末では現在の進捗へ誘導。例外画面では無限リダイレクトなし。
8. 認証・業務DBの原子性、Better Authバージョン依存機能、通信断後の状態照会を実DB／E2Eテストで確認。

### 11.6 次の検証事項

**Better Auth 1.7.28を完全固定済み。標準フローで既存要件を満たすことを残る実DB・E2E・本番相当環境で検証する。** 特にメール認証後の自動ログイン抑止、未認証ログイン拒否、パスワード再設定後の全セッション失効を重点確認する。標準機能で不足する場合は、実装コストと影響範囲を整理して設計変更を検討する。

### 11.7 公式仕様との照合結果（2026-11-21調査）

**照合の目的**：要件定義で確定したユーザー体験を、Better Authの標準設定と公式APIで実現できるか整理する。下表の設定名・APIは公式資料で確認済み。これは2026-11-21時点の調査記録。現在はバージョン固定と主要認証設定を実装済みであり、実DB結合テスト・本番相当環境の確認範囲は第11.15〜11.16節に区別する。

| Koyoriの確定要件                       | Better Authに確認できた機能・設定                                  | 方針                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| メール＋パスワード認証                 | `emailAndPassword.enabled: true`                                   | 標準機能を利用                                                                       |
| 12〜128文字                            | `minPasswordLength: 12`、`maxPasswordLength: 128`                  | ライブラリ側でも検証                                                                 |
| 登録時にログインさせない               | `emailAndPassword.autoSignIn: false`                               | 明示的にOFF                                                                          |
| 未認証ログインの拒否                   | `emailAndPassword.requireEmailVerification: true`                  | 明示的にON                                                                           |
| 登録後にメール確認を送る               | `emailVerification.sendOnSignUp: true`                             | Resendで送信                                                                         |
| 未認証ログイン時の自動再送なし         | `emailVerification.sendOnSignIn: false`                            | 明示的にOFF。再送はユーザーの手動操作のみ                                            |
| メール確認後も自動ログインしない       | `emailVerification.autoSignInAfterVerification: false`             | 明示的にOFF                                                                          |
| 再設定成功後に全セッション失効         | `emailAndPassword.revokeSessionsOnPasswordReset: true`             | **デフォルトOFFなので明示的にON**                                                    |
| メール認証の無効・期限切れリンクを拒否 | Better Authの期限付きトークン処理                                  | 無効／期限切れは拒否、正常リンクと認証済みの有効期限内の使用済みリンクは標準成功扱い |
| ログイン中も再設定メールを申請         | `authClient.requestPasswordReset`／`auth.api.requestPasswordReset` | セッションからメールを取得して渡す                                                   |
| 認証メール再送は明示操作               | `authClient.sendVerificationEmail`                                 | 送信制限・登録有無非開示を統合                                                       |

**採用しないプラグイン**：ユーザー名は重複可能な「表示名」であり、ログインにも使用しない。Better Authの標準`user.name`に対応づけ、ユニークなログインID向けのusernameプラグインはMVPで追加しない。入力の2〜30文字、前後空白除去、制御文字・双方向制御文字拒否、Unicodeの文字数判定はKoyori固有仕様なので**Better AuthへのHTTP入口でサーバー側検証**する。画面のZodだけでなく、Better Authのbefore hookまたは公式にサポートされたスキーマ検証方式で強制する（バージョン固定後に検証）。

**注意事項**：`requireEmailVerification: true`による未認証ログイン拒否と`sendOnSignIn: false`による自動再送抑止の組み合わせを実テストで確認する。メール確認が完了する前のユーザーが手動再送できる導線を用意する。

公式出典：

- https://better-auth.com/docs/authentication/email-password
- https://better-auth.com/docs/concepts/email
- https://better-auth.com/docs/reference/options
- https://better-auth.com/docs/integrations/next
- https://better-auth.com/docs/concepts/hooks

### 11.8 Next.jsへのルート接続とクライアントAPI（公式確認済み）

Next.js App Routerでは`src/app/api/auth/[...all]/route.ts`で`toNextJsHandler(auth)`からGET/POSTを公開する（main実装確認済み）。**KoyoriがBetter Authのサインイン・パスワード変更のHTTP処理を自作する必要はない**。

| Koyoriの画面             | 標準クライアント呼び出し（公式ドキュメント上の名称）     |
| ------------------------ | -------------------------------------------------------- |
| `/signup`                | `authClient.signUp.email`（`name`、`email`、`password`） |
| `/login`                 | `authClient.signIn.email`                                |
| ログアウト               | `authClient.signOut`                                     |
| メール確認の明示的な再送 | `authClient.sendVerificationEmail`                       |
| `/forgot-password`       | `authClient.requestPasswordReset`                        |
| `/reset-password`        | `authClient.resetPassword`（`token`、`newPassword`）     |

メールの検証リンク・パスワード再設定リンクはBetter Authの生成するURLを使用し、アプリ独自のメール送信用トークンを追加しない。メール認証では**Better Auth標準の`/api/auth/verify-email?token=...&callbackURL=...`をそのままメール送信**し、登録・再送時の`callbackURL`は`/verify-email/success`に統一する。Better Auth 1.7.28は認証済みユーザーの有効な使用済みリンクにも成功を返すため、独自Route Handler・HMAC確認証・確認証Cookie・AsyncLocalStorage・条件付きUPDATEによる使い捨て強制は採用しない。失敗時は同じ`callbackURL`へ`error`クエリを付ける標準挙動を使用する。結果案内URLは直接開けるので、**`error`がないだけで認証成功を保証せず、画面で認証済みと断定しない**。無効・期限切れのみエラー表示とし、手動再送導線を用意する。パスワード再設定の申請は`/forgot-password`、リンク遷移先は`/reset-password`、成功後は`/reset-password/success`（main確認済み）。完了画面の直接アクセスをサーバー更新成立の証拠にしない。

**2026-11-23仕様改定の理由**：使用済みリンクの厳密な使い捨てを自作すると、DB競合制御や認証結果表示の独自状態管理が必要でMVPとして過剰になるため。代替案はDBでのトークン消費記録や条件付き更新を含む独自制御。認証済み状態の再確認で追加セッション・権限を発行しないことを前提に、Better Authの標準処理を採用する。無効・期限切れ・未認証ログイン拒否・自動ログイン禁止は維持する。

### 11.9 メール送信・セッション失効で注意する点

1. Better Authの公式資料では、**登録処理の後にメール送信が失敗しても、ユーザー作成が成立済みとなり得る**。画面では「登録受付」と「メール送信成功」を混同せず、明示的な再送導線を用意する。
2. 公式はレスポンスをメール送信完了まで待たせないことを推奨する一方、Serverlessでは処理が強制終了されないよう`waitUntil`相当の機構を推奨する。**2026-11-23ローカル実測**：Better Auth 1.7.26＋Resendで無効な送信APIキーを用いた際、`Failed to run background task` としてサーバーログに失敗が出たが、`POST /api/auth/request-password-reset` はHTTP 200を返した。これはメールの配送成功を意味しない。登録有無の列挙対策のため、HTTP 200では送信成否を利用者に開示せず、画面は申請受付と案内する。送信失敗ログはメールアドレス・トークン・再設定URL・秘密鍵を含まない形で保持し、公開前に監視／再申請手順を検証する。レート制限429・通信障害など申請そのもののエラーは区別する。独自API・キューはMVPに追加しない。
3. `revokeSessionsOnPasswordReset: true`は公式上**全ユーザーセッションを失効**する設定。通常のDBセッションは、アダプタがトランザクションをサポートしていればパスワード変更と一括処理される。セカンダリストレージ導入時は失効の確実性・障害回復を別途検討する（現時点でセカンダリストレージ採用を確定しない）。
4. **2026-11-21確定**：Better Authの認証レート制限は`rateLimit.storage = "database"`でNeon PostgreSQLに保存する。メモリ型はVercelの複数実行インスタンスで共有されないため採用しない。認証用の`rateLimit`物理テーブルをDrizzleの生成スキーマに含める。具体的な制限値・IPの取得方法は本番環境で検証する。
5. 未認証ログイン時のエラーコード表示は、本人への案内とメールアドレス列挙防止の両方をテストする。ステータスだけで未認証の存在を公開しない。

公式出典：

- https://better-auth.com/docs/authentication/email-password
- https://better-auth.com/docs/concepts/email
- https://better-auth.com/docs/concepts/rate-limit

### 11.10 Better Authのバージョン（2026-11-21確定）

**2026-11-21確定**：`better-auth@1.7.26`と`@better-auth/drizzle-adapter@1.7.26`を両方とも完全固定する。npmで当該バージョンの配布を確認済み。本体の確認時点の安定版最新は1.7.27だったが、Drizzle Adapterの安定版1.7.26に合わせる。今後の更新は互換性・セキュリティを確認して別途判断する。

- 理由：認証の仕様検証対象を一致させ、意図せぬメジャー／マイナー変更を避ける。β版1.8.xをMVPの初期バージョンには採用しない。
- 導入コスト：バージョン指定とロックファイル管理。技術的な追加コンポーネントは不要。
- 留意：インストール直前に両パッケージの配布状況・脆弱性修正・依存互換性を再確認する。2026-11-24にmainのpackage.jsonで両パッケージの完全固定を確認済み。
- **決定済み**：両パッケージを1.7.26で完全固定し、この版で実装検証を行う。認証スキーマ・主要設定・画面はmainに存在する。マイグレーション適用と実環境の動作検証は実施記録に基づいて判断する。

**後続の更新（[Issue #38](https://github.com/konyee11/koyori/issues/38)）**：現行のBetter AuthとDrizzle Adapterはともに1.7.28に完全固定する。認証方式、認証HTTP制限、DBスキーマは維持する。

公開出典：

- https://better-auth.com/changelog
- https://www.npmjs.com/package/better-auth?activeTab=versions
- https://www.npmjs.com/package/@better-auth/drizzle-adapter?activeTab=versions
- https://better-auth.com/blog/security-release-2026-11-03

### 11.11 固定版の実装上の確認事項

**認証設定の説明用コード（2026-11-21時点の例。現行実コードではない）**：`src/lib/auth.ts`。Resend送信処理、DB接続、ユーザー名検証、Better Auth追加フィールドの定義は省略しているため、このコードだけでは本番利用できない。

```typescript
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { db } from "@/db"; // 仮の接続パス

export const auth = betterAuth({
    database: drizzleAdapter(db, { provider: "pg" }),
    emailAndPassword: {
        enabled: true,
        autoSignIn: false,
        requireEmailVerification: true,
        minPasswordLength: 12,
        maxPasswordLength: 128,
        revokeSessionsOnPasswordReset: true,
        // sendResetPassword: Resend連携を追加する
    },
    emailVerification: {
        sendOnSignUp: true,
        sendOnSignIn: false,
        autoSignInAfterVerification: false,
        // sendVerificationEmail: Resend連携を追加する
    },
});
```

- `user.name`は重複可の表示名にする。`/sign-up/email`のBetter Auth入口に対してサーバー側で2〜30文字・前後空白除去・Unicode・制御文字・双方向制御文字を検証する。画面のZodだけでは不十分。mainではcreateAuthMiddlewareのbefore hookで`/sign-up/email`のnameを共通usernameSchemaで検証・正規化する。登録以外のプロフィール更新経路についても同じ制約を強制する。
- `user.bio`と`user.onboarding_status`は1.7.28の追加フィールド機構とDrizzleの生成結果を照合する。進捗はサーバー専用の更新入口からのみ変更し、DBの`CHECK`制約を維持する。
- 認証のHTTP入口は`src/app/api/auth/[...all]/route.ts`に配置する。標準クライアントAPIとBetter Authのトークン処理を再利用し、独自の認証トークンを追加しない。
- パスワード再設定での全セッション失効、メール確認後の自動ログイン抑止、未認証サインインの拒否、メール送信失敗・再送は**全要件を網羅する実DB／E2Eの完了証拠は未確認**。個別の検証記録は第11.15節。
- スキーマ生成CLIも固定依存との互換性を確認して実行し、Drizzleのマイグレーションをレビューする。`@latest`を無条件で使用しない。

### 11.12 レート制限ストレージ（2026-11-21・A案確定）

Vercelのサーバーレス実行環境ではメモリ型レート制限はインスタンス間で共有されない。ログイン試行やメール送信の制限は共有ストレージが適している。

| 案                            | 利点                                         | 注意点                                                       |
| ----------------------------- | -------------------------------------------- | ------------------------------------------------------------ |
| **A：既存PostgreSQL（採用）** | Neonを再利用でき、新しいサービスを増やさない | Better Auth管理の`rateLimit`物理テーブルとDBアクセスが増える |
| B：Redis等の共有ストレージ    | 負荷分離・スループットに優れる               | 外部サービス・設定・保守コストが増える                       |

**確定事項**：Aを採用し、Better Authの`rateLimit.storage = "database"`および`rateLimit.enabled = true`を設定する。認証基盤の`rateLimit`モデルを固定版1.7.26のDrizzleスキーマ生成結果に含めてマイグレーションする。業務エンティティは11種類のまま。**回数・時間窓は第11.14節で確定済み**。本番の信頼できるIP取得・ヘッダー設定・業務APIの追加保護は個別契約と実環境検証に従う。

**設定差分（既存の`src/lib/auth.ts`説明用コードへ追加）**：

```typescript
rateLimit: {
  enabled: true,
  storage: "database",
},
```

**適用範囲**：Better Auth標準の認証HTTP入口へのクライアントリクエストを対象とする。サーバー内部から`auth.api`を直接呼ぶ処理、KoyoriのServer Actions、書籍検索・詳細のGET Route Handlersにはこの設定が適用されない。書籍GETは分冊03第10.4節の本人ID単位の専用レート制限を用いる。

**エラー応答**：制限超過のHTTP `429`を適切に表示し、公式の`X-Retry-After`ヘッダー等が提供される場合は再試行可能時刻の目安を示す。利用者に認証情報の存在を漏らさず、不必要な自動連打をしない。

**リスク**：プロキシから渡されるIPアドレスヘッダーを無条件に信用しない。Vercelの実際の経路で正しくIPを判定し、偽装や共用IPによる巻き添えを検証する。DBに保存するカウンターの物理カラム・索引は1.7.26で生成したスキーマを正本とする。開発・テスト時の有効化も意図的に確認する。

公式参考：https://better-auth.com/docs/concepts/rate-limit

### 11.13 認証API個別レート制限の検討経緯（2026-11-21確定）

**2026-11-21に第11.14節の初期値を採用した。** 以下は設計検討時の理由。認証系の一律上限を過度に厳しくすると、利用者が正常にログインできなくなるため、メール送信を伴う操作だけに長めの時間窓を設ける。

| 対象                 | 方針（提案）                                                    | 留意点                                               |
| -------------------- | --------------------------------------------------------------- | ---------------------------------------------------- |
| サインイン           | Better Authが提供する標準の個別ルールを確認し、必要に応じて調整 | パスワード総当たり対策、共用IPの巻き添え回避         |
| メール確認の再送     | ログインより厳しい個別制限を設ける                              | Resendの送信コストとメール荒らし対策                 |
| パスワード再設定申請 | メール再送と同様の制限                                          | アカウント存在推測を防止、正当利用者の回復手段を残す |
| サインアップ         | 不正な大量登録を抑制                                            | 別アカウントを利用した迂回を考慮                     |

**数値は第11.14節で確定済み。** Better Auth 1.7.28の実装テストで効果と互換性を確認し、VercelとResendの運用状況に応じて公開後の調整を検討する。Better Auth標準認証以外のレート制限は別問題として扱う。

**参考**：https://better-auth.com/docs/concepts/rate-limit

### 11.14 認証エンドポイント別レート制限の初期値（2026-11-21確定）

> **決定**：Better Auth 1.7.26とNeon DB保存を前提に、次の数値・`customRules`を**KoyoriのMVP初期設定として採用**する。Better Authの既定値とは異なる、アプリ固有の確定値である。実装時の互換性・動作確認は未実施。

| 対象                       | パス（Better Auth内部）    | 確定した初期上限 | 意図                                                     |
| -------------------------- | -------------------------- | ---------------- | -------------------------------------------------------- |
| 認証系のその他の操作       | 個別規則なし               | **60秒で100回**  | 普通の画面操作を妨げにくい全体の上限                     |
| ログイン                   | `/sign-in/email`           | **60秒で5回**    | パスワードの連続試行を抑え、操作ミスからの回復余地を残す |
| 新規登録                   | `/sign-up/email`           | **60秒で3回**    | 大量アカウント作成を抑制                                 |
| メール認証の手動再送       | `/send-verification-email` | **5分で3回**     | メール送信悪用・送信費用を抑制                           |
| パスワード再設定メール申請 | `/request-password-reset`  | **5分で3回**     | 送信の乱用・通知荒らしを抑制                             |
| 再設定トークンによる変更   | `/reset-password`          | **60秒で5回**    | 不正トークンでの連続試行を抑制                           |

**重要**：上限は原則としてクライアントの接続元IPと対象パス単位で数える。成功・失敗を問わずリクエストが対象となり、**ユーザーアカウントごとの不正ログイン試行や送信先メールアドレスごとの再送回数を保証するものではない**。メールアドレスを変えないままIPをローテーションする攻撃への対策は別途検討する。IPだけでは分散型パスワード攻撃・メール爆撃を完全に防げない（OWASP）。

**採用する設定例**：`src/lib/auth.ts`内のBetter Auth設定に追加する。これは認証全体のコードではない。各エンドポイントのパスとカスタムルールの有効性は固定版1.7.28のテストで検証する。

```typescript
rateLimit: {
  enabled: true,
  storage: "database",
  window: 60,
  max: 100,
  customRules: {
    "/sign-in/email": { window: 60, max: 5 },
    "/sign-up/email": { window: 60, max: 3 },
    "/send-verification-email": { window: 300, max: 3 },
    "/request-password-reset": { window: 300, max: 3 },
    "/reset-password": { window: 60, max: 5 },
  },
},
```

注意：`customRules`のキーは**`/api/auth`という公開URL接頭辞を除いたBetter Authの内部パス**である。各パスの実在とルール優先順位、制限超過時の挙動は**1.7.28の統合テストで確認**する。Google Books検索の`GET /api/books/search`等は対象外。公式の一部資料で既定の全体ウィンドウが異なるため、全体の`window`と`max`を**明示**して期待値を固定する案とした。

#### 画面表示と再試行

- HTTP 429時には共通メッセージ「短時間に操作が集中しました。時間をおいてお試しください。」を表示する。
- Better Authが返す`X-Retry-After`（秒）を安全に解釈し、明示的な再試行を促す。自動ループ再試行やカウントダウン中の再送を避ける。
- メール再送／再設定はメールアドレスの存在を推測できるようなエラーメッセージやステータス差を追加しない。送信完了とリクエストの受付を混同しない。
- UIのボタン無効化はUX補助であり、制限の正本はサーバー側のDBカウンター。

#### セキュリティ・性能検証（未実施）

1. 3回目・4回目など正確な境界、時間窓を越えた回復、`X-Retry-After`を固定版1.7.28でテスト。
2. Vercelの信頼できるプロキシヘッダーからIPを取得し、クライアント偽装の`X-Forwarded-For`を信頼しない。共有IPで別利用者が巻き込まれることをテスト。
3. 2つ以上の実行インスタンスから同時要求し、Neonの`rateLimit`行が共有され、競合で制限を迂回できないことをテスト。
4. `auth.api`をサーバー内部から直接呼ぶ経路はBetter AuthのHTTPレート制限対象外であるため、メール送信を伴う場合には別途チェックする。
5. メール宛先ごとの過剰送信、同一アカウントへの分散IPログイン、プロキシ型攻撃はIP単位の制限だけでは防げない。公開前のセキュリティチェックで追加策の必要性を判断する。
6. 退会・ログ・アカウント列挙に関わる情報をレート制限エラー画面へ漏らさない。

#### 判断の記録（確定）

- **A案（採用）**：上記の明示的な個別ルールを採用。追加ライブラリ・業務用テーブル不要。既存Better Authの機能で制限値を調整できる。ユーザー体験上の誤ブロックは公開後の監視で調整する。
- **B案**：Better Auth 1.7.26の標準ルールをそのまま使用。設定とテストは最小だが、メール再送・再設定の長めの時間窓を任意に確定できない。

**2026-11-21にA案と数値を確定**。`rateLimit.storage = "database"`を維持し、`02_基本設計.md`にも決定を反映した。これはMVPの初期設定であり、負荷・誤ブロック・悪用の観測による将来の改定はあり得る。IP単位のカウントだけで万全とは扱わない。

**実装前に必要な検証**：Better Auth 1.7.28でのパス名称・ルール適用順・制限境界、VercelのIP信頼経路、Neonでの同時操作、メールアドレス単位の大量送信対策。未検証の仕組みを稼働済みと表現しない。

参考：

- https://better-auth.com/docs/concepts/rate-limit
- https://better-auth.com/docs/authentication/email-password
- https://cheatsheetseries.owasp.org/cheatsheets/Bot_Management_and_Anti-Automation_Cheat_Sheet.html

---

### 11.15 実装・検証状況（2026-11-24照合）

| 領域                     | mainで確認した実装                                                                                                                             | 証拠・残る検証                                                                                                                                                                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 認証設定                 | `src/lib/auth.ts`：Drizzle adapterのtransaction: true、認証必須、登録／認証後の自動ログインOFF、ログイン時自動再送OFF、全Session失効設定       | 設定確認。実DBでのトークン消費・全Session失効と障害時原子性は別途確認                                                                                                                                                                           |
| 登録・名前               | usernameSchemaの制御文字検査→trim→Array.fromによる2〜30コードポイント判定、登録before hook、authClient.signUp.email                            | [Issue #4](https://github.com/konyee11/koyori/issues/4)に期限切れリンクのエラー表示、Vitest 16件・型チェック・Lint・CI成功のユーザー報告。全境界・HTTP直接操作は別途検証                                                                        |
| メール認証・再送         | Resend送信、手動sendVerificationEmail、callbackURLは/verify-email/success。errorクエリの有無に応じた案内。直接アクセス時に認証済みと断定しない | Issue #4の承認済み改定を維持。未登録・登録済みの再送応答、送信制限・本番送信を検証                                                                                                                                                              |
| ログイン・ログアウト     | authClient.signIn.email／signOut、未認証エラー案内、二重操作防止                                                                               | [Issue #5](https://github.com/konyee11/koyori/issues/5)クローズ。個別の実DB／E2E実施結果は未チェック項目と区別                                                                                                                                  |
| パスワード再設定         | /forgot-password、/reset-password、/reset-password/success、Resend連携、requestPasswordReset／resetPassword                                    | [Issue #7](https://github.com/konyee11/koyori/issues/7)のローカル報告：送信失敗でもHTTP 200の申請受付表示、別の429応答を確認。全端末のSession失効・トークン再利用拒否・本番非同期送信は公開前に証拠を確認                                       |
| 認証レート制限           | auth.tsにdatabase・enabled・共通60秒100回・個別5ルール、auth-schema.tsにrate_limit                                                             | 設定と物理スキーマあり。IP経路・制限境界・複数インスタンス・DB競合・再試行ヘッダーは未検証扱い                                                                                                                                                  |
| 進捗ゲート               | /onboardingと/receiveでセッション本人のDB進捗を取得。未認証は/login、完了済みの/onboardingは/receive                                           | 仮画面に限定。通常画面・更新系入口へのゲート適用は後続。書籍GETは進捗確認の対象外                                                                                                                                                               |
| STEP 1スキップ           | `skipOnboardingStep1Action` → Service → 本人User FOR UPDATE → step1を再確認 → completed                                                        | [Issue #9](https://github.com/konyee11/koyori/issues/9)・[PR #12](https://github.com/konyee11/koyori/pull/12)：単体3件・専用PostgreSQL結合6件成功、CI成功、再読込・再ログインで完了維持を記録。多タブ実ブラウザ・通信断・意図的ROLLBACK等は残る |
| STEP 1登録・STEP 2       | mainには登録・選択・一括保存・STEP 2スキップの業務Action未実装                                                                                 | 読書記録・書籍GET・名刺と合わせて機能単位で実装。ADR-015・DB制約・同一Txを維持                                                                                                                                                                  |
| ログイン中の再設定／退会 | アカウント設定・退会専用Action未実装                                                                                                           | 第17.17節C案・本人試行制限・標準削除経路遮断を維持                                                                                                                                                                                              |

**実装差分・後続対応**

- STEP 1スキップActionは独自SkipStep1Result（成功dataなし・失敗messageのみ）を使用。第3章のActionResultへ合わせ、Serviceの状態不一致と内部障害を区別し、呼出側・テストも同期する。既存FOR UPDATE・本人ID・進捗検証を変更しない。
- 退会に必要なCookieキャッシュ無効化・標準deleteUser無効化の明示設定とHTTP経路遮断はmainに未確認。退会実装で検証する。現時点で標準削除経路が有効と断定しない。
- Better Authの標準プロフィール更新等、公開する認証HTTP入口から独自の名前・画像・進捗・退会等の制約を迂回できないか、プロフィール・退会実装時に直接HTTPテストで確認する。現在の登録before hookは登録パスだけが対象。認可検証の追加であり、新しい業務機能の提案ではない。
- 429の画面表示は確認できるが、X-Retry-Afterの取得・再試行案内の具体挙動は残る確認事項。認証結果とメール配信結果を混同しない。

### 11.16 公開前の重点検証と参照

| 検証領域           | 完了条件                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| 登録・ログイン     | 未認証でSessionなし、認証後自動ログインなし、正規の手動再送、名前・入力境界のサーバー検証                                            |
| メール認証・再設定 | 有効・無効・期限切れ・再利用の違い、再設定の使い捨て、登録有無非開示、申請のみでは既存Session維持                                    |
| 全Session失効      | 複数ブラウザ・実DBで変更後すべて失効。失敗時に不用意に失効しない。トークン・Credential更新・Sessionの整合                            |
| 認証制限・送信運用 | 既定値の境界、IP偽装対策、共有カウンター、非同期送信完走・秘密値非露出・監視・再申請                                                 |
| 初回設定           | STEP 1全件成功／失敗・進捗同時更新、STEP 2所有・読了・順序、保存とスキップ・名刺削除の競合、通信断・別端末、通常機能への直接アクセス |
| 退会・設定との連携 | 初回設定未完了者の退会例外、標準削除やプロフィール更新等の迂回経路の拒否、本人メールへのログイン中再設定申請                         |

正式な判定は[06_実装計画](../../roadmap.md)・[品質判定Issue #10](https://github.com/konyee11/koyori/issues/10)。関連：[01_共通設計・作業整理](01-common-conventions.md)第3章、[03_書籍検索・読書記録](03-books-reading-records.md)第9〜10章、[07_プロフィール・画像](07-profile-images.md)第14章、[09_アカウント退会](09-account-deletion.md)第17章、[002_認証基盤の選定](../../adr/0002-authentication-platform.md)、[015_名刺の表示順と欠番管理方式](../../adr/0015-profile-book-order-and-gaps.md)。図解は既存の基本設計・画面設計にある関連図を参照し、重複保存は行わない。

**2026-11-24精査記録**：旧未実装／未決定表記を補正し、確定済みの設定・URL・制限値・ADR-015、現行コードとIssueの検証記録を反映。業務仕様・認証方式・制限値を変更していない。コード変更・テスト再実行なし。
