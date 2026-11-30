# 05-05｜手紙の受信・配信

> **API設計の分冊**：[05_API設計](README.md)（索引）から参照してください。原文の章・節番号を維持しています。
> **仕様の優先順位**：[01_要件定義](../../requirements.md)を業務仕様の正本とし、後から確定した判断は古い「未決定」「検討案」より優先します。設計済み・未実装・未検証を区別します。

---

## 8. 受信機能API詳細設計（2026-11-24精査）

> **位置づけ**：本章は既存の要件定義第10章、DB設計の`DeliveryBatch`・`ReceivedLetter`、画面設計2章の確定事項をAPIへ落とし込む**設計案**。外部向けREST APIではなく、Next.js Server Components／Server Actionsで実現する。業務条件・共通`ActionResult<T>` ・9コード・排他方針は確定済み。関数名・個別DTO・エラー割当て等は実装時に具体化する。2026-11-24のmainでは認証・進捗ゲート付き/receive仮画面のみを確認。受信組・配信履歴・業務処理は未実装／未検証（第8.13節）。
>
> **2026-11-25確定（BR-46）**：「また今度」の任意読了登録（初期OFF）がONの場合のみ必要な読書記録を作成・更新。既存推薦元は維持、今回の手紙へ紐づけず通知なし。選択後の補充なし。現行の表示文言は「見送る」。

### 8.1 エントリポイント

| 関数名（案）                  | 種別             | 入力                                 | 主な役割                                                       |
| ----------------------------- | ---------------- | ------------------------------------ | -------------------------------------------------------------- |
| `getReceiveState`             | サーバー側クエリ | なし（ユーザーはセッション由来）     | 現在の組・3スロット・新組開始資格を取得。DBの状態を変えない    |
| `startDeliveryBatchAction`    | Server Action    | なし                                 | 新組をJSTで日次1回まで開始し、1〜3通を同時配信                 |
| `openReceivedLetterAction`    | Server Action    | `{ receivedLetterId: number }`       | 本人の現行未選択手紙を開封・本文取得                           |
| `selectReceivedLetterAction`  | Server Action    | `SelectReceivedLetterInput`（8.5節） | 読んでみる／見送るの確定。任意読了登録・必要な通知も同時に確定 |
| `replaceReceivedLetterAction` | Server Action    | `{ receivedLetterId: number }`       | 削除または管理者停止された現行未選択手紙の同スロット手動交換   |

- 引数に`userId`、`letterId`、`bookId`、`generation`、`deliveryReason`、`batchDateJst`などを渡して判定させない。これらはサーバーで取得・導出する。
- `receivedLetterId`は**DBで実際に配信された個別履歴のID**。同じスロットに後続配信があれば古いIDは無効な操作対象となる。`batchId + slotNumber`だけで「現在の手紙」を黙って対象にすると、遅延操作が別の手紙へ適用される危険がある。
- 読取・更新ともセッション、本人のDB進捗completedを確認。更新入口では入力検証後、本人受信履歴・最新受信組・現行スロット・業務条件を必要なロック後に再評価する。非公開対象の不在・他人宛ては同じNOT_FOUND（ADR-013）。receivedLetterIdは物理INTEGERの正の整数範囲を検証し、任意の数値や古いIDをそのまま受理しない。
- クライアントによるボタン無効化は補助。成立可否の正本はサービス層とDB。

### 8.2 `getReceiveState`と画面へ返す最小限の情報

**提案型（表示用DTO）**

```typescript
type SlotNumber = 1 | 2 | 3;
type LetterChoice = "want_to_read" | "declined";

type SlotView =
    | { slotNumber: SlotNumber; kind: "empty" }
    | {
          slotNumber: SlotNumber;
          kind: "envelope";
          receivedLetterId: number;
          status: "unopened" | "opened";
          addressee: string;
      }
    | {
          slotNumber: SlotNumber;
          kind: "selected";
          choice: LetterChoice;
      }
    | {
          slotNumber: SlotNumber;
          kind: "unavailable";
          reason: "deleted" | "suspended";
          receivedLetterId: number;
          canReplace: boolean;
      };

type ReceiveState = {
    batch: null | {
        id: string;
        startedAt: string; // ISO 8601

        slots: [SlotView, SlotView, SlotView];
    };
    canStartNewBatch: boolean;
    startBlockedReason: null | "already_started_today" | "pending_active_letter";
};
```

- `getReceiveState`を**読み取るだけ**では`DeliveryBatch`も`ReceivedLetter`も増やさない。
- `batch`は本人の最新の受信組（started_at DESC）。JST当日開始済みかはDB時刻と式UNIQUEのJST日付で判定する。batchがnullなら画面は空欄3スロットを表示するだけで、仮の組ID・配信行を作らない。
- `slotNumber`は常に1〜3。配信されなかったスロットは`empty`のまま、後から初回補充しない。
- `ReceivedLetter`で各スロットの最大`id`が「現在の封筒」。
- 有効な未選択手紙がある場合、次の受信組を開始できない。削除・管理者停止による無効な未選択手紙のみなら妨げない。
- 削除・管理者停止中は、**以前開封した場合も**`addressee`・本文・書籍・作者情報を含めない。
- 選択済みは選択結果のみを返し、後から削除・管理者停止されても選択結果を維持して交換させない。表示上の判定は現行履歴なし→empty、選択済み→selected、未選択かつ削除／停止→unavailable、それ以外の未選択→envelopeの順。Letterの削除状態をReceivedLetter.statusへ新設しない。
- `envelope`でも未開封時は**宛名以外の本文・書籍情報・世代・作者情報を返さない**。開封済み未選択の本文は`openReceivedLetterAction`で認可を確認して取得する。
- 通常の状態取得では最新組だけを返すため、新組開始後に旧組の封筒をcanReplace:falseで追加表示する必要はない。古い組のIDを指定した操作は拒否する。新組開始による旧資格の失効は最新組の入れ替わりで判断し、旧行へ終了時刻を保存しない。
- DTOに含むのは表示・操作に必要な情報だけ。未開封／開封済み封筒の状態取得にLetter ID・Book ID・Google Volume ID・作者ID等を追加せず、HTML／RSC payload・事前fetch・キャッシュ・エラー等からも漏らさない。本人ごとの状態を共有キャッシュへ格納しない。取得中・失敗を候補0件と混同しない。

**出会いナビへの最小投影**。本人・進捗ゲート付きの `getReceiveState` の状態判定を再利用し、最新組の現行 `envelope`（未開封・開封済み未選択）を数えて0〜3とする。有効な交換分も含め、選択済み・削除・停止・空を除外する。初回開封だけでは減らさず、選択・削除・停止・交換後は最新を反映する。 `canStartNewBatch` を別に渡し、残数から資格を推測しない。本文・宛名・作者情報・操作IDをナビへ渡さず、共有キャッシュに保存しない。取得失敗・取得前・未接続は0件に置換しない。ナビ押下は `/receive` への遷移だけ。P03で表示構造、P09で受信状態を接続する。

### 8.3 `startDeliveryBatchAction`：新しい受信組

![受信組開始とランダム抽選](../../assets/05-02-delivery-batch-start.svg)

[Figmaで図解を開く](https://www.figma.com/design/KROfa706Bbd94jlRttIjDu?node-id=51-51)

**レスポンス（設計案）**

```typescript
type StartDeliveryBatchData =
    { outcome: "created"; state: ReceiveState } | { outcome: "no_candidates"; state: ReceiveState };
```

`no_candidates`は正常に条件を調べた結果、配信可能な手紙が見つからなかった**業務上の結果**。組を作成せず、翌時点でも再試行できる。共通ActionResultは既に確定済み。個別DTO案では`ActionResult<StartDeliveryBatchData>` の成功dataにoutcome:no_candidatesを含める方針を優先し、新規AppErrorCodeを追加しない。候補0件とDB障害／通信結果不明を区別する。

**トランザクションの順序**

1. 認証済み受信者`User`行を`SELECT ... FOR UPDATE`で最初にロックする。
2. DB時刻を使い、JSTで本日既に開始済みの受信組がないかを再判定する。本人の在籍・進捗もロック後に確認する。日付境界をまたぐロック待ち／候補抽出において開始資格とstarted_atの日付を整合させる具体的なDB時刻取得位置は実装前に決め、式UNIQUEを最終保証とする。
3. 直前の受信組の最新スロットに、有効な未選択手紙が残っていないか調べる（`deleted_at`・`delivery_suspended_at`を参照）。
4. 配信候補を既存ルールどおり抽出する。自分のLetter、削除・停止、過去に本人へ配信した同Letter、本人のブロック対象、本人に現在ReadingRecordがあるBook、同組ですでに配信したBookを除外する。新規組では今回の選出済みBookを順次除外し、旧組のBookを一律に除外しない。候補の書籍同一性はBookのUNIQUEなGoogle Volume IDに基づく（内部Book IDで照合可）。**第16.9節**：従来どおり受信者Userの`FOR UPDATE`を最初に取得し、候補確定前にも当該受信者が作者をブロックしていないか再検証する。
5. PostgreSQLの`random()`で1通ずつ候補を選ぶ。同組内でBookが重複しないよう候補を再絞り込みし、候補Letterを`FOR SHARE`でロックして有効性を確認する。**第16.10節でA案確定**：候補作者のUser行には追加の排他ロックを取得せず、ロック済みLetterの作者・公開状態と受信者によるBlockを確定直前に再検証する。
6. 候補0通なら**`DeliveryBatch`も`ReceivedLetter`もINSERTしない**。
7. 候補1〜3通なら同じトランザクション内で新`DeliveryBatch`とその`ReceivedLetter`（理由`initial`、状態`unopened`）をINSERTする。受信組と最低1件の履歴を同時確定し、候補不足分に仮行を作らない。IDはDB採番、スロット・理由・時刻はサーバー側で設定する。
8. COMMIT成功後、封筒表示用の安全なデータを返す。新組開始によって旧組の未使用交換資格が失効することを、最新組判定で整合的に保証する。

- `DeliveryBatch(user_id, JST日付)`の式UNIQUEと`ReceivedLetter`の制約を併用する。
- **受信成立とGoogle Booksからの書誌情報取得を分離**する。受信処理中にGoogle Books APIを待たない。未開封の書誌情報は配信成功後も事前取得しない。抽選は第8.11節の共通条件を使う。
- 受信ボタン連打の後続リクエストが当日作成済みを検知したら新組を作らず、画面側で`getReceiveState`を再取得する。
- 登録エラーならトランザクションをロールバックし、組を半端に成立させない。

### 8.4 `openReceivedLetterAction`：開封

**入力**

```typescript
type OpenReceivedLetterInput = {
    receivedLetterId: number; // 正の整数、Zodで検証
};
```

**レスポンス例**

```typescript
type OpenReceivedLetterData = {
    openedNow: boolean;
    letter: {
        receivedLetterId: number;
        addressee: string;
        body: string;
        generation: number;
        googleVolumeId: string;
    };
};
```

- 本人の受信履歴であり、本人の**最新の受信組**に属し、該当スロットの最新ReceivedLetterであり、状態がunopenedまたはopened、Letterが未削除・非停止のときだけ開封できる。以前の組の未選択履歴を直接指定して開封できない。
- すでに`opened`なら日時ではなく状態を保持し、本文を再取得できる。初回演出用の`openedNow`はfalse。
- `unopened`なら同トランザクションで`opened`へ更新し、本文・書誌取得用のGoogle Volume ID・世代等を返す。
- すでに選択確定した手紙は受信画面の開封APIで本文を返さない。読書リストから推薦元を再閲覧する機能は別の認可済みクエリを使用する。
- 削除または管理者停止中なら本文・宛名・Book情報・作者情報を返さず、`getReceiveState`で交換・状態表示を更新する。選択後の推薦元再閲覧は本人ReadingRecordに基づく別クエリ（第9.3節）。
- Letterの削除・停止と開封が競合する場合は、受信者User行をロックした後、Letterの有効性を同じトランザクションで再確認し、必要な共有ロックを取得する（具体的なロック順序・SQLはDB結合テストで検証）。
- 開封のCOMMIT成功を確認してから認可済みの本文・書誌IDを返し、初回のみopenedNow=trueとする。開封後に別途Google Booksを取得し、書誌取得に失敗しても成立済みの開封を巻き戻さない。開封後のみBookDetail相当の表紙・タイトル・著者・取得可能な出版社・刊行日・ISBNを表示する。版・判型は明示情報がある場合のみ表示し、推測しない。古い応答による状態上書きは防ぎ、再取得時に削除・停止・選択済みなら新たに本文を返さない。

### 8.5 `selectReceivedLetterAction`：選択と任意読了登録

![受信手紙の選択と任意読了登録](../../assets/05-03-letter-selection-reroll.svg)

[Figmaで図解を開く](https://www.figma.com/design/KROfa706Bbd94jlRttIjDu?node-id=51-99)

**入力**

```typescript
type SelectReceivedLetterInput =
    | { receivedLetterId: number; choice: "want_to_read" }
    | { receivedLetterId: number; choice: "declined"; registerFinished: boolean };
```

**レスポンス例（設計案）**

```typescript
type SelectionData = {
    choice: "want_to_read" | "declined";
    state: ReceiveState;
};
```

- 受信者本人のUser行を最初にFOR UPDATEでロックし、本人宛て・最新受信組・現行スロットの最新履歴・opened・未削除・非停止を検証する。選択と削除／停止の成立順をLetterの必要な共有ロック等で同期し、対象ReadingRecordの現行状態を必要なロック後に確認する。具体SQL・全体ロック順は第8.12節で実装前に検証する。
- 確認モードは画面状態であり、確定ボタンを押すまではDB更新しない。
- 最初に確定した選択をあとから別の選択に変更できない。通信断で結果不明な場合は状態取得で確認する。
- **`want_to_read`**：本人に記録がなければ推薦元付きで作成。`want_to_read`かつ推薦元なしなら既存記録へ推薦元を設定。別推薦元がある／すでに`finished`なら拒否。新たな成立かつ通知条件を満たす場合のみ元手紙の作者へwant_to_read通知。受信者が作者をブロックしている場合は通知を抑止する（第16.9節）。通知抑止だけを理由に既受信手紙の選択を拒否しない。イベントキーwant_to_read:received_letter:{ReceivedLetter.id}とNotificationのUNIQUEを併用し、選択・読書記録・必要な通知を同一Txで確定する。補充しない。別推薦元・既読の拒否を自動的に任意読了登録へ変更しない。
- **`declined`**：`registerFinished: false`なら記録を変更せず選択確定。trueならBR-46に従い未登録は推薦元なしfinished作成、既存want_to_readは元推薦元を維持してfinishedへ更新、既存finishedは変更しない。通知なし・補充なし。選択と必要な記録更新は同じTx。
- 入力は厳格な判別共用体として検証し、want_to_readにregisterFinishedを指定する要求や、declinedでbooleanが欠落する要求を拒否する。本人・対象Bookはサーバーで導出し、選択済み状態を再処理しない。

- 古いreceivedLetterIdへの再送・別タブの競合は最新組・履歴検査で拒否する。ReadingRecordの更新・ReceivedLetterの選択・必要なNotificationが途中で失敗した場合は全体をROLLBACKする。通信結果不明時は状態を再取得する。

表示文言は「見送る」に統一する。内部 `declined`、BR-46、任意読了登録の初期OFF、通知・補充なし、Tx・補償交換の手順は維持する。

### 8.6 `replaceReceivedLetterAction`：削除・管理者停止の補償交換

![削除・停止手紙の補償交換](../../assets/05-04-delivery-replacement.svg)

[Figmaで図解を開く](https://www.figma.com/design/KROfa706Bbd94jlRttIjDu?node-id=51-153)

**入力**

```typescript
type ReplaceReceivedLetterInput = {
    receivedLetterId: number;
};
```

**レスポンス（設計案）**

```typescript
type ReplacementData =
    | { outcome: "delivered"; state: ReceiveState }
    | { outcome: "no_candidates"; state: ReceiveState };
```

- 受信者User行を最初にロックし、本人宛て・最新スロット・未選択・**最新の受信組**であることを検証する。
- 対象Letterの削除／停止状態をロック後に再検証し、deleted_at IS NOT NULLならdeletion_replacement、未削除かつdelivery_suspended_at IS NOT NULLならmoderation_replacementをサーバー側で決定する。クライアントには配信理由を指定させない。対象Letterの状態を候補確定まで整合させる具体的なロックは第8.12節。
- **削除・停止のどちらでもない手紙、選択済み手紙、すでに旧組になった手紙は交換を拒否**する。
- 候補を1通抽選し、同スロットへ`ReceivedLetter`を**新規INSERT**する。旧履歴は上書きしない。新しい封筒は`unopened`。**第16.9節**：候補作者へのBlock条件を受信者Userロックの保護下で再検証する。
- 候補0件ではINSERTせず交換資格を維持する。再試行できる（正常な業務結果のoutcome:no_candidates案）。新組の開始が失敗した場合も旧資格はそのまま。交換に成功すると同スロットに有効な未選択手紙が届くため、次の組開始を妨げる。
- 通常配信数に含めない。業務上の交換回数制限を付けない。
- 停止解除時は最新状態を再取得して交換可否を判定する。現在の未選択履歴が再び有効か、旧組／旧スロットになったかを区別し、既に交換済みの古い履歴を現在の封筒に戻さない。停止解除と新組開始・交換の成立順／表示細部は実DBで確認する。補償交換APIのレート制限値は未決定であり、業務上の交換上限とは別。

### 8.7 排他制御と再送時の動作

| 競合・通信状況                             | 期待する状態                                                                                                                                        |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 受信ボタンの同時押下                       | 同じJST日付の受信組は高々1つ                                                                                                                        |
| 既存組の削除・停止交換と次の組開始         | User行ロック後に再評価し、交換または新組開始の片方だけが資格を満たす                                                                                |
| 同じ封筒の選択を2回送信                    | 2回目は最新状態を確認し、追加通知・配信をしない                                                                                                     |
| 古い組・古いスロット履歴で開封／選択／交換 | 現行組・現行ReceivedLetter.idでないため拒否                                                                                                         |
| 配信直後に作者がLetter削除                 | 既受信は無効表示に切り替わり、未選択なら補償交換可能                                                                                                |
| Letter停止と開封が同時                     | ロックで成立順を検証。停止中は本文を返さない                                                                                                        |
| 通信結果が不明                             | 新規操作を無条件に繰り返す前にgetReceiveState等で確定済みの状態を確認。最新表示だけでは当該要求の選択や交換成立を特定できない場合に成功を断定しない |

**MVPの冪等性**は既存の業務状態、UNIQUE/CHECK、トランザクションによる**重複確定防止**まで。リクエストID専用列・テーブルによる完全なexactly-onceは採用しない。

**セキュリティ上の注意**：すでにブラウザへ返した本文を、後から管理者停止した瞬間に端末から完全消去することは保証できない。サーバーの以降のレスポンスでは非表示にし、画面再取得・タブ復帰時に状態を反映する。

### 8.8 エラー表示への対応（設計案）

- `UNAUTHENTICATED`：認証が失効した。
- `ONBOARDING_REQUIRED`：オンボーディング未完了。
- `VALIDATION_ERROR`：履歴ID・選択値が不正。
- `NOT_FOUND`：他ユーザー宛て、または存在しない受信履歴（存在情報を開示しない）。
- `CONFLICT`：本人宛ての既知の履歴で、当日組開始済み、前組の有効未選択手紙、未開封の選択要求、選択済み、最新履歴でない、交換資格失効、他画面の読書記録更新等の業務条件不成立（割当て案）。他人のIDや不在はNOT_FOUNDのまま。詳細は安全なメッセージと状態再取得で表し、非公開の作者・Block関係等を漏らさない。
- `INTERNAL_ERROR`：DB障害・予期しない例外。本人にエラー詳細やSQLを返さない。

初回配信・交換の候補0件は、想定される**正常な業務結果**として`outcome: "no_candidates"`を返す案を優先する。共通の9コードに新しい値を追加しない。補償交換等の操作頻度制限を設定した場合はRATE_LIMITEDと区別し、外部書誌障害も抽選候補0件と混同しない。

### 8.9 主要テスト（未実施）

1. 受信画面表示だけでは受信組も配信履歴も作成されない。
2. JSTで1日1組、候補0通では組0件、候補1〜2通では空スロットの後日補充なし。
3. 同じ組・過去の配信履歴・現在の読書記録・ブロックから候補を適切に除外。
4. 開封前に本文・書誌情報・世代・投稿者情報が漏れない。
5. 開封、再開封、選択後の開封拒否、管理者停止後の非表示。
6. `want_to_read`の記録作成／推薦元未設定レコード再利用と通知重複防止。
7. 2択・任意読了登録OFF／ON、未登録／want_to_read／finished、別版の明示選択、通知なし、補充なし。
8. 削除→交換→再削除→再交換、停止→交換、候補0件で資格維持、停止解除時の再評価。
9. 旧組の交換と新組開始の同時実行で、両方は成立しない。
10. 選択・交換の二重送信、複数タブ、古い`receivedLetterId`指定、通信断。
11. PostgreSQLの`FOR UPDATE`・`FOR SHARE`取得順序、デッドロック、採番IDの順序仮定を実DB結合テストで検証。
12. `declined`かつ`registerFinished: true`で既存want_to_readの場合、元推薦元NULL／非NULL双方について既存行更新・推薦元維持・通知ゼロ・選択との原子性を検証する。OFFでは既存記録を一切変更しない。

ナビの追加検証（未実施）：0〜3、初回開封、選択、削除・停止と有効な交換、残数と開始資格の別判定、失敗・未接続と0の区別、ナビ遷移による配信行非作成、画面共通DTOに手紙固有情報を含めないこと。

### 8.10 既存読書記録との競合（BR-46確定）

- `declined`かつ`registerFinished: false`：記録を変更しない。trueの場合のみ次の3状態に応じる。
- 記録なし：推薦元なしの`finished`を作成する。
- 既存`want_to_read`：同じ行を`finished`へ更新し、`finished_at`を設定する。`source_letter_id`はNULL／非NULLを問わず維持する。
- 既存`finished`：記録を更新しない。
- **今回受信した手紙との新たな推薦関係は作らず、通知も作らない**。既存推薦元がある場合はその手紙の読了者数に状態更新を反映する。
- 選択確定と必要な記録更新を1トランザクションにまとめる。受信者のUser行を最初にロックし、再検証する。
- 読書リストからの通常読了と受信画面の任意読了登録では通知規則が異なる。クライアントに通知可否を決めさせない。

### 8.11 配信候補の共通条件と状態導出（確定仕様の整理）

初回、削除補償、管理者停止補償で同じ候補条件を使用する。候補検索・ロック取得・確定直前の再検証を区別する（要件定義第10.2節、DB設計第6章、ADR-007／008）。

| 除外する候補                 | 確認するデータ                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 自分の手紙                   | Letter.author_user_idと受信者ID                                                                               |
| 削除／停止中・作者不在       | Letterの削除／停止／作者参照・作者在籍                                                                        |
| 本人への過去配信済み同一手紙 | ReceivedLetterの本人×Letter。選択・補償等の理由を問わず全組の履歴                                             |
| 受信者がブロックした作者     | Blockの受信者→作者。反対方向だけでは除外しない                                                                |
| 本人が現在登録している書籍   | ReadingRecordの本人×Book。2状態とも除外                                                                       |
| 同一組で既に配信した書籍     | 現行組の全ReceivedLetter→Letter.book_id。削除済み骨格・旧スロット履歴も含む。初回では今回選出済みのBookも除外 |

同じ手紙の再配信禁止と、同じ本の組内重複禁止は別。読書記録がなくなっても同一Letterを再配信しないが、別組で同じBookの別Letterを受信することは他条件を満たせば可能。PostgreSQLのORDER BY random()で1通ずつ選ぶ既存方式を維持し、候補の抽出結果を確定根拠にせず、受信者Userロックと候補Letter FOR SHARE取得後に最新条件を再検証する。候補が無効化した場合の再選出の具体SQL・回数上限は実装前に検討し、技術的障害を正常な候補なしへ読み替えない。

| 操作     | 新規履歴の理由                | 通常配信数への影響   | 候補0件                                |
| -------- | ----------------------------- | -------------------- | -------------------------------------- |
| 新組開始 | initial（1〜3行）             | 初回配信数のみ       | 組も履歴も作らず、前の状態・資格を保持 |
| 削除補償 | deletion_replacement（1行）   | 通常配信数に含めない | 交換資格維持                           |
| 停止補償 | moderation_replacement（1行） | 同上                 | 交換資格維持                           |

通常配信は1組初回最大3通。補償交換は別扱い。現在の封筒は組×スロットごとの最大ID。成功履歴だけ追加し、過去行を新しいLetterへ上書きしない。DB設計の3列／8列構成、式UNIQUE・複合FK・初回部分UNIQUE・CHECKを維持し、is_current・終了時刻・受信用DailyUsage・リクエストIDは追加しない。

### 8.12 トランザクション・同時実行の実装前確認

| 操作     | 確定した同期・原子性                                                            | 実装時の追加検証                                                                     |
| -------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 開始     | 受信者User FOR UPDATE→候補Letter FOR SHARE→組・配信INSERT                       | JST境界、候補無効化、採番順、0件、前組の資格判定                                     |
| 開封     | 同じ受信者User先行、対象Letterの有効性と開封を同期                              | 選択・停止／削除との競合、初回のみopenedNow                                          |
| 選択     | 受信者User先行、必要な対象Letter／ReadingRecordのロック、選択と関連更新の単一Tx | 通常登録・通常読了・読書記録削除との競合、別推薦元・通知抑止、記録更新失敗時ROLLBACK |
| 補償交換 | 受信者User先行、対象資格と候補Letter FOR SHARE、成功履歴追加                    | 停止解除・旧組切替・重複要求・候補無効化                                             |
| 状態取得 | 認可済み本人の現行組・最大履歴・回数から導出。更新しない                        | 複数SQLの場合の読み取り一貫性、古い応答、非公開情報の除外                            |

候補作者Userへ追加の明示的な排他ロックを取得しない（第16.10節確定）。受信者がブロック者となる配信除外・通知抑止は受信者Userロックが同期点であり、ロック後に別SQLで最新Blockを確認する。既存配信はBlock登録だけで取り消さない。退会・削除・停止との成立順および暗黙のFKロックも含めて検証する。

**必須確認**：選択時のLetterとReadingRecordの相対順、通常の一括登録と候補除外の同期、新組開始と停止解除が競合した場合の現行組判定、対象Letterと複数候補Letterのロック順を実DBで確認する。既存の受信者User先行FOR UPDATEを弱めたり、作者Userロックを独断で追加したりしない。候補0件の正常結果と制約違反・ロック失敗・タイムアウト等を明確に分ける。DBがTx中断を確定した場合のみ安全な限定再試行を検討し、COMMIT不明は照会を優先する（分冊04第12.11節、DB設計第11章）。書誌通信はTx外。

### 8.13 現行実装・重点検証（2026-11-24）

- アプリmainのsrc/app/receive/page.tsxはセッション・本人UserのDB進捗を確認し、未認証を/login、未完了を/onboardingへ遷移させる仮画面。受信Service／Action、DeliveryBatch／ReceivedLetter、選択・通知・交換は未実装。Issue #16はPR #22でマージ・クローズ済み。推薦元付きReadingRecordを書き込む前にLetter／ReceivedLetter参照先と必須複合FK2本を追加し実DB検証する（分冊03第9.8節）。
- 第8.9節のテストに加え、未開封のHTML／RSC／ネットワークDTOの秘匿、旧組IDでの開封拒否、選択済みかつ削除／停止の表示、Block方向の独立性・既存受信の保持・通知抑止、候補無効化と0件／DB障害の区別、初回・交換の全件原子性、日付境界・採番・ロック待ち・退会の並行処理を確認する。テストは未実施。
- 関連図解は[01_要件定義](../../requirements.md)第10章、[03_データベース設計](../database.md)第6・11章、[04_画面設計](../ui.md)第2章を参照。関連ADR：[007_受信組と配信履歴の管理方式](../../adr/0007-delivery-batches-and-history.md)、[008_排他制御と冪等性の実現方式](../../adr/0008-locking-and-idempotency.md)、[013_非公開情報の存在秘匿方式](../../adr/0013-concealing-private-resource-existence.md)、[015_名刺の表示順と欠番管理方式](../../adr/0015-profile-book-order-and-gaps.md)。既存図を重複作成しない。

**精査記録**：最新組・現行履歴の認可、DTOの情報境界、抽選共通条件、通知抑止、候補0件と失敗、交換資格・ロックの検証事項を整理した。業務仕様・採用方式・実装コードは変更なし。

> **2026-11-25仕様更新**：受信2択・任意読了登録への変更理由は[016_受信時の選択と任意読了登録](../../adr/0016-receive-selection-and-optional-reading-record.md)を参照。旧3択・既読再抽選は廃止。補償交換は維持。
