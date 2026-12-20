# 05-03｜書籍検索・読書記録

> **API設計の分冊**：[05_API設計](README.md)（索引）から参照してください。原文の章・節番号を維持しています。
> **仕様の優先順位**：[01_要件定義](../../requirements.md)を業務仕様の正本とし、後から確定した判断は古い「未決定」「検討案」より優先します。設計済み・未実装・未検証を区別します。

---

## 9. 読書記録APIの詳細設計（2026-11-24精査）

> 本章の操作・通知・DB制約は要件定義第8章、画面設計3章、DB設計のReadingRecord詳細に準拠。関数名・未確定の個別DTO・レスポンス名は提案であり、共通ActionResultと業務仕様は確定済み。mainの実装・検証状況は第10.12節を参照。

### 9.1 操作一覧

| 関数名（案）                  | 実装入口                                 | 入力                                                                           | 役割                                 |
| ----------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------ |
| `getReadingRecords`           | Server Componentから呼ぶサーバー側クエリ | `status: "want_to_read" \| "finished"`、推薦元フィルター（任意、既定はすべて） | 本人の読書リストを状態・推薦元で取得 |
| `getReadingRecordDetail`      | サーバー側クエリ                         | `readingRecordId: string`                                                      | 本人の書籍詳細・状態を取得           |
| `getSourceLetterForRecord`    | サーバー側クエリ                         | `readingRecordId: string`                                                      | 本人が登録した推薦元手紙の再閲覧     |
| `finishReadingRecordAction`   | Server Action                            | `{ readingRecordId: string }`                                                  | 読書リストからの通常の読了登録       |
| `deleteReadingRecordAction`   | Server Action                            | `{ readingRecordId: string }`                                                  | 読書記録を削除                       |
| `registerFinishedBooksAction` | Server Action                            | `{ volumeIds: string[] }`                                                      | 通常の書籍検索から読了本を一括登録   |

入力のUUID、配列、Volume IDはZod等で検証する。本人ID・推薦元ID・読了登録日時・通知先はクライアント指定を信用せずサーバーで取得する。通常の読取・更新は本人認証とオンボーディング完了が必要。非公開対象の不存在／他人所有は共通NOT_FOUND（ADR-013）。入口での確認とTx内での最新状態の再検証を区別する。

### 9.2 読書リスト・書籍詳細

- 取得はServer Componentsからサーバー側クエリを呼び、`ReadingRecord.user_id = session.user.id`を常に条件に含める。別ユーザーのIDは情報を返さず`NOT_FOUND`として扱う。
- リストは`want_to_read`／`finished`の2状態を返し、`recordId`、BookのGoogle Volume ID、`status`、`finishedAt`など必要最低限の属性で構成する。
- **05D・03A改訂（2026-11-25確定）**：一覧カードの封筒マーク用に、本人ReadingRecordの`source_letter_id IS NOT NULL`から導く推薦元有無の真偽値（例：`hasSourceLetter`）を返す。推薦元ID・作者・宛名・本文や感想資格を一覧表示用に返す必要はない。削除・管理者停止中のLetterでも記録の推薦元が保持されている限りtrue。読書状態に加え「手紙からの出会い」の指定時だけ`source_letter_id IS NOT NULL`を条件に加え、常に本人IDで絞る。許可済みの状態・フィルターのみ受け付け、サーバー側で取得対象を限定してから書誌取得・将来のページングを行う。通常は全件対象。画面設計第3.1・6.1節の読了×推薦元ありへの遷移を支える。URLは `tab=want-to-read`／`tab=finished`、`source=letter`。タブ省略・不正値は「読んでみる」、絞り込み省略・不正値は「すべて」。サーバー側の具体的な引数名とDTOは実装時に確定する。既存DB属性を利用し、新規テーブル・列は不要。
- 表紙・書名・著者名等の外部書誌は、Google Booksから画面表示用に取得する。書誌API障害が起きてもDB上の読書記録は維持する。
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

### 9.6 通常の読了本一括登録：`registerFinishedBooksAction`

![書籍検証と読了本一括登録](../../assets/05-01-bulk-book-registration.svg)

[Figmaで図解を開く](https://www.figma.com/design/KROfa706Bbd94jlRttIjDu?node-id=51-3)

```typescript
type RegisterFinishedBooksInput = {
    volumeIds: string[];
};
```

- 画面はGoogle Volume IDだけを送信する。サーバー側で書籍の存在・形式を確認し、必要なBook行を解決する。書名や表紙をクライアントから受け取って正本扱いしない。
- 本人にまだReadingRecordがない書籍のみ`source_letter_id=NULL`の`finished`を新規作成し、`finished_at`をDB時刻で設定する。入力は1冊以上・重複なし。既存`want_to_read`と`finished`は**変更しない**。入力に既存記録が1件でも含まれる場合は全件失敗とし、既存分を飛ばして部分成功させない（BR-45・第10.8節）。推薦通知は作らない。
- `Book.google_volume_id`と`ReadingRecord(user_id, book_id)`のUNIQUE制約を併用する。
- すべてのINSERTを**単一DBトランザクション**で実行する。1冊でも失敗なら全件ロールバック、部分成功なし。外部Google Books APIの待機はDBトランザクションの外側で行う。
- 成功時は検索画面に留まり、検索語・検索結果を保持して選択を解除。失敗時は選択を保持し再試行できるようにする。
- オンボーディングSTEP 1は同じ登録ロジックを再利用しても、`user.onboarding_status = step2`の更新まで一括確定する**別のアクション**とする。通常検索で進捗を変えない。STEP 1では本人Userを最初にFOR UPDATEでロックし、step1を再検証して保存と進捗変更を一括コミットする（第11.3節）。外部検証中のスキップ・退会等をDB処理時に再検証する。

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
- 次の機能は実装計画とIssueに従う。書籍GET入口・本人状態付与・一括登録のService／ActionとUIを順次接続する。共通ActionResult・9種類のAppErrorCodeは分冊01第3章で確定済み。書籍GETの成功型・エラー割当ては第10章に従い、更新系は各操作で定める。

## 10. Google Books API連携の詳細設計（2026-11-21・GET Route Handler確定）

> **確定済みの要件**：Google Books API v1だけを書誌検索・表示に利用。BookはUUID、Google Volume ID、作成日時のみを保存。オンボーディングSTEP 1／通常書籍検索は「検索ボタン・Enterで明示検索」「初回10件・もっと見るで10件ずつ」「検索結果と選択状態を分離」。一括登録は全件成功・全件失敗。受信未開封の書誌・本文は非公開。
>
> **2026-11-21確定（A案）**：書籍検索・検索結果詳細は**GET Route Handler**、初期表示・読書リストの読み取りは**Server Component→Book Service**、一括登録は**Server Actions→Reading Service**。独立APIサーバーは追加しない。**実装状況**：Book ServiceはIssue #14で実装済み（第10.12節）。現行の外部fetchタイムアウトは8秒。Issue #59・TASK 04で両GETの入出力・HTTP応答・レート制限・キャッシュ方針を確定した。一括登録件数と外部検証の総時間はP06の実装判断とする。

### 10.1 利用する外部API（確定済み）

| 用途                                       | Google Books API v1                                          | 注意                                              |
| ------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------- |
| 書籍検索                                   | `GET https://www.googleapis.com/books/v1/volumes`            | `q`必須、`startIndex=0,10,20...`、`maxResults=10` |
| 検索結果からの詳細表示・書籍登録前のID検証 | `GET https://www.googleapis.com/books/v1/volumes/{volumeId}` | サーバーで実在性・Volume ID・必須書名を検証       |
| 読書リスト／手紙等の書誌表示               | 上記`volumes.get`を共通Book Serviceから使用                  | 取得失敗時もReadingRecord・Letterを保持           |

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
- STEP 2の画面は引き続き、本人の読了済みReadingRecordをサーバー側で取得して絞り込む。通常画面と更新系処理は、分冊02第11.4節と各操作の契約に従って進捗を確認する。
- 検索・詳細とも本人IDをセッションから取得する。検索では返却対象のVolume ID群、詳細では対象の1件を使い、`Book.google_volume_id`と`ReadingRecord(user_id, book_id)`を本人IDで絞って一括照会する。`readingStatus`と`readingRecordId`を同じ照会結果から付与する。他人の状態や記録IDは返さない。
- 詳細エンドポイントは公開書誌に対する検索結果の詳細表示用。受信履歴とGoogle Volume IDの対応関係を未認可のユーザーに返さない。セッション認証は検索APIと共通にする。
- APIキーは`GOOGLE_BOOKS_API_KEY`のような**サーバー環境変数**で保持する。Client Componentやレスポンス、ソースマップに含めない。Google側でも可能な範囲でキー利用範囲・API制限を設定する。

#### 本人読書状態のHTTP DTO

```typescript
type OwnReadingRecord =
    | { readingStatus: null; readingRecordId: null }
    | { readingStatus: "want_to_read" | "finished"; readingRecordId: string };

type BookSearchResponse = Omit<BookSearchResult, "items"> & {
    items: Array<BookSearchItem & OwnReadingRecord>;
};
type BookDetailResponse = BookDetail & OwnReadingRecord;
```

本人記録がないときは両方`null`。存在するときは有効な読書状態と本人の記録IDを組にする。`BookSearchItem`・`BookSearchResult`・`BookDetail`は既存のBook Serviceの型を維持し、HTTP DTOへの変換時に本人状態を加える。

#### レート制限

1. 有効なセッションの確認と入力検証後、上流呼び出し前に本人IDで試行枠を予約する。検索・詳細は同じカウンターを共有し、最初に許可した要求から60秒の固定ウィンドウで最大30回まで許可する。
2. PostgreSQLの`book_api_rate_limits`で原子的に予約し、確定してからGoogle Booksを呼ぶ。上流障害が発生しても、許可済みの要求は消費済みとする。
3. ウィンドウ内で30回を消費済みの場合は`429 RATE_LIMITED`と`Retry-After: 60`を返す。DB障害や予約結果不明で制限を確認できない場合は`500 INTERNAL_ERROR`を返す。いずれもGoogle Booksを呼ばない。

テーブルと競合制御は[DB設計](../database.md)第4.4節、採用理由は[ADR-023](../../adr/0023-book-api-rate-limits.md)を参照する。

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
| 429  | `RATE_LIMITED`         | Koyoriの固定ウィンドウの枠を消費済み。`Retry-After: 60`                                      |
| 500  | `INTERNAL_ERROR`       | 制限確認不能、本人状態の照会失敗、設定不備などの内部障害                                     |
| 502  | `UPSTREAM_UNAVAILABLE` | Googleの不正JSON・不正スキーマ・詳細IDの不正または不一致、通信障害、上流5xx、検索時の404など |
| 503  | `UPSTREAM_UNAVAILABLE` | Google側の429                                                                                |
| 504  | `UPSTREAM_UNAVAILABLE` | 上流タイムアウト                                                                             |

- クライアントは400で入力修正、401でログインを案内する。詳細取得に失敗した場合は選択を保持し、制限や上流障害時は連続再試行を抑える。
- `AppErrorCode`の語彙を再利用する。Googleのエラー本文、APIキー、スタックトレース、無害化していないHTMLは返さない。上流障害が発生しても成立済みの読書記録・手紙・配信履歴などは保持する。
- 両GETのRoute Handlerが返すすべてのHTTP応答に、成功・失敗を問わず`Cache-Control: private, no-store`を付ける。P05ではGoogle取得結果・HTTP DTOのキャッシュを導入しない。WAF等のアプリ到達前の応答は各基盤の契約に従う。

### 10.8 登録時との連携と原子性

- ブラウザが一括登録のServer Actionへ送るのは、重複のないGoogle Volume ID配列。書名・著者・表紙の入力値を信頼しない。
- Server Actionでは各Volume IDを`volumes.get`で照合し、どれかが不正／取得失敗なら**DBトランザクション開始前に失敗**させる。入力選択は保持。
- 全件の外部検証後、DB内で`Book.google_volume_id`と`ReadingRecord(user_id,book_id)`のUNIQUE制約・現在の登録状態を再確認し、必要なBook／ReadingRecordを**全件一括コミット**する。
- 競合で1冊でも既存記録が見つかれば全件ロールバック。Google Books検索時点での「未登録」表示を確定根拠としない。
- オンボーディングSTEP 1は「読了本登録＋進捗をstep2へ変更」を同じトランザクションで処理する別のAction。通常検索では進捗に触れない。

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

#### TASK 04で追加する検証（未実施）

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

### 10.12 現行Book Serviceと検証状況（2026-11-24）

[Issue #14](https://github.com/konyee11/koyori/issues/14)・[PR #15](https://github.com/konyee11/koyori/pull/15)（mainにマージ済み）の範囲。以下は実コードの確認結果であり、新規のAPI契約を確定するものではない。

| ファイル（src/features/books/以下） | 現在の責務                                                                                                                                                                                                      |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| services/google-books-client.ts     | 固定Google HTTPSホストへのGET。検索語trim・空拒否・安全な整数かつ10の倍数、Volume IDは英数字／アンダースコア／ハイフンのみ。maxResults=10、APIキーはサーバー環境変数、8秒タイムアウト、no-store、redirect:error |
| schemas.ts                          | 検索全体のtotalItems・items、個別Volumeの非空ID・書名・任意フィールドをZodで検証                                                                                                                                |
| services/search-books.ts            | 生候補の先頭最大10件を検証、不正候補除外・同一ページ内ID重複排除。生候補が1件以上かつstartIndex+10 < totalItemsの場合のみ次位置を返す                                                                           |
| services/get-book.ts                | 個別Volumeを検証し、要求IDと応答IDの一致を確認して詳細へ変換                                                                                                                                                    |
| normalizers.ts                      | 著者欠損は空配列、任意項目null、刊行日文字列を維持、表紙URLはbooks.google.com／books.google.co.jpのHTTP(S)をHTTPS化。説明文をhtml-to-textでテキスト化しリンクURL・画像・script・styleを除外                     |
| types.ts                            | BookSearchItem（書誌のみ）、BookSearchResult（items・startIndex・nextStartIndex）、BookDetail（ISBN・descriptionText追加）                                                                                      |

Service内のGoogleBooksErrorCodeはINVALID_INPUT、CONFIGURATION_ERROR、NOT_FOUND、RATE_LIMITED、UPSTREAM_ERROR、TIMEOUT、NETWORK_ERROR、INVALID_RESPONSE。これは共通AppErrorCodeとは別の内部分類であり、外部応答本文・秘密情報を含めずに入口で安全なエラーへ変換する。Googleの不正JSON・不正スキーマ・詳細ID不一致はINVALID_RESPONSE。現行のタイムアウトは個別外部リクエストの値で、一括登録全体の実行時間保証ではない。

**実装済みと未実装の境界**：Book Serviceは認証・DB読書状態を扱わない。GET Route Handlerはmainに存在せず、セッション認証、本人readingStatus付与、HTTPエラー変換、アプリ側レート制限は後続。通常読書リスト／詳細のServer Componentは内部Serviceを直接使い、自アプリHTTPへの不要な往復を行わない。書籍一括登録のActionは外部実在性確認後に短いDB Txを開始する。

| 検証項目                           | 実施状況・証拠                                                                                                                                                                                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 外部応答モックの単体テスト         | Issue #14に検索・詳細・正規化・異常系の成功記録。リダイレクト拒否追加時51件成功、その後の最大10件テスト追加も全件成功報告あり                                                                                                                     |
| 型検査・Lint・Prettier・CI         | PR #15、GitHub Actions run #14成功記録あり                                                                                                                                                                                                        |
| 実際のGoogle APIキー・通信・実画像 | 未検証。モックの成功を実通信成功と扱わない                                                                                                                                                                                                        |
| 取得位置20までの継続               | 個別テストで直接確認していない旨をIssue #14に記録                                                                                                                                                                                                 |
| ReadingRecord                      | 2026-11-28確認。[Issue #16](https://github.com/konyee11/koyori/issues/16)は[PR #22](https://github.com/konyee11/koyori/pull/22)でmainに反映済み。推薦元の必須複合FK2本は[Issue #21](https://github.com/konyee11/koyori/issues/21)で追加・検証する |
| GET入口・一括登録・UI・認証認可    | 未実装／未検証                                                                                                                                                                                                                                    |

### 10.13 残る実装判断と公開前検証

- 一括登録件数と外部検証の総時間はP06で具体化する。P05の入力境界・10件固定・レート制限は第10.2〜10.4節の確定値に従う。
- 検索・詳細GETのキャッシュ制御は第10.7節に従う。実画像配信元・URL形式・Next.js画像許可設定を検証し、外部書誌をプレーンテキストとして描画する。検索時に受け取るIDも登録時に再検証する。
- 0件・欠損除外のみの0件・生候補0件による終端、0→10→20、別タブで既登録へ変わった場合、古い応答、Google側429とKoyori側429の区別をHTTP／UIで検証する。
- 読了本一括登録は通常とSTEP 1で共通Serviceを再利用し、既登録1件で全件失敗、Bookの競合とReadingRecordの競合、途中例外、進捗との原子性・スキップとの競合を実PostgreSQLで確認する。書誌API通信はTx外。
- 読了・削除・推薦元再閲覧は本人認可、BR-46との通知差、ADR-015と名刺CASCADE、Feedbackの列指定SET NULL、複合FK2本とロック順を後続機能で検証する。未実装の制約を完成扱いしない。
- API利用条件・Volume ID長期保存・クレジット・画像・キャッシュ・利用量上限は公開前に公式条件を確認する。現時点で許諾を確定しない。品質判定は[06_実装計画](../../roadmap.md)・[Issue #10](https://github.com/konyee11/koyori/issues/10)。

**2026-11-24精査記録**：共通契約・本人認可・通知と削除・一括登録の原子性、Issue #16の必須複合FK、Book Serviceの実コードとIssue #14の検証証拠を整理した。業務仕様・確定方式・コードは変更していない。テスト再実行なし。既存図解（DB設計第4章、画面設計第3章）を参照し、重複図解は追加しない。

> **2026-11-25仕様更新**：受信は「読んでみる」「また今度」の2択。後者の確認時に任意読了登録（初期OFF）、既読再抽選は廃止、補償交換は維持。現行の表示文言は「見送る」。
