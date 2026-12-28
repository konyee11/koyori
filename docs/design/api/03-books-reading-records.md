# 05-03｜書籍検索・読書記録

> **API設計の分冊**：[05_API設計](README.md)（索引）から参照してください。原文の章・節番号を維持しています。
> **仕様の優先順位**：[01_要件定義](../../requirements.md)を業務仕様の正本とし、後から確定した判断は古い「未決定」「検討案」より優先します。設計済み・未実装・未検証を区別します。

---

## 9. 読書記録APIの詳細設計（2026-11-24精査）

> 本章の操作・通知・DB制約は要件定義第8章、画面設計3章、DB設計のReadingRecord詳細に準拠。共通ActionResultと業務仕様は確定済み。P06-Aの登録入口とDTOは第9.6節の確定契約に従い、その他の未確定の関数名・DTOは設計案とする。mainの実装・検証状況は第10.12節を参照。

### 9.1 操作一覧

| 関数名（案）                    | 実装入口                                 | 入力                                                                                   | 役割                                 |
| ------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------ |
| `getReadingRecords`             | Server Componentから呼ぶサーバー側クエリ | `status: "want_to_read" \| "finished"`、推薦元フィルター（任意、既定はすべて）、ページ | 本人の読書リストを状態・推薦元で取得 |
| `getReadingRecordDetail`        | サーバー側クエリ                         | `readingRecordId: string`                                                              | 本人の書籍詳細・状態を取得           |
| `getSourceLetterForRecord`      | サーバー側クエリ                         | `readingRecordId: string`                                                              | 本人が登録した推薦元手紙の再閲覧     |
| `finishReadingRecordAction`     | Server Action                            | `{ readingRecordId: string }`                                                          | 読書リストからの通常の読了登録       |
| `deleteReadingRecordAction`     | Server Action                            | `{ readingRecordId: string }`                                                          | 読書記録を削除                       |
| `registerBooksAsFinishedAction` | Server Action                            | `RegisterBooksAsFinishedInput`（第9.6節）                                              | 通常の書籍検索から読了本を一括登録   |

入力のUUID、配列、Volume IDはZod等で検証する。本人ID・推薦元ID・読了登録日時・通知先はクライアント指定を信用せずサーバーで取得する。通常の読取・更新は本人認証とオンボーディング完了が必要。非公開対象の不存在／他人所有は共通NOT_FOUND（ADR-013）。入口での確認とTx内での最新状態の再検証を区別する。

### 9.2 読書リスト・書籍詳細

- 取得はServer Componentsからサーバー側クエリを呼び、`ReadingRecord.user_id = session.user.id`を常に条件に含める。別ユーザーのIDは情報を返さず`NOT_FOUND`として扱う。
- リストは`want_to_read`／`finished`の2状態を返し、`recordId`、BookのGoogle Volume ID、`status`、`finishedAt`など必要最低限の属性で構成する。
- **05D・03A改訂（2026-11-25確定）**：一覧カードの封筒マーク用に、本人ReadingRecordの`source_letter_id IS NOT NULL`から導く推薦元有無の真偽値（例：`hasSourceLetter`）を返す。推薦元ID・作者・宛名・本文や感想資格を一覧表示用に返す必要はない。削除・管理者停止中のLetterでも記録の推薦元が保持されている限りtrue。読書状態に加え「手紙からの出会い」の指定時だけ`source_letter_id IS NOT NULL`を条件に加え、常に本人IDで絞る。許可済みの状態・フィルターのみ受け付け、サーバー側で本人・状態・推薦元条件を絞り込んでからページング・書誌取得を行う。画面設計第3.1・6.1節の読了×推薦元ありへの遷移を支える。URLは `tab=want-to-read`／`tab=finished`、`source=letter`。タブ省略・不正値は「読んでみる」、絞り込み省略・不正値は「すべて」。P06-Bでは登録日時による順序のためReadingRecordに `created_at` を追加する。具体的な引数名・型は実装時に確定する。
- 表紙・書名・著者名等の外部書誌は、Google Booksから画面表示用に取得する。書誌API障害が起きてもDB上の読書記録は維持する。

#### P06-Bの実装契約（2026-12-24確定）

- 通常画面は本人認証・オンボーディング完了の確認後にServer Componentからサーバー側クエリを呼ぶ。本人IDは認証の結果から渡し、画面やURLの任意の本人IDを受け付けない。専用HTTP APIやClient Componentによるデータ取得は追加しない。
- DB照会は `src/features/reading/` の `getReadingRecords`（一覧）・`getReadingRecordDetail`（記録IDによる詳細）が担当し、Google Booksへの通信は担当しない。詳細ではUUID検証を行い、本人条件と記録IDで一度に照会する。不正ID・不存在・他人所有はNOT_FOUND、DB障害は取得エラーとして区別し、書誌の404は読書記録の不存在と扱わない。
- 一覧は `want_to_read` を `created_at DESC, id DESC`、`finished` を `finished_at DESC, id DESC` で並べ、1ページ最大12件を返す。URLは `page`（省略・不正値は1、OFFSETが安全に扱える正の整数）。OFFSETは `(page - 1) * 12`、LIMITは13。13件目の有無で次ページを判定し、表示対象だけを返す。結果範囲外のページは同じ条件の1ページ目へ戻す。推薦元フィルターで0件なら必要に応じて同じ状態のフィルターなしの存在確認を行い、通常の空状態と区別する。総件数の取得やユーザー操作によるソートは追加しない。
- 一覧・詳細のDB取得結果は `recordId`、`googleVolumeId`、`status`、`finishedAt`、`hasSourceLetter` を基礎とし、一覧は次ページの有無も返す。並び替え専用の登録日時や推薦元IDを表示目的なしに返さない。
- DB取得後、表示用の書誌取得サービス（`src/features/books/`）へ取得対象Volume IDを渡す。本人単位の既存利用枠を対象件数分だけ原子的に一括予約し、成功後に既存Book Serviceで最大4件並列取得する。空なら予約・外部通信は不要。13件目は予約・書誌取得対象外。詳細は1枠。同一処理内の重複取得を避け、外部通信はTx外、失敗しても予約は返却しない。
- ページ・詳細などの書誌取得を伴う遷移では、意図しない事前取得によって利用枠を消費しないようにNext.jsのLinkの `prefetch={false}` 等を適用し、本番ビルドでも明示遷移前に上流へ送らないことを確認する。
- 残枠不足・予約失敗では書誌APIを呼ばない。一部または全書誌取得失敗・表紙欠損・予約失敗の場合も、本人の読書記録を保持して取得できた書誌・代替表示・再取得手段を返す。DB取得失敗と空状態は別に扱う。
- P06-Bでは一覧と本人読書記録詳細の基本情報まで。From / To、推薦元再閲覧、読了・削除、感想資格の判定・表示は参照先の実装と合わせて後続工程で対応する。未実装の情報や操作を成功・利用可能と見なさない。

[ADR-025](../../adr/0025-library-reading-records.md)参照。

#### 後続工程の書籍詳細

- 詳細画面では推薦元があれば、`none`・`available`・`deleted`・`suspended`に相当する表示状態を返す案とする。削除・停止中は推薦元手紙の作者・宛名・本文を含めない。書籍自体の公開書誌と推薦手紙の作者情報を混同しない。
- **05A合意（2026-11-25）**：本人ReadingRecordに紐づく現存Feedbackを送信者本人の範囲で照合し、送信済みなら本人用の閲覧導線に必要な識別子を返す。元Letter削除・停止時も既存Feedbackの閲覧認可は独立して判定する。未送信なら分冊06第4.8節の資格に従い「感想を書く」の表示可否を判定する。取得失敗と資格なしは区別し、他人のBlock関係や非公開情報を返さない。本文・開封情報は詳細画面の導線判定用データへ含めず、閲覧操作時に本人認可を再検証する。具体的な表示DTO・取得方法は実装時に確定する。

**書籍詳細のFrom / To**。入口は本人の現存ReadingRecord IDで、Book IDはその記録から取得する。

| 表示項目                   | 取得条件                                                                                                                                                                          |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fromの推薦元・送信済み感想 | 現在のReadingRecordのsourceと、その記録IDに紐づく本人送信分。削除・再登録で旧推薦元や旧感想を再紐付けしない                                                                       |
| Toの送った推薦             | 同一Book、本人作者、未削除のLetter。管理者停止中も含める。未作成の場合の資格は分冊04第12.3節に従う                                                                                |
| Toの届いた感想             | 本人 `recipient_user_id` と `Feedback.source_letter_id → Letter.book_id` で絞る。元Letterの論理削除で落とさず、本人から送信者へのBlockをページング前に除外。最新3件、追加10件ずつ |

候補とカードの表示条件のみ返し、本文はそれぞれの本人認可付き閲覧入口で取得する。送信側へ開封状態は返さない。受信感想は検索・絞り込みを追加せず、分冊06第4.3〜4.5節を適用する。

### 9.3 推薦元の再閲覧

`getSourceLetterForRecord`では、`ReadingRecord.id`とログイン本人の`user_id`を確認し、記録が持つ`source_letter_id`をたどる。元Letterが削除済みなら削除案内、管理者停止中なら閲覧不可案内を返し、本文・宛名・投稿者情報は返さない。元Letterが有効なときだけ表示用本文を取得する。**この再閲覧でReceivedLetterの開封・選択状態は変更しない**。公開書誌GETの任意Volume IDから非公開推薦元の対応を逆引きする機能を設けない。

### 9.4 通常の読了登録：`finishReadingRecordAction`

入力例：

```typescript
type FinishReadingRecordInput = {
    readingRecordId: string; // UUID
};
```

処理：

1. セッション、オンボーディング進捗、ID、本人所有を検証する。
2. **第16.9節で追加確定**：トランザクションでまず**本人User行を`FOR NO KEY UPDATE`でロック**し、次に本人所有のReadingRecordをロックし、存在・所有・最新状態を再検証する。`want_to_read`なら`finished`に更新し、`finished_at`をDB時刻で設定、`source_letter_id`を維持する。通知発生元本人が通知先作者をブロックしていれば通知を生成しない。第16.9節に従いUserロック取得後に別SQL文で最新Blockを確認する。通知抑止は読了更新自体を拒否する理由ではない。
3. 推薦元があり、Letter未削除・送り主在籍などの通知条件が成立する場合に限り、`finished`通知を**同じトランザクション**で作成する。イベントキーは`finished:reading_record:{ReadingRecord.id}`。重複は一意制約でも防ぐ。
4. すでに`finished`なら日時を再設定せず通知も増やさない。推薦元なし・削除済みの推薦元でも通常読了は可能。管理者停止の閲覧条件を独断で別の通知条件に変更しない。
5. 更新成功後に最新状態を再表示する。推薦元付きの通常読了では画面設計どおり事前確認ダイアログを用いる。

**BR-46との違い**：受信画面の「見送る」の任意読了登録で同じ状態変化が発生しても通知を作成しない。操作の由来をサービス層の別の入口で区別し、クライアントに`notify`を指定させない。

### 9.5 読書記録削除：`deleteReadingRecordAction`

- 入力は本人所有の`readingRecordId`のみ。画面で削除確認を表示するが、確認済みフラグを認可の代わりにはしない。
- **2026-11-24確定（ADR-015）**：トランザクションで認証済み本人User行を最初にFOR UPDATEでロックし、次に本人所有の対象ReadingRecordをロック・再検証して削除する。名刺追加・解除・並び替え・STEP 2保存と共通のUserロックで同期する。ProfileBookは該当複合FKのCASCADEに従って削除する。位置の欠番は許容し、次の名刺追加時に必要なら同一Txで再割当てする（[07_プロフィール・画像](07-profile-images.md)第14.3節）。全体のロック順・デッドロック・途中例外は実DBで検証する。
- 送信済みFeedbackについては**`reading_record_id`だけNULL化して本文・推薦元IDを保持**する。複合FKには列指定`ON DELETE SET NULL (reading_record_id)`の手書きSQLマイグレーションを維持する。
- 既存通知、公開Letterと世代関係、過去の配信履歴は削除しない。Bookも削除しない。現存ReadingRecordを集計する読者数・読了者数から除外される。再登録は新しい記録とし、旧推薦元・名刺を自動復元しない。
- 成功したブラウザでは、対象の未送信感想本文のローカル退避を消去する。別端末のブラウザ保存領域は遠隔削除できない。

### 9.6 通常の読了本一括登録

[Issue #61](https://github.com/konyee11/koyori/issues/61)（P06-A）で、通常登録のServer Actionと、後続のSTEP 1で再利用する共通処理を整備する。本節と第10.8節が確定契約。採用理由は[ADR-024](../../adr/0024-book-registration-proof.md)を参照する。

> 旧[図解05-01（SVG）](../../assets/05-01-bulk-book-registration.svg)・[Figma原図](https://www.figma.com/design/KROfa706Bbd94jlRttIjDu?node-id=51-3)は、全冊のGoogle Books再照会と通常登録のロック方式が未確定だった時点の資料。本節で確定した署名検証、必要時の再照会、共通利用枠、登録上限と本人User先行ロックを図には未反映。実装時は本文を優先する。

```typescript
type RegisterBooksAsFinishedInput = {
    books: Array<{ volumeId: string; registrationProof?: string }>;
};

type RegisteredFinishedBook = {
    volumeId: string;
    readingRecordId: string;
    readingStatus: "finished";
};
```

- `books`は1〜10冊、Volume IDは重複不可。各IDは第10章と同じ1〜128文字の半角英数字・`_`・`-`で、`registrationProof`は任意の文字列、入力上限128文字。Zodで型・件数・重複・項目を検証する。本人ID、進捗、読了日時、推薦元、書誌は登録入力に含めない。
- 今回の登録対象Volume IDに対応する本人の`want_to_read`または`finished`が1件でもあれば全件失敗。対象外の書籍の記録は判定に含めない。通常登録は`completed`の本人のみ許可し、進捗を変えない。STEP 1の別入口は`step1`の本人を許可し、登録と`step2`への進捗更新を同一Txで確定する。Action同士の呼び出しは行わない（分冊02第11.3節）。

#### 処理の責務

| 関数                                   | 責務                                                                                                                                                 |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `registerBooksAsFinishedAction`        | 本人認証、通常登録の進捗確認、Zod入力検証、結果・エラーのActionResult変換                                                                            |
| `registerBooksAsFinished`              | 業務全体を統括する。本人の現在状態と対象書籍の既登録を事前確認し、書籍検証を委ねる。業務Txを管理し、Tx内で本人User行を先にロックして進捗を再確認する |
| `verifyBooksForRegistration`           | `reserveBookApiQuota`で全冊分を予約し、業務Tx外で全冊を署名付きトークンまたは必要時の`getBook`で検証する（第10.8節）                                 |
| `reserveBookApiQuota`                  | 本人の共通利用枠を要求した冊数分まとめて予約。GETでは1枠（第10.4節）                                                                                 |
| `registerBooksAsFinishedInTransaction` | 本人Userロックと進捗確認を済ませた呼び出し元の`tx`で、対象書籍の既登録を再確認し、Book・ReadingRecordを一括登録する。自らTxを開始・コミットしない    |

1. Actionの検証後、`registerBooksAsFinished`は本人状態と対象書籍の既登録を事前確認する。`verifyBooksForRegistration`が冊数分を別Txで予約し、業務Txの外で全冊の書籍検証を終える。
2. `registerBooksAsFinished`は業務Txを開始し、本人User行を最初に`FOR UPDATE`でロックして進捗を再検証する。続いて同じTxで`registerBooksAsFinishedInTransaction`を呼ぶ。登録関数は対象書籍の本人の既登録を再確認し、Volume ID昇順でBookを一括INSERTする。BookのVolume ID競合にのみ`ON CONFLICT DO NOTHING`を適用する。別SQLで既存分を含む全Book IDを取得する。続いてReadingRecordを一括INSERTし、`RETURNING`で新規記録を得る（[DB設計](../database.md)第4.3節）。
3. ReadingRecordは`finished`、`source_letter_id = NULL`、`finished_at`はDB時刻。通知は生成しない。ReadingRecordの競合を無視せず、途中失敗はBook・ReadingRecord、およびSTEP 1の進捗更新を全件ロールバックする。

#### 成功・エラー契約

通常登録の返却型は `ActionResult<RegisteredFinishedBook[]>`。コミット成功を確認してから`volumeId`・`readingRecordId`・`readingStatus`を返す。画面は検索結果を保持し、返却DTOで本人の状態を更新して選択を解除できる。登録成功の確認だけを目的にGoogle Booksを再取得する必要はない。

| 既存のコード           | 条件                                                                |
| ---------------------- | ------------------------------------------------------------------- |
| `UNAUTHENTICATED`      | 有効なセッションがない                                              |
| `ONBOARDING_REQUIRED`  | 現在の進捗が操作の許可条件を満たさない                              |
| `VALIDATION_ERROR`     | 入力の型・件数・長さ・Volume ID・重複が不正                         |
| `CONFLICT`             | 対象書籍の本人の既登録、または同じ本人・書籍のReadingRecord挿入競合 |
| `NOT_FOUND`            | 必要時の`getBook`で対象書籍が存在しない                             |
| `RATE_LIMITED`         | Koyori側の共通利用枠が要求冊数に足りない                            |
| `UPSTREAM_UNAVAILABLE` | Google側の429、タイムアウト、通信障害、不正応答など                 |
| `INTERNAL_ERROR`       | 署名鍵設定不備、利用枠予約の確認不能、その他の内部障害              |

失敗時は選択を保持する。競合または結果不明時は、対象Volume IDを既存の詳細GET（`GET /api/books/volumes/[volumeId]`）で再照会し、本人の`readingStatus`と`readingRecordId`を確認する。STEP 1では進捗も既存の進捗取得で確認する。再照会が失敗した場合は最新状態を未確認として扱う。確認できた現在状態は今回の要求のコミットを証明しないため、成功を断定せず、自動再送しない。応答・ログには秘密鍵、トークン値、上流応答の生データや内部例外の詳細を含めない。

### 9.7 主なテスト（未実施）

| ケース                               | 期待結果                                                           |
| ------------------------------------ | ------------------------------------------------------------------ |
| 他人のレコードIDを指定               | 情報を漏らさず取得・更新・削除拒否                                 |
| 通常読了の二重送信                   | `finished_at`は上書きせず通知は高々1回                             |
| 通常読了と受信時の任意読了登録の競合 | 読書記録を重複させない。**成立した操作に対応する通知規則**を適用   |
| 受信時の任意読了登録で既存推薦元あり | 元の`source_letter_id`を維持し、通知なし、元推薦元の読了者数に反映 |
| 受信時の任意読了登録で推薦元なし     | NULL維持、通知なし                                                 |
| 推薦元Letterが削除済み               | 通常の読了更新は可能、新規通知なし。再閲覧は本文非表示             |
| 読書記録削除                         | ProfileBook解除、送信済みFeedback・通知・配信・既存Letter維持      |
| 一括登録で1件競合・不正ID            | 全件ロールバック、UIの選択保持                                     |
| 通信結果不明                         | サーバー状態を再取得し、未確認の成功メッセージを出さない           |

追加検証（未実施）：現在のReadingRecordと同一Bookの範囲差、元Letter削除、読書記録の削除・再登録、管理者停止中の本人推薦、Block除外前後の3／10件、他人IDとDTO本文非返却。

### 9.8 実装順序と推薦元の必須制約

- Issue #16ではReadingRecordの6カラム・3 UNIQUE・状態／日時CHECK・User／Book FK・マイグレーション・実DBテストを扱う。2026-11-28に[PR #22](https://github.com/konyee11/koyori/pull/22)のmain反映とIssue #16の完了を確認した。推薦元の必須複合FK2本は[Issue #21](https://github.com/konyee11/koyori/issues/21)で追加・検証する。
- 参照先Letter／ReceivedLetterがないため、複合FK `(source_letter_id, book_id) → Letter(id, book_id)` と `(user_id, source_letter_id) → ReceivedLetter(user_id, letter_id)` は後続で必ず追加する。MATCH SIMPLEによるNULL許容と、非NULLの場合の書籍一致・本人の配信履歴を検証する。**両FKの追加・実DB検証まで非NULL推薦元を書き込む業務処理を実装・公開しない**。確定制約をMVPから削除しない。
- Bookの3列構成を維持し、外部書誌の恒久保存を増やさない。退会に伴う物理削除順・一部FKのON DELETEはDB設計第10・14章の実装前判断事項を維持する。
- 次の機能は実装計画とIssueに従う。P05で完成した書籍GETと本人状態付与を基盤とし、P06で一括登録のService／ActionとUIを順次接続する。共通ActionResult・9種類のAppErrorCodeは分冊01第3章で確定済み。書籍GETの成功型・エラー割当ては第10章に従い、更新系は各操作で定める。

## 10. Google Books API連携の詳細設計（2026-11-21・GET Route Handler確定）

> **確定済みの要件**：Google Books API v1だけを書誌検索・表示に利用。BookはUUID、Google Volume ID、作成日時のみを保存。オンボーディングSTEP 1／通常書籍検索は「検索ボタン・Enterで明示検索」「初回10件・もっと見るで10件ずつ」「検索結果と選択状態を分離」。一括登録は全件成功・全件失敗。受信未開封の書誌・本文は非公開。
>
> **2026-11-21確定（A案）**：書籍検索・検索結果詳細は**GET Route Handler**、初期表示・読書リストの読み取りは**Server Component→Book Service**、一括登録は**Server Actions→Reading Service**。独立APIサーバーは追加しない。**実装状況**：Book ServiceはIssue #14で実装済み（第10.12節）。現行の外部fetchタイムアウトは8秒。Issue #59・TASK 04で両GETの入出力・HTTP応答・レート制限・キャッシュ方針を確定した。P06-Aの登録上限・外部通信・署名検証の確定仕様は第9.6・10.8節を参照する。

### 10.1 利用する外部API（確定済み）

| 用途                                             | Google Books API v1                                          | 注意                                              |
| ------------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------- |
| 書籍検索                                         | `GET https://www.googleapis.com/books/v1/volumes`            | `q`必須、`startIndex=0,10,20...`、`maxResults=10` |
| 検索結果からの詳細表示・登録時に必要な外部再検証 | `GET https://www.googleapis.com/books/v1/volumes/{volumeId}` | サーバーで実在性・Volume ID・必須書名を検証       |
| 読書リスト／手紙等の書誌表示                     | 上記`volumes.get`を共通Book Serviceから使用                  | 取得失敗時もReadingRecord・Letterを保持           |

参照：[Google Books volumes.list](https://developers.google.com/books/docs/v1/reference/volumes/list)、[volumes.get](https://developers.google.com/books/docs/v1/reference/volumes/get)。

### 10.2 外部検索API（確定） `GET /api/books/search`

```text
GET /api/books/search?q=東野圭吾&startIndex=0
```

- `q`は必須。前後の空白を除いた後に1〜200文字。検索対象はGoogle Books APIに限定し、言語・版形態等による暗黙の絞り込みは行わない。ISBN-10／13らしい単独入力はハイフン・空白を除去し、ISBN-10末尾のXも扱う。形式とチェックディジットを検証し、有効なISBNだけを`isbn:`検索に変換する。不正なISBN入力は`VALIDATION_ERROR`とし、通常の書名・著者名検索は維持する。ISBNで候補が得られなければ書名・著者での検索を案内する。書籍の同一性はGoogle Volume IDで判定する。
- `startIndex`は省略時0。指定時は0〜190の整数かつ10の倍数。空文字や範囲外の値を拒否する。`q`と`startIndex`のみ受け付け、未定義の名前や同名パラメータの重複は拒否する。`maxResults`はサーバーで10固定とし、クライアントが指定した場合は拒否する。
- 成功時は`{ items, startIndex, nextStartIndex }`を直接返す。各要素にBook Serviceの`BookSearchItem`の書誌フィールドと第10.4節の本人読書状態を含める。
- Googleの検索結果から書名欠損や第10.3節の形式に合わないVolume IDの候補を除外する。次位置はGoogleの生の候補件数・`totalItems`を基に判定し、表示用の除外後の件数は使わない。生の候補が0件、取得の終端、または`startIndex=190`に達した場合は`nextStartIndex: null`とする。除外の結果として表示が0件でも、上限前に次の位置があれば続けて取得できる。
- 著者名なしは「著者不明」、表紙なしはプレースホルダー、未取得の出版社・刊行日は省略する。刊行日を補完せず、取得文字列の精度を維持する。STEP 1では通常画面への導線を出さず、通常検索で`/library/[recordId]`へ遷移した場合は遷移先で本人認可を再検証する。登録成功後は本人の最新状態・IDを再取得する。検索時の表示は登録可否の保証に使わず、登録Actionで再検証する。

### 10.3 書誌詳細API（確定） `GET /api/books/volumes/[volumeId]`

```text
GET /api/books/volumes/OBM3AAAAIAAJ
```

- Volume IDはデコード済みの単一パスセグメントとして検証する。1〜128文字の半角英数字・`_`・`-`のみ。クエリパラメータは全て拒否する。
- Google応答のVolume IDにも同じ制約を適用する。詳細の応答IDが不正または要求IDと不一致の場合は、上流の異常応答とする。
- 成功時はBook Serviceの`BookDetail`の書誌フィールドと第10.4節の本人読書状態を含む詳細DTOを直接返す。
- Google Booksの`volumeInfo.industryIdentifiers`からISBN-10／ISBN-13を**取得できた場合だけ**格納する。ISBNなしでも登録可能。
- `volumeInfo.description`はHTMLを含み得る。**HTMLを無加工で`dangerouslySetInnerHTML`へ渡さず**、安全にテキスト化またはサニタイズする。画面用DTOでは安全なプレーンテキストを推奨する。
- 表紙画像URLもGoogleのレスポンスを無条件に信用せず、画像配信元とURL形式を検査し、Next.jsの画像許可設定・利用条件に従う。
- 検証済みのVolume IDをURLの1パスセグメントとしてエンコードし、固定のGoogle Booksホストに送る。
- STEP 1と通常検索で読み取り専用の詳細モーダルを共通化し、閉じても検索条件・スクロール位置・選択状態を保持する。
- **未開封の受信手紙を手がかりとする書誌参照は提供しない**。このエンドポイントに`receivedLetterId`を入力させず、受信開封処理が認可して初めて書籍IDをクライアントへ返す。

### 10.4 認証・本人読書状態・レート制限

- 書籍検索・書誌詳細のGETは、有効なセッションを持つ本人に全オンボーディング状態（`step1`・`step2`・`completed`）で許可する。未認証・セッション失効は拒否する。進捗の参照・判定や進捗確認専用のDB照会を行わず、`ONBOARDING_REQUIRED`は返さない。[ADR-022](../../adr/0022-book-get-onboarding.md)参照。
- STEP 2の画面は引き続き、本人の読了済みReadingRecordのみをサーバー側で取得して表示する。検索・絞り込みUIは設けない。通常画面と更新系処理は、分冊02第11.4節と各操作の契約に従って進捗を確認する。
- 検索・詳細とも本人IDをセッションから取得する。検索では返却対象のVolume ID群、詳細では対象の1件を使い、`Book.google_volume_id`と`ReadingRecord(user_id, book_id)`を本人IDで絞って一括照会する。`readingStatus`と`readingRecordId`を同じ照会結果から付与する。他人の状態や記録IDは返さない。
- 詳細エンドポイントは公開書誌に対する検索結果の詳細表示用。受信履歴とGoogle Volume IDの対応関係を未認可のユーザーに返さない。セッション認証は検索APIと共通にする。
- APIキーは`GOOGLE_BOOKS_API_KEY`のような**サーバー環境変数**で保持する。Client Componentやレスポンス、ソースマップに含めない。Google側でも可能な範囲でキー利用範囲・API制限を設定する。

#### 本人読書状態のHTTP DTO（P06-A拡張後）

```typescript
type OwnReadingRecord =
    | { readingStatus: null; readingRecordId: null }
    | { readingStatus: "want_to_read" | "finished"; readingRecordId: string };

type BookRegistrationProof = { registrationProof: string };

type BookSearchResponse = Omit<BookSearchResult, "items"> & {
    items: Array<BookSearchItem & OwnReadingRecord & BookRegistrationProof>;
};
type BookDetailResponse = BookDetail & OwnReadingRecord & BookRegistrationProof;
```

本人記録がないときは両方`null`。存在するときは有効な読書状態と本人の記録IDを組にする。`BookSearchItem`・`BookSearchResult`・`BookDetail`は既存のBook Serviceの型を維持し、HTTP DTOへの変換時に本人状態と、P06-Aで正常な検証済み書籍への`registrationProof`を加える（第10.8節）。

#### レート制限

1. P05で検索・詳細GETが共用する本人ID単位の固定窓を導入した。P06-Aでは一括登録、P06-Bでは本棚・本人読書記録詳細の書誌取得も同じ窓を使う。最初の許可から60秒で最大30枠。GETは有効なセッションと入力の確認後に1枠、一括登録は事前確認後に登録対象冊数分、本棚・本人読書記録詳細は本人DB照会後に表示対象の書誌件数分を要求する（0件なら予約しない）。
2. `reserveBookApiRequest`を`reserveBookApiQuota`に拡張・改名する。PostgreSQLの既存`book_api_rate_limits`で要求全枠を原子的に予約し、確定してから検証・Google Books呼び出しを行う。部分予約や、上流障害・業務失敗後の予約返却は行わない。
3. 残枠が要求枠未満なら、GETは`429 RATE_LIMITED`と`Retry-After: 60`、一括登録はActionResultの`RATE_LIMITED`。DB障害や予約結果不明は`INTERNAL_ERROR`（GETは500）。本棚・本人読書記録詳細では残枠不足と予約失敗を表示用書誌取得エラーとして区別し、DB取得済みの読書記録は維持する。いずれもGoogle Books呼び出し・登録の業務書き込みを開始しない。

テーブルと競合制御は[DB設計](../database.md)第4.4節を参照する。[ADR-023](../../adr/0023-book-api-rate-limits.md)の固定窓を[ADR-024](../../adr/0024-book-registration-proof.md)で拡張する。

### 10.5 Book Serviceの責務

**当初の責務説明用コード（現行実装のファイル・型は第10.12節）**

```typescript
type SearchBooksInput = {
    query: string;
    startIndex: number;
};

type GetBookInput = {
    googleVolumeId: string;
};

// UI用の結果を返す。セッション認証はHTTP入口で行い、
// 登録済み状態の参照は認可を保った独立したクエリを経由する。
async function searchBooks(input: SearchBooksInput): Promise<unknown>;
async function getBook(input: GetBookInput): Promise<unknown>;
```

現行実装はGoogle応答をunknownとして受け、Zodでパースし型付きBookSearchResult／BookDetailへ正規化する。上の説明用コードのunknown返却は実コードではない。共通サービスは固定Googleホストへの`fetch`、タイムアウト、429／5xx、同一リクエスト内のVolume ID重複排除を担当する。

**重要**：`Book Service`を経由しても、Google Books APIの呼び出しをDBトランザクション内に入れない。一括登録時は外部IDの事前検証後に短いDBトランザクションを開始し、登録可能性は内部DBでも再確認する。

### 10.6 UIの「もっと見る」と古い応答の制御

1. 検索実行ボタン（またはIME変換確定でないEnter）で`startIndex=0`を要求する。入力中の自動検索はしない。
2. 正常応答を`items`へ反映し、`nextStartIndex`を保存する。取得位置はGoogleへ要求した10件単位で管理。
3. 「もっと見る」で次の`startIndex`を要求し、**検索語と取得済み結果はそのまま**にして成功分だけ追記する。
4. Google Volume IDが同じ結果は画面表示上で重複しないよう整える。ただし取得位置は表示件数で修正しない。
5. 検索語変更時は結果と取得位置を新しい検索の状態へ置き換える。選択中のVolume ID集合とパネル状態は維持する。
6. **AbortControllerとリクエスト世代番号／検索クエリの照合**で、古い応答が新しい検索結果を上書きしないようにする。キャンセルのみを整合性の保証に使わない。
7. 0件応答なら空状態表示。初回失敗は検索結果領域で再試行。追加取得失敗は既存一覧を保持して下部に再試行表示。選択状態・未保存の登録候補はどの場合も保持する。

### 10.7 HTTP応答とキャッシュ（確定）

成功は`200`で検索または詳細のDTOを直接返す。正常な検索0件はページング情報と`items: []`を返す。失敗本文は`{ error: { code, message, fieldErrors? } }`とする。`message`はクライアントに公開できる文言を使い、入力の項目別エラー（`Record<string, string[]>`）がある場合は`fieldErrors`を添えられる。

| HTTP | code                   | 発生条件                                                                                     |
| ---- | ---------------------- | -------------------------------------------------------------------------------------------- |
| 400  | `VALIDATION_ERROR`     | 検索語、ISBN、取得位置、Volume ID、未定義・重複パラメータなどの入力不正                      |
| 401  | `UNAUTHENTICATED`      | セッションなし・無効・失効                                                                   |
| 404  | `NOT_FOUND`            | 詳細取得の対象なし（Googleの詳細取得404）                                                    |
| 429  | `RATE_LIMITED`         | Koyoriの固定ウィンドウの残枠がない。`Retry-After: 60`                                        |
| 500  | `INTERNAL_ERROR`       | 制限確認不能、本人状態の照会失敗、設定不備などの内部障害                                     |
| 502  | `UPSTREAM_UNAVAILABLE` | Googleの不正JSON・不正スキーマ・詳細IDの不正または不一致、通信障害、上流5xx、検索時の404など |
| 503  | `UPSTREAM_UNAVAILABLE` | Google側の429                                                                                |
| 504  | `UPSTREAM_UNAVAILABLE` | 上流タイムアウト                                                                             |

- クライアントは400で入力修正、401でログインを案内する。詳細取得に失敗した場合は選択を保持し、制限や上流障害時は連続再試行を抑える。
- `AppErrorCode`の語彙を再利用する。Googleのエラー本文、APIキー、スタックトレース、無害化していないHTMLは返さない。上流障害が発生しても成立済みの読書記録・手紙・配信履歴などは保持する。
- 両GETのRoute Handlerが返すすべてのHTTP応答に、成功・失敗を問わず`Cache-Control: private, no-store`を付ける。P05ではGoogle取得結果・HTTP DTOのキャッシュを導入しない。WAF等のアプリ到達前の応答は各基盤の契約に従う。

### 10.8 署名付き書籍検証トークンと外部再検証

- 検索・詳細GETはGoogle Booksの正常な応答から検証できた書籍ごとに`createBookRegistrationProof`で`registrationProof`を発行する。発行はHTTPレスポンス層で行い、Book Serviceの書誌型は維持する。
- Node.js標準`crypto`のHMAC-SHA256を使用する。形式は`v1.<有効期限>.<署名>`、有効期限は発行から30分。署名対象は用途・バージョン・本人ID・Volume ID・有効期限とし、本人IDは認証済みセッションの値を使用する。境界が一意な直列化を定義し、発行と検証で共有する。
- 環境ごとのサーバー専用`BOOK_REGISTRATION_PROOF_SECRET`を認証用秘密鍵と分離する。HMACに渡す秘密鍵は32バイト以上とし、未設定・32バイト未満・不正値などの設定異常は`INTERNAL_ERROR`（GETは500）。鍵の設定異常をトークンの無効扱いにして外部再検証へ進めない。
- `verifyBookRegistrationProof`はバージョン、期限、本人・Volume IDへの結び付け、署名の一致を確認する。受信署名と計算した署名をバイト列として扱い、長さが一致する場合にNode.js標準`crypto.timingSafeEqual`で比較する。形式不正や長さ不一致はトークン無効とする。有効期限に達したトークンは期限切れ。入力上限内で無効・期限切れ・未取得のトークンに対応する書籍は`getBook`で再検証する。有効なトークンの書籍は再取得を省く。トークンが示すのは発行時の書誌検証であり、登録資格・現在の書籍の存在は保証しない。
- `verifyBooksForRegistration`は検証を始める前に`reserveBookApiQuota`で全冊分の利用枠を予約する。予約を確定した後、再検証が必要な書籍だけを最大5件ずつ、最大2グループに分ける。各グループは`Promise.allSettled`で開始済みの全結果を待ち、1件でも失敗した場合は次グループと業務Txを開始しない。上流のタイムアウトは1件8秒、外部APIの自動再試行なし。これは登録全体のタイムアウト保証ではない。
- 全冊を検証してから第9.6節の業務Txを開始する。利用枠予約のTxは外部通信前に終了する。書誌やトークンのDB保存、キャッシュ基盤、新規ライブラリは追加しない。GETの`Cache-Control: private, no-store`を維持する。

### 10.9 利用規約・キャッシュの公開前確認

- Google Books APIは**公開データ取得でもGoogle側が要求するアプリ識別手段（APIキー等）**を設定する（Google公式Getting Started）。
- Google APIs Termsでは、許可なく恒久的な書誌データの複製・利用条件を超えたキャッシュを行えない。Bookへのタイトル・説明・書影・ISBNの恒久保存を行わない既存設計を維持する。
- **Volume IDそのものの長期保存可否・画像表示条件・適切なクレジット表記・キャッシュヘッダー**は公開前に最新の規約で確認する。今は利用許諾を確定したと扱わない。
- Google Books APIの利用規約には有料提供に関する独自条件もあるため、MVP以降の収益化を安易に前提としない。

公式参照：

- https://developers.google.com/books/docs/v1/getting_started
- https://developers.google.com/books/docs/v1/reference/volumes/list
- https://developers.google.com/books/docs/v1/reference/volumes/get
- https://developers.google.com/books/docs/v1/reference/volumes
- https://developers.google.com/books/terms
- https://developers.google.com/terms
- https://nextjs.org/docs/app/guides/backend-for-frontend

### 10.10 主なテスト（Serviceの実施記録は第10.12節）

1. 検索ボタン・Enter（日本語IME確定除外）だけで検索し、タイピング中は外部検索しない。
2. 初回10件、続き10件。候補欠損・表示重複があっても`startIndex`は0/10/20のまま進む。
3. HTTP直接呼び出しで両GETの未認証・セッション失効を拒否し、有効なセッションなら `step1`・`step2`・`completed` すべてで有効な入力を受け付ける。進捗確認用のDB照会を行わず、通常画面・更新系処理では既存の進捗制御が働くことを確認する。空の検索語・不正な取得位置・不正なVolume IDはサーバー側で拒否する。
4. タイトル・著者・表紙・出版社・刊行日・ISBN・紹介文の欠損時に代替表示。刊行日を勝手に補完しない。
5. `description`にHTML／スクリプトがあってもXSSを実行させない。
6. Googleの正常0件と429・タイムアウト・5xxを区別する。追加取得失敗時に既存結果と選択状態を失わない。
7. 前の検索結果が後から到着しても、最新検索結果・選択済みVolume IDを破壊しない。
8. 検索結果の本人読書状態が別タブで変化しても、登録Actionで再検証して全件原子性を維持。
9. 手紙未開封時に推薦書籍のVolume ID／書誌・本文が漏れない。
10. Google API障害時も既存のReadingRecord・Letter・配信履歴は消えない。
11. リクエストURL・ログ・レスポンスにAPIキーを露出させない。SSRFを防止する。
12. 外部利用規約に従うキャッシュ・表紙画像配信設定を本番公開前に確認する。

#### P05・TASK 04で定めた検証項目

| 観点             | 確認する内容                                                                                                                                                                                                                                                                                                |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 認証・本人認可   | HTTP直接操作で各GETの未認証・失効は401、全3状態の認証済み本人は利用可能。進捗照会を行わず、STEP 2 UI・通常画面・更新系の制御を維持。検索・詳細の両方で本人だけの状態とIDを同時に返し、未登録なら両方null。検索の複数候補は一括照会する                                                                      |
| 入力境界         | trim後の0／1／200／201文字、位置の省略・0・180・190・200、負数・小数・10の倍数以外、Volume IDの1／128／129文字と不正文字、未定義・重複キー、クライアント指定のmaxResults、ISBN-10／13の正規化・不正なチェックディジットを確認。Google応答のIDにも同じ制約を適用し、最終ページの次位置がnullになることを確認 |
| 実PostgreSQL     | 別接続で検索・詳細を混在させ、同じ本人の初回作成・上限到達・窓切り替えを競合させる。1窓の許可は最大30回で、別ユーザーは独立。拒否で窓を延長せず、退会で行を削除。上流障害後も枠を消費し、DB障害・予約結果不明時は500で上流呼び出しなし                                                                      |
| HTTP・キャッシュ | 成功DTOの直接返却、全エラーのステータス・本文、Koyori側429のRetry-After、両GETの全応答にprivate, no-storeが付くことを確認。異なるセッション間で応答や本人データを再利用しない                                                                                                                               |
| 上流障害・実通信 | 正常0件、詳細404、検索404、不正応答・通信障害、Google側429、タイムアウトを区別する。モック検証と区別してGoogle Books実通信で検索・ISBN・ページング・詳細を確認する                                                                                                                                          |

### 10.11 採用方針（2026-11-21確定）

**A案を採用**：検索は `GET /api/books/search`、検索結果詳細は `GET /api/books/volumes/[volumeId]`。GET Route HandlerからBook Serviceへ渡し、セッション認証・入力検証・正規化・エラー処理をサーバー側で行う。進捗確認の適用範囲は第10.4節と[ADR-022](../../adr/0022-book-get-onboarding.md)に従う。

- B案の検索用Server Actionsへの統一は採用しない。
- Google Books API v1の単独採用、Bookの3カラム構成、初回10件・追加10件、書誌情報の保存制限、書籍登録の全件原子性は変更しない。
- 両GETの方式・パスとP05のHTTP契約は第10.2〜10.7節で確定。内部Serviceの現行型・実装値は第10.12節に記録する。

### 10.12 Book ServiceとP05までの実装・検証記録

[Issue #14](https://github.com/konyee11/koyori/issues/14)・[PR #15](https://github.com/konyee11/koyori/pull/15)（mainにマージ済み）の範囲。下のBook Serviceの責務とIssue #14の検証記録は当時の確認結果。P05の実装・検証は[Issue #59](https://github.com/konyee11/koyori/issues/59)・[PR #60](https://github.com/konyee11/koyori/pull/60)に記録する。

| ファイル（src/features/books/以下） | 現在の責務                                                                                                                                                                                                      |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| services/google-books-client.ts     | 固定Google HTTPSホストへのGET。検索語trim・空拒否・安全な整数かつ10の倍数、Volume IDは英数字／アンダースコア／ハイフンのみ。maxResults=10、APIキーはサーバー環境変数、8秒タイムアウト、no-store、redirect:error |
| schemas.ts                          | 検索全体のtotalItems・items、個別Volumeの非空ID・書名・任意フィールドをZodで検証                                                                                                                                |
| services/search-books.ts            | 生候補の先頭最大10件を検証、不正候補除外・同一ページ内ID重複排除。生候補が1件以上かつstartIndex+10 < totalItemsの場合のみ次位置を返す                                                                           |
| services/get-book.ts                | 個別Volumeを検証し、要求IDと応答IDの一致を確認して詳細へ変換                                                                                                                                                    |
| normalizers.ts                      | 著者欠損は空配列、任意項目null、刊行日文字列を維持、表紙URLはbooks.google.com／books.google.co.jpのHTTP(S)をHTTPS化。説明文をhtml-to-textでテキスト化しリンクURL・画像・script・styleを除外                     |
| types.ts                            | BookSearchItem（書誌のみ）、BookSearchResult（items・startIndex・nextStartIndex）、BookDetail（ISBN・descriptionText追加）                                                                                      |

Service内のGoogleBooksErrorCodeはINVALID_INPUT、CONFIGURATION_ERROR、NOT_FOUND、RATE_LIMITED、UPSTREAM_ERROR、TIMEOUT、NETWORK_ERROR、INVALID_RESPONSE。これは共通AppErrorCodeとは別の内部分類であり、外部応答本文・秘密情報を含めずに入口で安全なエラーへ変換する。Googleの不正JSON・不正スキーマ・詳細ID不一致はINVALID_RESPONSE。現行のタイムアウトは個別外部リクエストの値で、一括登録全体の実行時間保証ではない。

**P05完了時点**。検索・詳細GETのセッション認証、本人状態付与、HTTPエラー変換、本人単位の利用枠はmain（`298c5fc`）に反映済み。通常読書リスト／詳細のServer Componentは内部Serviceを直接使う方針。署名付きトークン・一括登録はP06-A、画面接続はP06の後続対象。

| 検証項目                           | 実施状況・証拠                                                                                                                                                                                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 外部応答モックの単体テスト         | Issue #14に検索・詳細・正規化・異常系の成功記録。リダイレクト拒否追加時51件成功、その後の最大10件テスト追加も全件成功報告あり                                                                                                                     |
| 型検査・Lint・Prettier・CI         | PR #15、GitHub Actions run #14成功記録あり                                                                                                                                                                                                        |
| 実際のGoogle APIキー・通信・実画像 | Issue #14時点では未検証。P05で検索・詳細の実通信を検証（Issue #59・PR #60）。画像実環境の確認とは区別する                                                                                                                                         |
| 取得位置20までの継続               | 個別テストで直接確認していない旨をIssue #14に記録                                                                                                                                                                                                 |
| ReadingRecord                      | 2026-11-28確認。[Issue #16](https://github.com/konyee11/koyori/issues/16)は[PR #22](https://github.com/konyee11/koyori/pull/22)でmainに反映済み。推薦元の必須複合FK2本は[Issue #21](https://github.com/konyee11/koyori/issues/21)で追加・検証する |
| GET入口・一括登録・UI・認証認可    | GET入口と認証認可はP05完了。一括登録・UIはP06の実装・検証対象                                                                                                                                                                                     |

### 10.13 残る実装判断と公開前検証

- P06-Aの一括登録件数・共通利用枠・個別タイムアウトは第9.6・10.4・10.8節に従う。配備先でActionの実行時間を確認する。
- 検索・詳細GETのキャッシュ制御は第10.7節に従う。実画像配信元・URL形式・Next.js画像許可設定を検証し、外部書誌をプレーンテキストとして描画する。登録時には入力IDと検証トークンを検証し、必要な書籍だけを外部で再検証する。
- 0件・欠損除外のみの0件・生候補0件による終端、0→10→20、別タブで既登録へ変わった場合、古い応答、Google側429とKoyori側429の区別をHTTP／UIで検証する。
- 読了本一括登録は通常とSTEP 1で共通Serviceを再利用し、既登録1件で全件失敗、Bookの競合とReadingRecordの競合、途中例外、進捗との原子性・スキップとの競合を実PostgreSQLで確認する。書誌API通信はTx外。
- 読了・削除・推薦元再閲覧は本人認可、BR-46との通知差、ADR-015と名刺CASCADE、Feedbackの列指定SET NULL、複合FK2本とロック順を後続機能で検証する。未実装の制約を完成扱いしない。
- API利用条件・Volume ID長期保存・クレジット・画像・キャッシュ・利用量上限は公開前に公式条件を確認する。現時点で許諾を確定しない。品質判定は[06_実装計画](../../roadmap.md)・[Issue #10](https://github.com/konyee11/koyori/issues/10)。

**2026-11-24精査記録**：共通契約・本人認可・通知と削除・一括登録の原子性、Issue #16の必須複合FK、Book Serviceの実コードとIssue #14の検証証拠を整理した。業務仕様・確定方式・コードは変更していない。テスト再実行なし。既存図解（DB設計第4章、画面設計第3章）を参照し、重複図解は追加しない。

> **2026-11-25仕様更新**：受信は「読んでみる」「また今度」の2択。後者の確認時に任意読了登録（初期OFF）、既読再抽選は廃止、補償交換は維持。現行の表示文言は「見送る」。
