# 03｜データベース設計 — Koyori（紙縒り）

> **正式資料**｜主要業務エンティティ、物理テーブル、制約、参照整合性、トランザクションの設計を定義する。
> **状態**：主要設計は確定。章構成再編・全14章の本文精査・全体整合性の確認を完了。名刺の欠番対策も確定。一部FKの物理削除動作・具体ロック循環は実装前の判断／検証対象（第14章）。主要図解11枚を作成・埋め込み済み（既存Mermaid全体ER図も維持）。未実装機能の実DB検証は別工程とする。
> **更新日**：2026-12-26｜関連：[01_要件定義](../requirements.md)・[02_基本設計](architecture.md)・[05_API設計](api/README.md)

---

## 1. 設計方針

**この設計で守る3つのこと**

1. 手紙を削除しても、他ユーザーの読書記録と**推薦の世代関係**を壊さない。
2. 読書記録を削除しても、過去の**配信履歴と送信済み感想**を失わない。
3. 同時に操作しても、**公開数・受信組・感想送信回数**のルールを超えない。

- PostgreSQL + Drizzle ORMで、アプリ固有の業務データを管理する。**接続ドライバーは`pg`（node-postgres）＋`drizzle-orm/node-postgres`**。本番Neon pooled URLとローカルDocker PostgreSQLで同じ接続コードを使い、`db.transaction()`内で複数SQLと行ロックを保持する（[02_基本設計](architecture.md)第6.1節）。
- **手紙の受信履歴・読書記録・推薦の世代関係は別々に保持**する。
- ユーザーごとの操作制限とデータの整合性を、業務ロジックだけでなくDB制約・トランザクションで保証する。
- 公開済みの手紙は削除後も世代関係を維持するための最小限のレコードを残す。
- **`better-auth@1.7.28`と`@better-auth/drizzle-adapter@1.7.28`を完全固定**。Better Auth管理テーブルと追加フィールドの実スキーマは、その版のスキーマ生成とDrizzleマイグレーションで確認する。Userと共用する`user`を除く認証専用物理テーブルは業務エンティティ数に含めない。

### 1.1 DB制約とサービス層の責務

**DB制約の用語**

| 用語                 | 意味                                                         |
| -------------------- | ------------------------------------------------------------ |
| `PRIMARY KEY`        | 行を一意に識別する主キー                                     |
| `UNIQUE`             | 指定した列の組み合わせの重複を禁止                           |
| `FOREIGN KEY`        | 別のテーブルの行への参照が正しいことを保証                   |
| **複合外部キー**     | 複数の列をまとめて参照し、受信者や書籍の一致などを保証       |
| `CHECK`              | 値・範囲などの条件をDBが検証                                 |
| **部分UNIQUE**       | 特定の条件を満たす行だけに一意性を適用                       |
| `ON DELETE CASCADE`  | 参照先が削除されたとき関連行も削除                           |
| `ON DELETE SET NULL` | 参照先が削除されたとき参照カラムをNULLに変更                 |
| **トランザクション** | 複数処理を全成功または全取消としてまとめる単位               |
| **行ロック**         | 同じ行に対する競合する処理を待たせ、状態の食い違いを防ぐ手段 |

PK・FK・UNIQUE・CHECKはDBで保証する。複数行にまたがる業務条件・操作権限・最新状態の判定はサービス層とトランザクションを組み合わせる。

### 1.2 テーブル定義の記載規則

各テーブルは「役割 → カラム定義 → 制約・インデックス → 削除時の動作 → サービス層の責務 → 実装・検証状況」の順に整理する。カラム定義の共通書式は「物理カラム名｜PostgreSQL型｜NULL｜DEFAULT｜制約・用途」とする。

- DEFAULT欄の「なし」は明示的なSQL DEFAULTがないことを表す。NULL許可列では省略時にNULLとなる。「未確定」はDEFAULTの採否自体が未決定であり、DDL上のNULLやDEFAULTなしとは区別する。アプリ／ORMによる初期値・更新値はDBのDEFAULTと区別する。
- 業務日時は各テーブルで確定した型を使う。Better Auth管理列は生成された物理型を維持し、業務テーブルの型に合わせて無断変更しない。
- PK・UNIQUEに伴う索引と、検索専用の追加索引を区別する。FKだけで参照元の索引が作られるとは扱わない。
- **設計確定／mainのコード・SQLに存在／実DBで検証済み**は別の状態である。未Pushコード、未確認のCI・実DB実行結果は実装完了の根拠にしない。
- 未確定の物理名・既定値・制約を推測で補わない。

---

## 2. データモデル全体像

### 2.1 主要業務エンティティ

KoyoriのDB設計の核心は、**「手紙」「配信履歴」「読書記録」「感想」を別々に管理すること**です。これにより、読書記録を削除しても過去の配信や送信済み感想が消えず、送り主が手紙を削除しても子孫の推薦関係を維持できます。

| 主要なデータ                       | 何を表すか                                 | 消えてはいけない関係                           |
| ---------------------------------- | ------------------------------------------ | ---------------------------------------------- |
| `Letter`                           | 誰がどの本を手紙で推薦したか               | 投稿者が削除しても、世代関係の非公開骨格を保持 |
| `DeliveryBatch` / `ReceivedLetter` | いつ、どの受信組・スロットへ手紙が届いたか | 読書記録を消しても配信履歴は保持               |
| `ReadingRecord`                    | ユーザーが現在その本を読みたい／読了済みか | 同じユーザー・本の現在の記録は最大1件          |
| `Feedback`                         | 読了後に送信した感想                       | 読書記録の削除だけでは感想を削除しない         |

**11種類の主要業務エンティティ**：`User`、`Book`、`Letter`、`DeliveryBatch`、`ReceivedLetter`、`ReadingRecord`、`Feedback`、`Notification`、`ProfileBook`、`Block`、`DailyUsage`。Better Authが必要とする認証用物理テーブルは別扱い。退会再認証の`account_deletion_rate_limits`と書籍GETの`book_api_rate_limits`は、主要11エンティティとは別の**運用・セキュリティ補助表**とする。独立した`Profile`は作らない。

**主要エンティティの役割一覧**

| エンティティ     | 何を保存するか                           | 守ること                                                                                           |
| ---------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `User`           | アカウント・プロフィール・初回利用の進捗 | Better Authの`user`を共用し、`onboarding_status`の3値をサーバー専用で管理。独立`Profile`を作らない |
| `Book`           | Google BooksのVolume IDとの対応          | 同じVolume IDの重複を防ぐ                                                                          |
| `Letter`         | 手紙と親子・世代関係                     | 公開資格、同書籍での重複公開、削除後の骨格保持                                                     |
| `DeliveryBatch`  | 1回の受信組                              | JSTで1日1組                                                                                        |
| `ReceivedLetter` | どの組の何番スロットへ手紙が届いたか     | 同じLetterの再配信禁止、履歴の保持                                                                 |
| `ReadingRecord`  | 現在の読書ステータスと推薦元             | 1ユーザー・1書籍につき1件                                                                          |
| `Feedback`       | 送信済み感想                             | 1読了記録につき1回、削除時の参照解除                                                               |
| `Notification`   | アプリ内の通知                           | 同一イベントの二重通知を禁止                                                                       |
| `ProfileBook`    | 名刺用の選択と並び順                     | 本人の読了済み本から最大10冊                                                                       |
| `Block`          | ユーザー間のブロック                     | 二重・自己ブロックを禁止                                                                           |
| `DailyUsage`     | JST日付ごとの公開通数                    | 公開上限3通を守る                                                                                  |

### 2.2 全体ER図（概念設計）

![全体ER図](../assets/03-01-database-er-diagram.svg)

以下のMermaidは編集可能な概念ER図として維持する。上のSVGは視認性を重視した全体図で、物理制約の正本は本文とする。 ReadingRecordのP06-B追加列 `created_at` は本文と下記Mermaidに反映済み。SVGは追加前の版。

```mermaid
erDiagram
    USER {
        string id PK
        string email UK
        string name
        string image
        string bio
        string onboarding_status
    }
    BOOK {
        uuid id PK
        string google_volume_id UK
        datetime created_at
    }
    LETTER {
        uuid id PK
        string author_user_id FK
        uuid book_id FK
        uuid parent_letter_id FK
        int generation
        string addressee
        text body
        datetime published_at
        datetime deleted_at
        datetime delivery_suspended_at
    }
    DELIVERY_BATCH {
        uuid id PK
        string user_id FK
        datetime started_at
    }
    RECEIVED_LETTER {
        int id PK
        string user_id FK
        uuid letter_id FK
        uuid batch_id FK
        int slot_number
        string status
        string delivery_reason
        datetime delivered_at
    }
    READING_RECORD {
        uuid id PK
        string user_id FK
        uuid book_id FK
        uuid source_letter_id FK
        string status
        datetime created_at
        datetime finished_at
    }
    FEEDBACK {
        uuid id PK
        uuid reading_record_id FK
        uuid source_letter_id FK
        string sender_user_id FK
        string recipient_user_id FK
        text body
        datetime sent_at
        datetime opened_at
    }
    NOTIFICATION {
        uuid id PK
        string recipient_user_id FK
        string actor_user_id FK
        uuid book_id FK
        string type
        string event_key
        datetime read_at
        datetime created_at
    }
    PROFILE_BOOK {
        string user_id PK,FK
        uuid reading_record_id PK,FK
        int position
    }
    BLOCK {
        string blocker_user_id PK,FK
        string blocked_user_id PK,FK
        datetime created_at
    }
    DAILY_USAGE {
        string user_id PK,FK
        date usage_date PK
        int published_count
    }

    USER o|--o{ LETTER : writes
    BOOK ||--o{ LETTER : recommended_in
    LETTER o|--o{ LETTER : parent_of

    USER ||--o{ DELIVERY_BATCH : starts
    DELIVERY_BATCH ||--|{ RECEIVED_LETTER : contains
    USER ||--o{ RECEIVED_LETTER : receives
    LETTER ||--o{ RECEIVED_LETTER : delivered_as

    USER ||--o{ READING_RECORD : owns
    BOOK ||--o{ READING_RECORD : recorded_in
    LETTER o|--o{ READING_RECORD : recommends
    RECEIVED_LETTER o|--o| READING_RECORD : source_delivery

    USER ||--o{ FEEDBACK : sends
    USER ||--o{ FEEDBACK : receives
    READING_RECORD o|--o| FEEDBACK : originated_from
    LETTER ||--o{ FEEDBACK : related_to

    USER ||--o{ NOTIFICATION : receives
    USER o|--o{ NOTIFICATION : acts_in
    BOOK ||--o{ NOTIFICATION : about

    USER ||--o{ PROFILE_BOOK : chooses
    READING_RECORD ||--o| PROFILE_BOOK : showcased_as

    USER ||--o{ BLOCK : blocker
    USER ||--o{ BLOCK : blocked
    USER ||--o{ DAILY_USAGE : uses
```

**ER図の読み方・留意点**

- `o|` は0または1、`||` は1、`o{` は0件以上、`|{` は1件以上を表す。DeliveryBatchとReceivedLetterの1件以上は初回配信成功時だけ受信組を作成するサービス上の不変条件であり、FK単独が子行の存在を保証するものではない。
- 全体ER図は概念図で、複合PK・FKは構成列の一部を表示する。User→ReceivedLetter、User→ProfileBookの線は論理上の所有関係を示し、追加の単列FKを確定する意味ではない。物理FKの参照先は第4〜10章と第2.4節を正本とする。
- `LETTER.author_user_id` は削除済みの公開手紙でNULLになり得る。
- `READING_RECORD.source_letter_id`は自由登録・「見送る」の任意読了登録による新規記録ではNULL。既存`want_to_read`を任意読了登録で`finished`へ更新する場合は既存値を維持する。
- `READING_RECORD`は推薦元付きの場合、本人の`RECEIVED_LETTER`を`(user_id, source_letter_id)`で参照する。自由登録など推薦元NULLの場合は0件。配信履歴側からも現存する対応読書記録は0〜1件（同一書籍・本人の一意性と複合FKに基づく）。配信履歴を参照する追加ID列は設けない。
- `FEEDBACK`は送信済みの感想のみを表し、`status`は設けない。`FEEDBACK.reading_record_id` と `NOTIFICATION.actor_user_id` は削除・退会後にNULLになり得る。
- `NOTIFICATION.created_at`は通知作成日時で、`read_at`とは別。通知の発生元が退会した場合は`actor_user_id`だけNULL化する。
- `PROFILE_BOOK` の参照先はユーザー本人の読了記録でなければならない（外部キーだけでは読了ステータスを保証できない）。
- 本図は**`DeliveryBatch`を含む11種類の主要業務エンティティ**を表す。`User`はBetter Auth標準`user`と共通の実テーブルであり、独立`Profile`は設けない。`bio`は追加フィールドとする。`session`・`account`・`verification`等の認証用テーブル、退会再認証用の`account_deletion_rate_limits`と書籍GET用の`book_api_rate_limits`はこの11種類に含めない。補助表は`user_id`でUserを参照し、退会時にCASCADE削除する。
- `DAILY_USAGE.received_count`・`already_read_refund_count`等の**旧日次受信カウンターは採用しない**。受信組の日次1組制限は`DeliveryBatch.started_at`から算出したJST日付の式UNIQUEインデックスで保証する。`DailyUsage`は日次の手紙公開3通制限の管理を維持する。
- 図中のカラムは関係を説明する**抜粋**であり、全カラム定義ではない。ただし`Letter`の10カラム、`DeliveryBatch`の3カラム、`ReceivedLetter`の8カラムは確定範囲を列挙した。図上の`int slot_number`は実際には`SMALLINT`型を使う。

### 2.3 主要制約の一覧

| 対象                                     | 制約・方式                                                                                                                                                                           | 保証すること                                                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `User`                                   | `onboarding_status TEXT NOT NULL DEFAULT 'step1'`、`CHECK (onboarding_status IN ('step1', 'step2', 'completed'))`                                                                    | 初回案内の未完了／完了をユーザー単位で一意に保持。追加列とCHECKはmainの生成SQLで確認済み。実DB・認可は別途検証 |
| `Book`                                   | `PRIMARY KEY (id)`、`UNIQUE (google_volume_id)`、空白のみ禁止                                                                                                                        | Google Volume IDとKoyori内部IDの対応を一意に管理                                                               |
| `ReadingRecord`                          | `UNIQUE (user_id, book_id)`                                                                                                                                                          | 現在の読書記録はユーザー・書籍ごとに最大1件                                                                    |
| `ReadingRecord`                          | `(source_letter_id, book_id)` → `Letter(id, book_id)`、`(user_id, source_letter_id)` → `ReceivedLetter(user_id, letter_id)`（複合FK）                                                | 推薦元の手紙と書籍の一致、推薦元の手紙が本人に配信された事実を保証。`source_letter_id`がNULLなら適用しない     |
| `ReadingRecord`                          | `UNIQUE (user_id, id)`、`UNIQUE (id, source_letter_id)`                                                                                                                              | `ProfileBook`と`Feedback`からの複合FKの参照先キー                                                              |
| `Letter`                                 | `UNIQUE (author_user_id, book_id) WHERE deleted_at IS NULL`（部分ユニークインデックス）                                                                                              | 未削除の**公開済み手紙**について、同一ユーザー・同一書籍の重複を防止。未公開の入力はDBに置かない               |
| `Letter`                                 | `UNIQUE (id, book_id)`、`(parent_letter_id, book_id)` → `Letter(id, book_id)`（自己参照複合FK）、世代・状態CHECK                                                                     | 同一書籍の親子、親の削除後も世代骨格を維持。親の世代＋1はサービスで検証                                        |
| `Letter`                                 | `book_id NOT NULL` → `Book.id`（FK、物理削除を制限）                                                                                                                                 | 削除済みの公開手紙も書籍との対応関係を維持                                                                     |
| `DeliveryBatch`                          | `PRIMARY KEY (id)`、`user_id`と`started_at`のJST日付による式UNIQUEインデックス                                                                                                       | JSTで1ユーザー1日最大1受信組をDBで保証                                                                         |
| `DeliveryBatch`                          | `UNIQUE (id, user_id)`                                                                                                                                                               | 受信者一致を保証する複合FKの参照先キー                                                                         |
| `ReceivedLetter`                         | `UNIQUE (user_id, letter_id)`                                                                                                                                                        | 同じユーザーへの同じ手紙の再配信を禁止                                                                         |
| `ReceivedLetter`                         | `(batch_id, user_id)` → `DeliveryBatch(id, user_id)`（複合FK）                                                                                                                       | 受信組の所有者と配信履歴の受信者の一致を保証                                                                   |
| `ReceivedLetter`                         | `UNIQUE (batch_id, slot_number) WHERE delivery_reason = 'initial'`（部分UNIQUEインデックス）                                                                                         | 同じ受信組・スロットの初回配信の重複を禁止                                                                     |
| `ReceivedLetter`                         | `CHECK`で`slot_number`1〜3、`status`4値、`delivery_reason`3値のみ許可                                                                                                                | 不正な値の登録を防止                                                                                           |
| `Feedback`                               | `UNIQUE (reading_record_id)`（読書記録削除後はNULL可）                                                                                                                               | 同一の現存読書記録につき送信済み感想は最大1件。未送信下書きはDBに作らない                                      |
| `Feedback`                               | `(reading_record_id, source_letter_id)` → `ReadingRecord(id, source_letter_id)`、`ON DELETE SET NULL (reading_record_id)`                                                            | 読書記録と感想の推薦手紙が同一であることを保証し、読書記録削除時は推薦手紙IDを残して感想を保持                 |
| `Feedback`                               | `sender_user_id`と`recipient_user_id`はUser FK・`ON DELETE CASCADE`・`NOT NULL`。`source_letter_id`はLetter FK・`NOT NULL`                                                           | どちらのユーザーが退会しても感想を削除。推薦元IDは読書記録削除後も維持                                         |
| `Notification`                           | `UNIQUE (recipient_user_id, event_key)`、typeの3値CHECK、受信者CASCADE・発生元SET NULL・Book RESTRICT、`(recipient_user_id, created_at DESC)`の複合インデックス                      | 通知の重複・不正タイプを防ぎ、退会時の履歴・検索性能を適切に管理                                               |
| `ProfileBook`                            | `PRIMARY KEY (user_id, reading_record_id)`、`UNIQUE (user_id, position)`、`CHECK (position BETWEEN 1 AND 10)`、`(user_id, reading_record_id)` → `ReadingRecord(user_id, id)` CASCADE | 最大10冊、本人の読書記録、重複禁止・位置範囲。読了と欠番管理はサービスで保証                                   |
| `Block`                                  | `(blocker_user_id, blocked_user_id)`複合PK、`CHECK (blocker_user_id <> blocked_user_id)`、両User FKで退会時CASCADE                                                                   | ブロックの重複・自己ブロックを防ぎ、退会時に不要な関係を削除                                                   |
| `DailyUsage`                             | `PRIMARY KEY (user_id, usage_date)`、`CHECK (published_count BETWEEN 0 AND 3)`。旧・受信日次カウンターは使用しない                                                                   | JST日付の公開数3通上限。受信組の開始上限は`DeliveryBatch`で別に保証する                                        |
| `account_deletion_rate_limits`（補助表） | `user_id` PK/FK CASCADE、`attempt_count` CHECK 1〜5                                                                                                                                  | 本人の再認証試行枠。300秒固定窓はサービスとTxで制御                                                            |
| `book_api_rate_limits`（補助表）         | `user_id` PK/FK CASCADE                                                                                                                                                              | 書籍検索・詳細GETとP06-Aの一括登録で共用する本人枠。60秒固定窓をDBで原子的に更新（第4.4節）                    |

### 2.4 複合FKの参照関係（横断確認）

| 参照元の列                                       | 参照先の一意キー                       | 保証すること                   | 削除動作                                                       |
| ------------------------------------------------ | -------------------------------------- | ------------------------------ | -------------------------------------------------------------- |
| Letter `(parent_letter_id, book_id)`             | Letter `(id, book_id)`                 | 同じ本の親子                   | 物理削除しない。連鎖削除しない                                 |
| ReceivedLetter `(batch_id, user_id)`             | DeliveryBatch `(id, user_id)`          | 受信組と受信者の一致           | 退会時に本人履歴・組を削除。物理FKの指定は第10.3節で検証・決定 |
| ReadingRecord `(source_letter_id, book_id)`      | Letter `(id, book_id)`                 | 推薦元と書籍の一致             | Letterの骨格を保持                                             |
| ReadingRecord `(user_id, source_letter_id)`      | ReceivedLetter `(user_id, letter_id)`  | 本人に配信された手紙であること | 通常の配信履歴は保持。退会時は本人記録と履歴を削除。第10.3節   |
| Feedback `(reading_record_id, source_letter_id)` | ReadingRecord `(id, source_letter_id)` | 感想と推薦元の一致             | `ON DELETE SET NULL (reading_record_id)`                       |
| ProfileBook `(user_id, reading_record_id)`       | ReadingRecord `(user_id, id)`          | 名刺と読書記録の所有者一致     | `ON DELETE CASCADE`                                            |

すべての参照先に必要なUNIQUEキーの設計が存在する。NULL許可列を含む推薦元・親・感想の参照はMATCH SIMPLEを前提とし、対象の列がNULLの場合の挙動を検証する。推薦元の必須複合FK2本は[Issue #21](https://github.com/konyee11/koyori/issues/21)で追加・検証する。

---

## 3. 認証・ユーザー管理

![認証・ユーザー管理ER図](../assets/03-02-auth-er-diagram.svg)

### 3.1 User（`user`）

**役割**：認証基盤のユーザーとKoyoriの業務上の本人を同一の行で管理する。

**物理カラム（mainの生成スキーマ・SQLと照合済み）**

| カラム              | PostgreSQL型                | NULL | DEFAULT | 制約・用途                   |
| ------------------- | --------------------------- | ---- | ------- | ---------------------------- |
| `id`                | text                        | 不可 | なし    | PK。Better AuthのユーザーID  |
| `name`              | text                        | 不可 | なし    | 表示ユーザー名               |
| `email`             | text                        | 不可 | なし    | UNIQUE。認証用メールアドレス |
| `email_verified`    | boolean                     | 不可 | false   | メール認証状態               |
| `image`             | text                        | 可   | なし    | プロフィール画像の配信URL    |
| `created_at`        | timestamp without time zone | 不可 | now()   | 作成日時                     |
| `updated_at`        | timestamp without time zone | 不可 | now()   | 更新日時。ORMの更新処理あり  |
| `bio`               | text                        | 可   | なし    | 自己紹介。長さCHECK          |
| `onboarding_status` | text                        | 不可 | 'step1' | 初回利用進捗。3値CHECK       |

**制約・インデックス**：PK、email UNIQUE、`user_bio_length_check`、`user_onboarding_status_check`。追加の検索専用索引は現行定義にない。退会時の削除・関連行の扱いは第10章を参照。

- **採用**：Better Authの標準`user`テーブルをKoyoriのUserとして使用し、独立`Profile`は作らない。主要業務エンティティは11種類。
- **標準項目**：`id`（PK）、`name`（表示ユーザー名）、`email`（UNIQUE）、`emailVerified`、`image`（プロフィール画像URL）、`createdAt`、`updatedAt`。パスワードハッシュは`account`側で管理する。
- **独自拡張・2026-11-21自己紹介制約確定**：`bio`（自己紹介）をBetter Authの`additionalFields`で`user`に追加する。**任意入力・最大200文字（PostgreSQLの`char_length`に対応するUnicodeコードポイント）・改行可・プレーンテキスト**。値がある場合はサーバーで200文字以下を検証する。**未入力（空文字・空白のみ）はサーバーで`NULL`に正規化**する。物理的には`bio`列をNULL許可・既定値NULLとし、DB側でも`CHECK (bio IS NULL OR (char_length(bio) BETWEEN 1 AND 200))`相当の制約を設け、UI・Zodと一致させる。空白のみの判定はアプリの入力正規化で保証し、DBの長さCHECKだけで空白判定まで保証したとは扱わない。物理列`bio`はNULL許可・明示DEFAULTなしで生成済み。空欄の正規化とプロフィール更新時の検証は別途実装・検証する。新しいプロフィール専用テーブルは設けない。
- **オンボーディング進捗**：同じ`user`テーブルに`onboarding_status`を追加する。アプリ側のフィールド名は`onboardingStatus`。許可値は`step1`・`step2`・`completed`、`NOT NULL DEFAULT 'step1'`、DBの`CHECK`制約で3値だけを許す。mainの`additionalFields.onboardingStatus`は`fieldName: "onboarding_status"`と`input: false`を指定し、物理列・CHECKも生成済み。通常のユーザープロフィール更新から進捗を書き換えさせない。
- **プロフィール更新APIとの対応**：`POST /api/profile`へ必須の文字列フォームフィールド`name`・`bio`と、選択時のみ任意のファイル`avatar`を送信する。`bio`は空文字を許可しDBでは`NULL`へ正規化する。画像未送信時の`user.image`は維持する。`name`・`bio`・画像送信時の`image`は既存の`user`行を更新する。**レスポンス仕様**：DBコミット後の`user.name`・`user.bio`・`user.image`を、それぞれ`name`・`bio`・`imageUrl`としてHTTP 200の成功レスポンスに返す。未設定値は`null`を使う。DBコミット後の旧R2画像削除・CDNパージ失敗はDB更新の成功結果を取り消さず、別途運用対象とする。**4xx／5xx時の`error.code`・`message`・任意`fieldErrors`はHTTPレスポンス専用情報であり、Userの属性や履歴としてDBに永続化しない**。リクエスト・レスポンス確定による**テーブル・カラム追加は不要**。
- **ProfileBook**：心に残った本は引き続き`ProfileBook`テーブルに置き、Userへの集約によって既存の複合外部キー設計は変更しない。
- **画像**：Cloudflare R2の**公開画像専用バケット**から配信するプロフィール画像URLを`user.image`へ保存する（2026-11-21確定：本番は**Cloudflareカスタムドメインを使った独自画像サブドメイン経由の直接配信**。開発の`r2.dev`は本番に流用しない）。受付静止JPEG／PNG／WebP・元画像最大2 MiB、R2上には**単一フレームの静止WebP**へ再エンコード済み・幅／高さ各512px以下のオブジェクトを置く（アニメーションWebP・APNGは入力拒否、2026-11-25改訂）。**画像変換はNext.jsサーバー側の`sharp`で行い、WebP出力は`quality: 80`・`effort: 4`に確定（2026-11-21）**。R2へは向き補正・縦横比維持・各辺512px以下・不要メタデータ除去済みの単一フレーム静止WebPを置き、DBへは画像バイナリを保存せず配信URLのみ保持する。今回の変換ライブラリと品質設定による追加カラム・テーブルは不要。ドメイン切替時はDBに保持したURLの移行・旧ドメインの維持期間を設計する。R2のオブジェクト削除後もCDNキャッシュが残る可能性があるため、**CDNは1時間・ブラウザは5分のキャッシュ期間**とし、画像の新規差し替えは新しいオブジェクトキー／配信URLを発行する。DB更新後または退会時の不要画像について**R2削除に成功した後、旧画像の対象URLのみをCloudflareからパージ**する。失敗時は記録して手動再実行できるようにする（追加のDBテーブル・ジョブ基盤なし）。削除対象URLをDBから失った後でも安全に再特定できる手順は運用設計で明確にする。ブラウザのローカルキャッシュはパージ対象ではない。R2オブジェクト管理・退会時の物理削除の詳細は別途設計する。
  設計判断：[006_プロフィール情報の管理方式](../adr/0006-profile-data.md)。

**実装・検証状況（2026-11-24）**：`src/db/auth-schema.ts`、`src/lib/auth.ts`、`drizzle/0001_blue_skrulls.sql`で物理定義・追加フィールド設定を確認済み。bioもonboardingStatusもBetter Authの汎用入力からは更新させない設定（`input: false`）。専用処理の認可・空白正規化・退会連鎖削除・実DB適用は個別のテスト証跡で確認する。

### 3.2 Better Auth管理テーブル・認証レート制限

- **保存先確定**：Better Auth 1.7.28の`rateLimit.storage = "database"`を利用し、既存のNeon PostgreSQLに認証用のリクエスト回数を保存する。別Redis等は導入しない。
- **物理テーブル**：固定版の生成スキーマとSQLを正本とする。mainには次の4つがUserに加えて存在する。

| 物理名         | 役割                         | 主な制約・索引／削除動作                                                 |
| -------------- | ---------------------------- | ------------------------------------------------------------------------ |
| `session`      | ログインセッション           | id PK、token UNIQUE、user_id FK CASCADE・索引                            |
| `account`      | 認証情報・パスワードハッシュ | id PK、user_id FK CASCADE・索引                                          |
| `verification` | 検証用トークン等             | id PK、identifier索引。User FKなし。退会時は本人に対応するものを明示清掃 |
| `rate_limit`   | 認証要求の試行回数           | id PK、key UNIQUE。User FKなし                                           |

**rate_limitの物理カラム**

| カラム         | PostgreSQL型 | NULL | DEFAULT | 制約・用途                       |
| -------------- | ------------ | ---- | ------- | -------------------------------- |
| `id`           | text         | 不可 | なし    | PK                               |
| `key`          | text         | 不可 | なし    | UNIQUE。認証基盤の制限キー       |
| `count`        | integer      | 不可 | なし    | リクエスト回数                   |
| `last_request` | bigint       | 不可 | なし    | 最終要求時刻を表す認証基盤管理値 |

User・session・account・verification・rate_limitの完全な物理定義は`src/db/auth-schema.ts`と`drizzle/0001_blue_skrulls.sql`を参照。認証基盤管理列の手動再定義は行わない。

- **エンティティ数**：認証の内部テーブルであり、既存11種類のKoyori業務エンティティ数には加算しない。
- **生成と適用**：Better Authの固定版と互換性のあるスキーマ生成CLIを利用し、Drizzle KitでSQLマイグレーションを作成・レビューし、ローカル／テスト／Neonの適切なDBに適用する。既存業務テーブルのカラム・制約は変更しない。mainには生成スキーマとSQL、およびdatabase storageと個別制限の設定が存在する。
- **検証**：同一IPによる連続認証要求の制限、複数実行インスタンス間でのカウンター共有、同時リクエストによる上限超過、IP偽装対策、DB接続失敗、記録の保持・削除方法を確認する。
- **確定値**：共通60秒100回、ログイン60秒5回、登録60秒3回、認証メール手動再送・再設定申請は各300秒3回、再設定確定60秒5回。IP取得経路・複数インスタンスの実動作は実環境で検証する。Better Authによる標準認証経路以外の業務APIレート制限は別途設計する。

### 3.3 オンボーディング進捗

**保存先**：Better Authの標準`user`テーブル。専用オンボーディングテーブルは作らず、業務エンティティ11種類を維持する。標準のメール認証状態`emailVerified`と、アプリ固有の初回利用進捗は別概念として管理する。

| 項目       | 仕様                                         |
| ---------- | -------------------------------------------- |
| 追加列     | `onboarding_status`                          |
| 論理名     | `onboardingStatus`                           |
| データ型   | `TEXT`                                       |
| NULL       | 不可                                         |
| デフォルト | `step1`                                      |
| 許可値     | `step1`, `step2`, `completed`（DB CHECK）    |
| 更新       | サーバー側のオンボーディング専用処理からのみ |

**遷移**：`step1 → step2`（STEP 1一括登録成功）、`step1 → completed`（STEP 1スキップ）、`step2 → completed`（STEP 2保存成功・スキップ）のみを通常操作として許可する。`completed`からの逆戻りは設けない。

- STEP 1で確定した読了本の一括登録は**全件成功／全件失敗**とし、`onboarding_status = 'step2'`への更新も同一DBトランザクションで整合させる。既存の`ReadingRecord (user_id, book_id)` UNIQUEで競合重複を拒否する。1冊でも保存できなければ全件をロールバックし進捗は`step1`に留める。SQL手順と通信結果不明時の状態照会は第4.3節・書籍API設計第9.6節に従う。
- STEP 2の`ProfileBook`作成・並び順設定と`onboarding_status = 'completed'`への更新は同一DBトランザクションで扱う。本人の`finished`記録・重複・最大10冊・`position`の妥当性を検証する。
- STEP 1／2のスキップでは読書記録・名刺を作らず、現在の状態を検証して進捗のみを更新する。
- 複数タブ・再送・通信断を考慮し、対象のUser行のロックと状態の条件付き更新を組み合わせ、旧状態からの不正遷移を拒否する。具体的なSQL・Better Auth連携は実DBテストで検証する。
- 進捗は**書籍数から推測しない**。0冊のまま意図的にスキップして`completed`になる場合がある。

関連API：[02_認証・オンボーディング](api/02-authentication-onboarding.md)。

---

## 4. 書籍・読書記録

![書籍・読書記録ER図](../assets/03-03-book-reading-record-er-diagram.svg)

> 図03-03はP06-BのReadingRecord.created_at追加前の版。最新版は本章のカラム定義と全体Mermaid ER図を参照する。Figma原本・SVGの改訂は別途行う。

### 4.1 Book（`books`）

Google Books API v1を**書籍検索・書誌表示の単独取得元として正式採用**する。要件定義のBR-17（Google Volume IDを同一書籍判定に使用）は維持する。NDL・有料書誌APIのMVP併用は行わない。

| カラム             | PostgreSQL型 | NULL | DEFAULT           | 制約・用途                                         |
| ------------------ | ------------ | ---- | ----------------- | -------------------------------------------------- |
| `id`               | uuid         | 不可 | gen_random_uuid() | PK。Koyori内部書籍ID                               |
| `google_volume_id` | text         | 不可 | なし              | UNIQUE、空文字・空白のみ禁止。大文字・小文字を保持 |
| `created_at`       | timestamptz  | 不可 | now()             | Book作成日時                                       |

**制約・インデックス**：PK、`books_google_volume_id_unique`、`books_google_volume_id_not_blank`（`google_volume_id ~ '[^[:space:]]'`）。追加の検索専用索引は現行定義にない。

- 書誌情報（タイトル、著者、出版社、刊行日、ISBN、あらすじ、表紙URL）はBookへ恒久保存しない。表示時にBook ServiceがGoogle Books APIから取得する。
- `updated_at`を設けない（識別子の変更を通常運用では行わない）。
- `Letter.book_id`・`ReadingRecord.book_id`・`Notification.book_id`はBookの内部UUIDを参照する。参照中のBookの物理削除を防ぐ。
- 検索に`volumes.list`、ユーザーが選択したVolume IDの検証・詳細取得に`volumes.get`を使う。クライアントから送られた書誌データや書籍IDを無検証でDBへ保存しない。
- 同一Volume IDの競合登録はDBのUNIQUEと`INSERT ... ON CONFLICT`などで一元化する。Book取得・作成とReadingRecord登録の整合性を保つ。
- **利用条件の留保**：Google APIs規約の保存・キャッシュ制限を遵守。特にVolume ID単体の恒久保存の許諾範囲は公開前に確認する。制約を無視して本文・あらすじ・書影などを恒久保存しない。

**UX・取得性能の方針（基本設計にも反映）**

- **外部書籍検索（オンボーディングSTEP 1・通常の`/books/search`）は検索ボタン／Enterによる明示検索・初回最大10件・「もっと見る」による最大10件ずつの追加取得に統一**した。古い検索レスポンスは破棄し、検索のたびに全画面をブロックしない。約400msのデバウンス・初回20件は旧検討値で、外部書籍検索には採用しない。登録済み書籍の即時絞り込みは別の操作として維持する。
- P06-Bでは読書リストを1ページ最大12冊で取得し、書誌APIへの同時問い合わせは最大4件とする。DBのページ取得と書誌取得を分離し、ページ有無を判定するための13件目には書誌APIを呼ばない。
- 同一処理中の同一Volume ID取得をまとめる。キャッシュはGoogleレスポンスヘッダーと利用条件が認める範囲に限り、許可されない場合は保存しない。
- Google APIのタイムアウト・429・一時障害は書誌情報のエラーとして扱い、Book・ReadingRecord・Letterの業務データは維持する。回数を限定した再試行と個別の再取得UIを用意する。
- 手紙受信とGoogle Books取得を分離。**開封前に書誌情報・本文を受取人へ返さない**という要件を守り、開封後は書誌情報の読み込みが本文表示を妨げないようにする。
- 検索時や一覧時の書誌情報の扱いは一時データであり、DBのBookに追加の書誌フィールドを設けるものではない。

**主要テスト**：同一Volume IDの同時登録、空のVolume ID拒否、存在しないVolume ID、Googleのタイムアウト・429、ページネーション、古い検索結果の上書き防止、手紙の開封前情報漏洩、書誌障害時の読書記録・世代関係維持。

> 外部書籍検索の「検索ボタン／Enterによる明示実行・10件ずつの追加取得」は2026-11-21に両画面へ正式適用済み。書誌データの同時取得上限などの性能パラメータは未確定。

**実装・検証状況（2026-11-24）**：mainの`src/db/schema.ts`、`drizzle/0000_groovy_starhawk.sql`に上記の3列と制約が存在し、`src/db/schema.test.ts`に制約定義の単体テストがある。テストコードの存在は実行成功や実DB制約の検証済みを意味しない。Book取得・作成と読書記録の一括登録は後続工程。

設計判断：[004_書誌情報の管理方式](../adr/0004-book-metadata.md)。

### 4.2 ReadingRecord（`reading_records`）

**役割**：ユーザーが現在管理している書籍を、ユーザー・書籍ごとに最大1件保持する。読書記録は推薦の手紙とは独立して存在し、手紙の親子関係を示す`parent_letter_id`は設けない。

| カラム             | PostgreSQL型  | NULL   | DEFAULT             | 制約・用途                                                                                                  |
| ------------------ | ------------- | ------ | ------------------- | ----------------------------------------------------------------------------------------------------------- |
| `id`               | `uuid`        | 不可   | `gen_random_uuid()` | PRIMARY KEY                                                                                                 |
| `user_id`          | `text`        | 不可   | なし                | `User.id`へのFK。読書記録の所有者                                                                           |
| `book_id`          | `uuid`        | 不可   | なし                | `Book.id`へのFK                                                                                             |
| `source_letter_id` | `uuid`        | **可** | NULL（省略可）      | `Letter.id`。自由登録・読書記録なしの任意読了登録ではNULL。既存`want_to_read`の任意読了登録では元の値を維持 |
| `status`           | `text`        | 不可   | なし                | `want_to_read` / `finished` の2値のみ                                                                       |
| `created_at`       | `timestamptz` | 不可   | `now()`             | Koyoriで読書記録を新規登録した日時。状態変更時は維持する（P06-B追加）                                       |
| `finished_at`      | `timestamptz` | **可** | なし                | **Koyori上で「読み終わった」と登録・変更した日時**。実際に読み終えた過去の日付を表すものではない            |

**確定した制約・挙動**

1. `UNIQUE (user_id, book_id)`：同じユーザー・同じGoogle Volume IDの書籍の読書記録は最大1件。削除後の再登録では新しいIDとなる。
2. `CHECK (status IN ('want_to_read', 'finished'))`、および`CHECK ((status = 'want_to_read' AND finished_at IS NULL) OR (status = 'finished' AND finished_at IS NOT NULL))`：状態と読了登録日時を整合させる。
3. `FOREIGN KEY (source_letter_id, book_id) REFERENCES letters (id, book_id)`：推薦元手紙が当該書籍の手紙であることを保証する。参照先`Letter`には既存の`UNIQUE (id, book_id)`を使用する。
4. `FOREIGN KEY (user_id, source_letter_id) REFERENCES received_letters (user_id, letter_id)`：そのユーザー本人に配信された手紙だけを推薦元にできる。参照先`ReceivedLetter`には既存の`UNIQUE (user_id, letter_id)`を使用する。実際に「読んでみる」を選択したことはサービス層で検証する。
5. 上記の複合FKは既定の`MATCH SIMPLE`を使用するため、`source_letter_id IS NULL`の自由登録・既読登録は許可される。
6. `UNIQUE (user_id, id)`：`ProfileBook(user_id, reading_record_id)`の参照先キー（前から確定）。`UNIQUE (id, source_letter_id)`：後述の`Feedback`複合FKの参照先キー（今回確定）。主キー`id`だけでは複合FKを作れないため、別のUNIQUEが必要。
7. `finished_at`は`want_to_read → finished`への状態遷移時、直接読了登録時にサーバーで設定。読みたい状態への登録ではNULL。送信通知・世代計算には現在の状態と推薦元の参照を使用する。
8. **2026-11-25更新（BR-46）**：「見送る」の任意読了登録ONで既存`want_to_read`を`finished`へ更新する場合、`source_letter_id`を保持して`finished_at`を設定する。OFFは記録変更なし。新規通知なし。選択状態と必要な更新は1トランザクションで確定する。
9. **P06-B（2026-12-24確定）**：新規登録時に `created_at` をDBの既定値で設定し、読了等の状態変更では維持する。削除後の再登録は新規記録として設定する。

**並び順・移行（P06-B）**：本人・状態・推薦元条件で絞り、`want_to_read`は`created_at DESC, id DESC`、`finished`は`finished_at DESC, id DESC`。OFFSETとLIMIT 13で最大12件表示・次ページの有無を判定する。新規マイグレーションで一時的にNULL可の列を追加し、既存の読了記録は`finished_at`、既存の読みたい記録は移行実行時のDB時刻で補完した後、`DEFAULT now()`と`NOT NULL`を設定する。補完は元の登録日時の復元ではない。旧アプリのINSERTとも互換性を維持する。実DBで既存行・制約・状態変更時の保持・新規INSERT・順序を検証し、Preview・Productionは運用手順に従う。[ADR-025](../adr/0025-library-reading-records.md)参照。

**削除時の動作**：ADR-015の本人User先行ロックと対象ReadingRecord再検証のもとで読書記録を削除でき、`ProfileBook`の該当登録はCASCADEで消去する。一方、`Feedback`は維持し、第7.1節の列限定`SET NULL`で読書記録への参照だけ解除する。配信履歴・送信済み通知・既存の推薦手紙の世代関係は維持する。

**インデックス**：PKと3つのUNIQUEに伴う索引を使用する。その他の検索専用索引は具体的なSQL・性能検証に基づき判断する。

**実装・検証状況（2026-11-28確認）**：ReadingRecordの6列・3 UNIQUE・状態／日時CHECK・User／Book FKは[PR #22](https://github.com/konyee11/koyori/pull/22)でmainに反映済み。Issue #16の実DB結合テストは7件成功の記録がある。推薦元の必須複合FK2本は[Issue #21](https://github.com/konyee11/koyori/issues/21)で追加・検証する。退会時の本人記録削除・参照中Bookの物理削除防止は第10章および第4.1節の方針を維持する。

関連Issue：[ReadingRecord基盤 #16](https://github.com/konyee11/koyori/issues/16)。Letter・ReceivedLetterへの必須複合FKは参照先実装時に追加し、追加・実DB検証前は推薦元に非NULLを書き込む業務処理を実装・公開しない。

書籍詳細の推薦元・送信済み感想は現在の本人ReadingRecordを起点とする。削除後の再登録で旧記録に紐づく情報を移さない。同一Bookの未削除推薦と受信感想は記録IDから独立した条件を使う（[分冊03第9.2節](api/03-books-reading-records.md#92-読書リスト書籍詳細)）。届いた推薦の順序には既存の `ReceivedLetter.delivered_at DESC, id DESC` を使い、既存の本人・推薦元の複合FKで対応を保証する。

### 4.3 読了本の一括登録

1. 通常の`/books/search`とSTEP 1の共通処理で、本人状態と今回の登録対象の既登録を事前確認する。`verifyBooksForRegistration`で1〜10冊の全枠を予約する。署名付き検証トークンまたは必要時のGoogle Books再検証を業務Txの外で完了する（[書籍API設計](api/03-books-reading-records.md)第9.6・10.8節）。
2. `registerBooksAsFinished`は業務Txで本人User行を先に`FOR UPDATE`で取得し、現在の進捗を再確認する。`registerBooksAsFinishedInTransaction`は同じTxで今回の登録対象Volume IDに対応する本人の既登録を再確認し、`want_to_read`または`finished`が1件でもあれば全件拒否する。対象外の書籍は判定に含めない。
3. Volume IDを昇順に並べてBookを一括INSERTする。Bookの`google_volume_id`の競合にのみ`ON CONFLICT DO NOTHING`を使用し、既存分と並行挿入分を含む全Book IDを別SQLで取得する。Bookは既存の3列を使う。
4. ReadingRecordを`status = 'finished'`、`source_letter_id = NULL`、DB時刻の`finished_at`で一括INSERTし、`RETURNING`で登録結果を取得する。ReadingRecordの`(user_id, book_id)`競合を無視せず、途中失敗とともに全件をロールバックする。
5. STEP 1は同一Txで`onboarding_status = 'step2'`を確定する。通常登録は`completed`を確認し、進捗を変更しない。成功DTOはコミット確認後に返す。競合や通信結果不明時は、対象Volume IDの既存詳細GET（`GET /api/books/volumes/[volumeId]`）で本人の登録状態を再照会する。STEP 1は進捗も別途確認する。

### 4.4 書籍APIの本人単位レート制限補助表

P05で検索・詳細GETが共有する`book_api_rate_limits`を導入した。P06-Aでは同じ本人User IDの1行を一括登録にも共用する。P06-Bでは本棚・本人読書記録詳細の書誌取得にも共用する。利用枠の表・制約の追加マイグレーションは不要。HTTP・Action契約は[書籍API設計](api/03-books-reading-records.md)第9.6・10.4・10.7節を参照する。

| カラム              | 型            | NULL | 制約・用途                                   |
| ------------------- | ------------- | ---- | -------------------------------------------- |
| `user_id`           | `text`        | 不可 | PK。共有`user.id`へのFK、`ON DELETE CASCADE` |
| `window_started_at` | `timestamptz` | 不可 | 現在の固定窓の開始時刻                       |
| `request_count`     | `integer`     | 不可 | 現在の固定窓で予約済みの枠数。1〜30          |

- `reserveBookApiQuota`はGETの1枠、登録冊数分、または本棚・本人読書記録詳細で取得対象となる書誌件数分を、独立した短いTxで原子的に予約する。初回行・競合の同期点は`user_id`の一意性。カウンター行のロック取得後にDB時刻を一度評価し、同じ値で窓の期限と次の開始時刻を判定する。
- 初回または60秒以上経過した窓は要求枠数で開始する。有効な窓は予約済み枠と要求枠の合計が30以下の場合だけ加算する。拒否では加算・部分予約・窓延長を行わない。予約を確認できなければ内部エラーとし、外部通信や登録を行わない。
- 予約は外部通信および登録の業務Txに先行してコミットする。署名検証で外部通信を省いた書籍も予約数に含め、後続が失敗しても枠を返却しない。
- P05のGET側の検証記録は[Issue #59](https://github.com/konyee11/koyori/issues/59)を参照する。P06-AではGETと複数枠登録の混在・競合、残枠不足、ロック待機中の窓切り替え、本人分離・退会CASCADEを実PostgreSQLで検証する。

---

## 5. 推薦手紙・世代継承

![推薦手紙・世代継承ER図](../assets/03-04-letter-generation-er-diagram.svg)

### 5.1 Letter（`letters`）

**役割**：公開された推薦の手紙を保存し、削除後も推薦の親子関係を維持する。サーバー側下書きは作らず、公開時にINSERTする。`status`・`created_at`・`updated_at`はMVPで設けない。削除前は公開済み、削除後は世代継承用の骨格である。

| カラム                  | PostgreSQL型  | NULL   | DEFAULT             | 制約・用途                                               |
| ----------------------- | ------------- | ------ | ------------------- | -------------------------------------------------------- |
| `id`                    | `uuid`        | 不可   | `gen_random_uuid()` | PRIMARY KEY。外部から参照される手紙ID                    |
| `author_user_id`        | `text`        | **可** | なし                | `user.id`へのFK。公開中は必須、削除・退会時はNULL        |
| `book_id`               | `uuid`        | 不可   | なし                | `Book.id`へのFK。削除後も保持                            |
| `parent_letter_id`      | `uuid`        | 可     | なし                | 親LetterのID。第1世代はNULL、削除後も保持                |
| `generation`            | `integer`     | 不可   | なし                | 1以上。公開時にサーバーで算出し、以後不変                |
| `addressee`             | `text`        | **可** | なし                | **公開中は必須・最大50文字・空白のみ不可**。削除時はNULL |
| `body`                  | `text`        | **可** | なし                | 公開中は**必須・1〜500文字・空白のみ不可**。削除時はNULL |
| `published_at`          | `timestamptz` | 可     | なし                | 公開時に設定。削除後はNULLに消去                         |
| `deleted_at`            | `timestamptz` | 可     | なし                | 未削除はNULL。削除時に設定                               |
| `delivery_suspended_at` | `timestamptz` | 可     | なし                | 管理者の配信停止時に設定。手紙の削除とは別。削除時はNULL |

**制約・インデックス**

1. **一意性**：`UNIQUE (author_user_id, book_id) WHERE deleted_at IS NULL` を部分UNIQUEインデックスで保証する。管理者配信停止中も未削除なので1冊1通の制限を維持する。
2. **書籍FK**：`book_id → Book.id` は参照中の物理削除を許さない。`author_user_id → user.id`も安易にCASCADEせず、退会時には本文等を匿名化してからUserを削除する。
3. **同じ本の親子**：`UNIQUE (id, book_id)`を追加し、`(parent_letter_id, book_id) → (id, book_id)` の自己参照複合FKで、親子が別書籍になることを防ぐ。親Letterは物理削除しない。
4. **世代**：`generation >= 1`、`parent_letter_id IS NULL ⇔ generation = 1`、`parent_letter_id <> id`をCHECKで保証する。`generation = 親.generation + 1`は公開処理のトランザクション内で検証する（他行の値は通常のCHECKでは検証できない）。
5. **公開中**：`deleted_at IS NULL`なら、`author_user_id`、`addressee`、`body`、`published_at`は非NULL。宛名は前後の空白をサーバー側で除去し、空白のみ不可・最大50文字、本文は**1〜500文字かつ空白のみ不可**。DBでも文字数と状態をCHECKで検証する。
6. **削除後**：`deleted_at IS NOT NULL`なら、`author_user_id`、`addressee`、`body`、`published_at`、`delivery_suspended_at`はNULL。`id`、`book_id`、`parent_letter_id`、`generation`、`deleted_at`のみ残す。
7. **配信可否**：通常配信対象は`deleted_at IS NULL AND delivery_suspended_at IS NULL`。管理者停止はデータ削除ではなく配信対象からの除外で表す。

**インデックス**：PK、`UNIQUE (id, book_id)`、未削除行に限定する部分UNIQUEを採用する。親IDや配信候補の検索専用索引は具体SQL・実行計画を確認して判断する。

**CHECK制約のSQL例（マイグレーション実装時にDrizzleの生成SQLで再検証）**

```sql
ALTER TABLE letters
  ADD CONSTRAINT letters_generation_valid CHECK (
    (parent_letter_id IS NULL AND generation = 1)
    OR (parent_letter_id IS NOT NULL AND generation >= 2)
  ),
  ADD CONSTRAINT letters_parent_not_self CHECK (
    parent_letter_id IS NULL OR parent_letter_id <> id
  ),
  ADD CONSTRAINT letters_state_valid CHECK (
    (
      deleted_at IS NULL
      AND author_user_id IS NOT NULL
      AND addressee IS NOT NULL
      AND body IS NOT NULL
      AND published_at IS NOT NULL
    ) OR (
      deleted_at IS NOT NULL
      AND author_user_id IS NULL
      AND addressee IS NULL
      AND body IS NULL
      AND published_at IS NULL
      AND delivery_suspended_at IS NULL
    )
  ),
  ADD CONSTRAINT letters_addressee_valid CHECK (
    addressee IS NULL OR (
      char_length(addressee) BETWEEN 1 AND 50
      AND char_length(btrim(addressee, E' \t\r\n\f　')) > 0
    )
  ),
  ADD CONSTRAINT letters_body_valid CHECK (
    body IS NULL OR (
      char_length(body) BETWEEN 1 AND 500
      AND char_length(btrim(body, E' \t\r\n\f　')) > 0
    )
  );
```

`addressee`・`body`にNULLを許すのは削除時の消去のためであり、**公開中も任意入力にする意味ではない**。DBの`char_length`はUnicodeコードポイント単位なので、フロントエンド／Zodも同じ文字数ルールに揃える。複雑な結合絵文字は見た目の1文字とカウントが一致しない場合がある。上記の`btrim`例が除外する空白は明示した文字に限られるため、Zod側の空白判定と一致するか（タブ・全角空白・その他のUnicode空白を含む）を実装時に検証する。SQL例だけで全種類の空白を拒否できるとは扱わない。

**公開時の処理**：認証・認可 → 入力検証 → 本人の`finished`読書記録を`FOR UPDATE`でロックして再検証 → `parent_letter_id`・`generation`を決定 → 公開枠確保の直前にDBの`clock_timestamp()`を一度取得してJST日付に変換 → DailyUsage条件付きUPSERT → 同一時刻の`published_at`でLetter INSERT → COMMIT。重複・日次上限・読書記録の同時削除に対して、トランザクションとDB制約で整合させる。公開リクエスト単位の冪等キーはMVPで追加しない。結果不明時は現在の未削除Letterを確認する。具体的なSQL、退会などを含むロック順序、DBでの文字数判定は実装フェーズで検証する。

**削除時の処理**：本人の削除権限を確認し、当該Letterを行ロックして、宛名・本文・投稿者・公開日時・配信停止日時をNULLにし、`deleted_at`を設定する。親子関係・既存読書記録・配信履歴・送信済み感想・通知は変更しない。日次公開数も減らさない。管理者による配信停止は削除とは別の操作である。削除済みLetterの構造データは通常の手紙表示APIから返さない。既存読者による読了・次世代推薦は許可し、新規感想・通知・配信は停止する。

**検証対象**：空白のみ／0文字／1文字／50文字／51文字の宛名、空白のみ／0／1／500／501文字の本文、同一書籍の同時公開、削除後の同一書籍再作成、親の物理削除防止、別書籍を親にする不正要求、親削除後の第2世代、管理者配信停止の除外、削除後のNULL制約、退会時の匿名化。

**実装・検証状況（2026-11-24）**：mainに`letters`の定義は存在しない。上記は確定設計と概念SQLであり、制約・削除・競合の実DB検証は未確認。

設計判断：[009_手紙削除後の推薦連鎖の維持方式](../adr/0009-recommendation-chain-after-letter-deletion.md)。関連API：[04_手紙・推薦連鎖](api/04-letters-recommendation-chain.md)。

### 5.2 公開・削除と推薦元

**ライフサイクル**：ブラウザ上の未公開入力 → **初回公開でLetterをINSERT** → 公開済み → 削除済み（内容を消去した骨格を保持）。手紙のサーバー側下書きは存在しない。

- `Letter.status = draft / published`のような状態列は**設けない**。未削除・公開済みは`deleted_at IS NULL`、削除済みは`deleted_at IS NOT NULL`で区別する。概念ER図の`LETTER.status`は削除した。
- `author_user_id`、`addressee`、`body`は公開済み削除後にNULLへ消去できる必要がある。`id`、`book_id`、`parent_letter_id`、`generation`、`deleted_at`は従来の保持方針を継続する。物理列一覧・型・CHECKは第5.1節に示す。
- `parent_letter_id`と`generation`は公開時にサーバーが決定する。本人の同じ書籍の`ReadingRecord`が`finished`であることを確認し、`source_letter_id`があれば親の骨格を参照して`generation = 親世代 + 1`、なければ`parent_letter_id = NULL`・`generation = 1`とする。
- 親が削除済みでも骨格を参照できる。一方、**執筆中に読書記録が削除されるなど、公開時に読了条件を満たさない場合は公開を拒否**し、ブラウザ上の入力だけ保持する。再登録した場合は新しい読書記録に基づき改めて世代を計算し、古い推薦元を無断で引き継がない。
- `Letter.book_id`と親の`book_id`の一致を確認する。対象読書記録の読了条件・親の書籍一致・同一ユーザー同一書籍の重複・日次公開上限を、公開時のトランザクションで整合的に検証する。読書記録の変更・削除との競合は、第5.1節のReadingRecord行ロックを使用し、DB結合テストで検証する。
- ブラウザの一時退避データはLetterや別テーブルへ保存しない。公開成功後だけ消去し、通信失敗時は残す。通信結果が不明な場合はユーザー・書籍に対する既存公開Letterを再確認して表示し、二重公開扱いにならないようにする。別端末・別ブラウザから退避データを共有できない。
- **感想も同じブラウザ退避方式**：未送信のFeedback下書きはDBに作らず、送信時に初めてINSERTする。本文のブラウザ退避は第7.1節に従う。

**主要テスト**：公開時の読書記録削除・再登録、削除済み親からの世代算出、同一書籍の同時公開、3通上限、公開失敗時の未登録確認、公開成功後の入力消去。ブラウザ保存・復元はUI/E2Eテストで検証する。

設計判断：[012_手紙・感想のブラウザ内入力退避方式](../adr/0012-browser-input-recovery.md)。集計は第12章。

---

## 6. 受信組・配信履歴

![受信組・配信履歴ER図](../assets/03-05-delivery-er-diagram.svg)

[Figmaで図解を開く](https://www.figma.com/design/KROfa706Bbd94jlRttIjDu?node-id=37-302)

### 6.1 業務上の不変条件

**確定した業務仕様**（詳細は`01_要件定義.md`の第10章・BR-05/23〜30）：

| 項目                 | 確定した条件                                                                                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 受信組開始           | JSTで1日最大1組。前の受信組に有効な未選択手紙がある間は新組を開始できない                                                                                      |
| 初回配信             | 1受信組で最大3通を固定3スロットへ同時配信。候補1〜2通の場合はその分のみ配信し、空欄の後日補充はしない。候補0通なら受信組を開始しない                           |
| 選択                 | 読んでみる／見送る（任意読了登録）の2択。選択後の補充なし                                                                                                      |
| 通常配信の上限       | **1受信組につき初回最大3通**。補償交換は別扱い                                                                                                                 |
| 組内の書籍重複       | 初回・削除補償・管理者停止補償を通して、同一Google Volume IDの書籍を同じ受信組に再配信しない                                                                   |
| 未選択手紙の持ち越し | 未開封・開封済み未選択を翌日以降も保持する。有効な未選択手紙がある間は新組開始を禁止                                                                           |
| 削除補償             | 送り主が削除した未選択手紙だけ、同一スロットへ任意の手動交換。**業務上の回数上限なし**。通常配信に含めない                                                     |
| 管理者停止補償       | 未選択の停止中手紙だけ同一スロットへ任意の手動交換。業務上の回数上限なし。通常配信に含めない                                                                   |
| 補償交換と組の切替   | 削除済み・管理者停止中の手紙は新組開始を妨げない。終了専用ボタンは不要。次の受信組を開始すると旧組の未使用交換資格が失効。新組開始前なら日付が変わっても交換可 |
| 選択済み封筒         | 受信画面では同じ位置に選択結果を表示し、再開封不可                                                                                                             |
| 履歴・冪等性         | 同じLetterの再配信、同じ選択・削除交換の二重成立、新組開始と旧組交換の競合を防止する                                                                           |

**管理対象外の列・制約**：受信用`DailyUsage.received_count`・`already_read_refund_count`とそのCHECK、同日だけの補充判定、旧`ReceivedLetter.request_id`と`(recipient_user_id, request_id)`一意性は採用しない。公開数`published_count`0〜3は維持する。

**確定した構造**：受信組を`DeliveryBatch`で独立管理し、3固定スロット・配信理由・選択状態・配信日時を`ReceivedLetter`に記録する。最新の封筒は配信履歴から導出し、追加カウンターや`is_current`は設けない。下記の詳細設計を正本とする。

**残る実装検証**：具体的なSQL・インデックスの適用、User行を先頭にロックする受信組作成と既存組の排他制御、整数IDの順序保証、通信結果不明時の二重確定防止と復旧（完全な要求単位の冪等性は保証しない）。

**2026-11-25更新**：他画面で先に登録した`want_to_read`記録の推薦元がNULLなら、明示的な「読んでみる」時のみ紐づける。別推薦元あり・既存finishedなら拒否し「見送る」を案内する。任意読了登録ONなら既存want_to_readをfinishedへ更新して推薦元維持、OFFなら変更なし。通知なし。停止中の受信手紙は本文非表示、未選択なら交換可・新組開始を妨げない。読書リストからの推薦元再閲覧は削除・管理者停止中を除いて許可する。APIレート制限の具体値は未決定。

**重点DB結合テスト（実施前）**：1日1受信組、前組未選択による拒否、候補0〜2通、同組Bookの重複排除、任意読了登録OFF/ONと競合・原子性・通知なし、削除→交換→再削除→再交換、交換後未選択による新組拒否、旧資格失効、初回3通の重複配信防止、交換と新組の競合、通信断後の二重成立防止。

**「3スロット」と「配信履歴」の違い**：スロットは画面上の固定位置ですが、`ReceivedLetter`は届いた回数だけ追加される履歴です。例えば同じスロット1で「初回→削除補償→管理者停止補償」と進むと、履歴は3行になり、最も新しい履歴を現在の封筒として扱います。

| 履歴ID（例） | スロット | 配信理由                 | 現在の封筒か       |
| ------------ | -------- | ------------------------ | ------------------ |
| 101          | 1        | `initial`                | いいえ             |
| 104          | 1        | `deletion_replacement`   | いいえ             |
| 109          | 1        | `moderation_replacement` | **はい（最大ID）** |

履歴を上書きしないことで、過去に同じ手紙や同じ書籍を受信したことを確認できます。

**役割**：`DeliveryBatch`は1回の受信組、`ReceivedLetter`はその受信組に属する個々の手紙の配信履歴を保持する。削除補償で新しい手紙が届いても古い履歴は残す。

有効な未選択数は最新バッチの現行スロットから導出する。未開封・開封済み未選択と有効な補償交換を含め、選択済み・無効・空を除外する。受信資格とは別に計算し、カウンター列を追加しない。

### 6.2 DeliveryBatch（`delivery_batches`）

**役割**：受信者が開始した受信組を識別し、JST日次の開始制限を管理する。

| カラム       | PostgreSQL型  | NULL | DEFAULT | 制約・用途                           |
| ------------ | ------------- | ---- | ------- | ------------------------------------ |
| `id`         | `uuid`        | 不可 | 未確定  | PK、受信組の識別子                   |
| `user_id`    | `text`        | 不可 | 未確定  | 受信者。Better Authの`user.id`へFK   |
| `started_at` | `timestamptz` | 不可 | 未確定  | 受信組の開始日時。DB時刻に基づき設定 |

**制約・インデックス**

- **これ以外の業務カラムは設けない**。`started_date_jst`は`started_at`から導出し、`closed_at`カウンター・`is_current`を持たない。
- JSTで1日1組は、`user_id`と`(started_at AT TIME ZONE 'Asia/Tokyo')::date`の組に対する**式UNIQUEインデックス**で保証する。JSTの日付境界は暦日の0時。
- 最新受信組の検索に`(user_id, started_at DESC)`の複合インデックスを追加する。**受信画面を開くだけでは配信しない**。

```sql
CREATE INDEX delivery_batches_user_started_idx
ON delivery_batches (user_id, started_at DESC);
```

- **画面表示時**は既存の受信組と新規受信可能状態を取得し、受信ボタンの操作時に初めて配信を実行する。
- 現行受信組は当該ユーザーの最新の`started_at`の組。新組が作成されると、前組の未使用の削除・管理者停止交換資格が失効する（前組の行は更新しない）。ただし、新組開始前に前組の有効な未選択手紙が残っていれば新組を拒否する。
- `ReceivedLetter`の複合FKの参照先として`UNIQUE (id, user_id)`を追加する（主キーとは別のUNIQUEキーと対応インデックスが必要）。
- **式UNIQUEの概念SQL**：`CREATE UNIQUE INDEX delivery_batches_user_jst_date_unique ON delivery_batches (user_id, ((started_at AT TIME ZONE 'Asia/Tokyo')::date));`。物理制約名・DEFAULTは実装時に生成SQLと照合する。

**削除時の動作**：組の切替では旧組・旧配信履歴を削除しない。退会では本人の組・配信履歴を同一削除Txで消去する（第10章）。

**実装・検証状況（2026-11-24）**：mainに未実装。日付式UNIQUE・開始時刻とJST境界・候補0件時に組を作らない原子性は実DB検証対象。

### 6.3 ReceivedLetter（`received_letters`）

**役割**：各スロットに配信された手紙と、開封・選択の状態を履歴単位で管理する。

| カラム            | PostgreSQL型  | NULL | DEFAULT                  | 制約・用途                                                                                |
| ----------------- | ------------- | ---- | ------------------------ | ----------------------------------------------------------------------------------------- |
| `id`              | `integer`     | 不可 | DB自動採番（方式未確定） | PK。配信履歴の識別と順序判定に利用                                                        |
| `user_id`         | `text`        | 不可 | 未確定                   | 受信者。`DeliveryBatch.user_id`と一致させる                                               |
| `letter_id`       | `uuid`        | 不可 | 未確定                   | `Letter.id`へのFK                                                                         |
| `batch_id`        | `uuid`        | 不可 | 未確定                   | 所属する`DeliveryBatch.id`                                                                |
| `slot_number`     | `smallint`    | 不可 | 未確定                   | 固定スロット番号1〜3                                                                      |
| `status`          | `text`        | 不可 | 未確定                   | `unopened` / `opened` / `want_to_read` / `declined`                                       |
| `delivery_reason` | `text`        | 不可 | 未確定                   | `initial` / `deletion_replacement` / `moderation_replacement`                             |
| `delivered_at`    | `timestamptz` | 不可 | 未確定                   | 配信成立時の日時。受信組内の現行履歴判定には使わない。04Fの読者一覧の受信新着順に利用する |

新規配信ではサービスが状態`unopened`・配信理由を決定する。DBのDEFAULTの採否と自動採番の具体方式は実装時に確定する。

**確定したDB制約**

1. `PRIMARY KEY (id)`：`id`はDB側でINTEGERを自動採番し、事前のアプリ採番をしない。
2. `UNIQUE (user_id, letter_id)`：同じユーザーへの同一手紙の再配信を禁止する。
3. `FOREIGN KEY (batch_id, user_id) REFERENCES delivery_batches(id, user_id)`：受信組と配信履歴のユーザーIDを一致させる。
4. `CHECK (slot_number BETWEEN 1 AND 3)`、`status`は上記4値のみ、`delivery_reason`は上記3値のみを許可するCHECK。
5. 初回配信に限定した`UNIQUE (batch_id, slot_number) WHERE delivery_reason = 'initial'`（部分UNIQUEインデックス）：初回配信の二重登録だけを防ぐ。削除補償・管理者停止補償は同スロットに複数回届き得る。

**配信理由のCHECK制約（概念SQL）**

```sql
ALTER TABLE received_letters
ADD CONSTRAINT received_letters_delivery_reason_valid
CHECK (delivery_reason IN (
  'initial', 'deletion_replacement', 'moderation_replacement'
));
```

**検索用インデックス**

```sql
CREATE INDEX received_letters_batch_slot_id_idx
ON received_letters (batch_id, slot_number, id DESC);
```

同一組・同一スロットの最新履歴を最大`id`で取得するための複合インデックス。別途`DeliveryBatch`には`(user_id, started_at DESC)`を追加する。UNIQUE制約とは目的が異なる。

**配信履歴から導出する情報**

- 同じ`batch_id`・`slot_number`の履歴では、最大`id`の1行を現行の封筒として扱う。`is_current`・`delivery_order`は保存しない。
- 選択後の配信履歴は追加しない。削除・管理者停止補償の成立時のみ同じスロットに追加する。
- 未選択手紙の削除は`Letter.deleted_at`、管理者停止は`Letter.delivery_suspended_at`から判定する。停止中の手紙は既に受信済みでも内容を非表示とする。`ReceivedLetter.status`に削除状態を追加しない。
- `ReceivedLetter.request_id`は削除し、旧来の1操作1通の冪等性方式は使わない。業務状態・UNIQUE・トランザクションによる重複防止と、通信要求単位の完全な冪等性は区別して扱う。

**削除時の動作**：手紙の削除・停止、読書記録の削除、受信組の切替では配信履歴を残す。退会時は本人の受信履歴を削除する。ReadingRecordの`(user_id, source_letter_id)`複合FKと退会時の削除順序を第10章に従い検証する。

**確定済みの制御方針と実装検証事項**

- **新規・既存の受信操作とも、まず受信者`User`行を`SELECT ... FOR UPDATE`でロックする**。その後、当日受信組の存在、前組の最新状態と交換資格等を再評価する。`DeliveryBatch`を必ず最初にロックする旧方針は撤回した。採番IDの順序は実DBの同時実行テストで検証する。
- 配信候補の`Letter`には`FOR SHARE`を使い、未削除・配信停止中でないことを同じトランザクションで検証して`ReceivedLetter`をINSERTする。**作者Userの追加排他ロックなし（[08_ブロック](api/08-blocking.md)第16.10節）**：候補の**作者Userには追加の排他行ロックを取得しない**。受信者UserロックのもとでBlockと候補Letterの作者・公開状態を確定直前に再検証する。作者退会・Letter削除／管理者停止が先に成立した候補は配信しない。配信が先なら、後からの削除・停止に対して既受信の非表示・交換規則を適用する。作者退会との競合は実DBで検証する。
- 式UNIQUEインデックス・複合FK・部分UNIQUE・CHECKのPostgreSQL/Drizzle実装、通信結果不明時の再試行・復旧を検証する。
- 同一受信組で同じGoogle Volume IDの本を配信しない制約は単純なUNIQUE/CHECKだけでは保証できない。PostgreSQLの`ORDER BY random()`で1通ずつ候補を選び、その組の過去配信履歴にある書籍を順次除外する。サービス層とトランザクションで処理する。

**実装・検証状況（2026-11-24）**：mainに`received_letters`の定義は存在しない。複合FK・部分UNIQUE・CHECK・履歴追加順・ロックによる重複防止は未検証。ReadingRecordからの必須複合FKも参照先の実装時に追加する（[Issue #21](https://github.com/konyee11/koyori/issues/21)）。

設計判断：[007_受信組と配信履歴の管理方式](../adr/0007-delivery-batches-and-history.md)・[008_排他制御と冪等性の実現方式](../adr/0008-locking-and-idempotency.md)。詳細API：[05_受信・配信](api/05-receiving-delivery.md)。

---

## 7. 感想・通知

![感想・通知ER図](../assets/03-06-feedback-notification-er-diagram.svg)

### 7.1 Feedback（`feedbacks`）

**削除時のイメージ**：元の読書記録が削除されたら、`Feedback.reading_record_id`だけを`NULL`にします。送信済みの感想本文と`source_letter_id`はそのまま保持する必要があります。したがって、複合外部キーに**`ON DELETE SET NULL (reading_record_id)`**を指定します。通常の列指定なし`SET NULL`とは動作が異なります。

**役割**：推薦された本を読了したユーザーが元の手紙の作者に送る、**送信済みの感想だけ**を保存する。下書きはブラウザ内のみ。DBには`status`・`created_at`・`updated_at`を追加しない。

| カラム              | PostgreSQL型  | NULL     | DEFAULT             | 制約・用途                                                             |
| ------------------- | ------------- | -------- | ------------------- | ---------------------------------------------------------------------- |
| `id`                | `uuid`        | 不可     | `gen_random_uuid()` | PRIMARY KEY                                                            |
| `reading_record_id` | `uuid`        | **可**   | なし                | 元の`ReadingRecord.id`。`UNIQUE`。読書記録削除後はNULL                 |
| `source_letter_id`  | `uuid`        | **不可** | なし                | `Letter.id`へのFK。感想対象の推薦手紙。削除後も維持                    |
| `sender_user_id`    | `text`        | **不可** | なし                | `User.id`へのFK。`ON DELETE CASCADE`                                   |
| `recipient_user_id` | `text`        | **不可** | なし                | `User.id`へのFK。`ON DELETE CASCADE`                                   |
| `body`              | `text`        | **不可** | なし                | **本文必須・最大1,000文字・空白のみ不可**                              |
| `sent_at`           | `timestamptz` | 不可     | `now()`             | 送信成立時のDB記録時刻。新着順の表示に使う                             |
| `opened_at`         | `timestamptz` | **可**   | `NULL`              | **受取人が初めて開封した日時**。未開封はNULL。送信者へ状態を公開しない |

**制約の確定事項**

1. `UNIQUE (reading_record_id)`：同一の**現存読書記録**に対しFeedbackは1件まで。PostgreSQLの通常のUNIQUEでは複数NULLが許可されるので、読書記録削除後も複数の感想を保持できる。再登録は別IDとなり、以前の感想を引き継がない。
2. `source_letter_id`は必須。`REFERENCES letters(id)`を設定する。Letterの削除はレコードの物理削除ではなく内容消去・骨格保持であるため、既存の感想の参照を壊さない。
3. `sender_user_id`と`recipient_user_id`の両方を`NOT NULL`および`User.id`へのFK、`ON DELETE CASCADE`とする。**どちらかが退会してUser行を削除すると感想も削除**する。退会フローでは先にLetterの個人情報消去等が必要。
4. `body`はNULL・空文字・前後空白しかない入力を禁止する。DBで`CHECK (char_length(body) <= 1000 AND char_length(btrim(body, E' \t\r\n\f　')) > 0)`を使用し、サーバー側でも同じ入力条件を検証する。日本語全角空白を含め、空白の定義・絵文字の文字数はUI/ZodとDBで揃える（DBの`char_length`に合わせたUnicodeコードポイント数）。
5. `sent_at`は`TIMESTAMPTZ NOT NULL DEFAULT now()`。送信成功時に初めてINSERTするため、別の`created_at`は不要。
6. **推薦元の一致（今回確定）**：`FOREIGN KEY (reading_record_id, source_letter_id) REFERENCES reading_records (id, source_letter_id) ON DELETE SET NULL (reading_record_id)`を採用する。参照先には`UNIQUE (id, source_letter_id)`が必要。
7. 複合FKは`MATCH SIMPLE`（既定）を使用。送信時は`reading_record_id`必須としてサービス層で正当な読了記録を検証する。DB上で`reading_record_id`がNULLの状態は**読書記録が削除された送信済み感想**として許容し、新規INSERTでのNULL指定を正当化するものではない。
8. `opened_at TIMESTAMPTZ NULL DEFAULT NULL`。送信時はNULL。受取人の初回開封時に限り、`id`・`recipient_user_id`・`opened_at IS NULL`をWHERE条件として更新する。以後は上書きしない。開封状態を送信者向けレスポンスへ含めない。開封時刻用の新規インデックスはMVPでは不要とする。

**複合外部キーと読書記録削除のSQL例（概念SQL。物理名はマイグレーションで調整）**

参照先のUNIQUEは第4.2節で確定済み。以下は前提を示すための例であり、既存マイグレーションに同じUNIQUEがある場合は重複追加しない。

```sql
ALTER TABLE reading_records
  ADD CONSTRAINT reading_records_id_source_letter_unique
  UNIQUE (id, source_letter_id);

ALTER TABLE feedbacks
  ADD CONSTRAINT feedbacks_reading_source_fk
  FOREIGN KEY (reading_record_id, source_letter_id)
  REFERENCES reading_records (id, source_letter_id)
  MATCH SIMPLE
  ON DELETE SET NULL (reading_record_id);
```

**重要**：列指定なしの`ON DELETE SET NULL`は`reading_record_id`だけでなく`source_letter_id`までNULLにするため、今回の`source_letter_id NOT NULL`と衝突する。**必ず`SET NULL (reading_record_id)`の列指定**を使い、読書記録削除後も`Feedback.source_letter_id`を保存する。PostgreSQL 15以降の機能。Drizzle ORMの通常の`.onDelete('set null')`では列指定を表現できないため、**手書きSQLマイグレーションに制約を直接記述する**。単純なDrizzleの`onDelete('set null')`では代用しない。スキーマの再生成・マイグレーションの再適用により制約が欠落しないか実DBで確認する。

**インデックス**：PKおよび`UNIQUE (reading_record_id)`に伴う索引を使用する。送受信一覧などの検索専用索引は具体SQL・実行計画に基づき決定する。

**削除時の動作**：元読書記録の削除では参照のみNULL化し、感想と推薦手紙IDを保持する。元手紙の削除では感想を維持する。送信者・受信者の退会では感想そのものをCASCADE削除する。

**サービス層で検証すること**（FKのみでは保証できない）：

- 送信時点で`reading_record_id`がNULLではなく、ログイン本人が所有する`finished`状態の読書記録であり、`source_letter_id`が存在する。
- `Feedback.sender_user_id = ReadingRecord.user_id`、`Feedback.recipient_user_id = Letter.author_user_id`。作者の退会・Letter削除後は新規送信不可。送信先をクライアント指定で確定しない。
- ブロック関係、送信済みFeedbackの有無、本人と相手の認可、同時削除等を検証する。FeedbackのINSERTと通知条件を満たす場合の通知作成は同一トランザクションで行う。
- 送信後は本文・送信先・推薦元ID等を変更しない。読書記録を削除しても、送信者・受信者による感想閲覧の認可は`reading_record_id`を経由せず維持する。Letterが削除されたら元の手紙本文や投稿者情報を再公開しない。送信済み感想そのものの本文は、送受信者の認可を満たす限り引き続き閲覧可能とする。受信側の未開封一覧に感想本文を含めない。

**確認すべきテスト（未実行）**：異なる手紙IDの混入を複合FKで拒否、`source_letter_id=NULL`の読書記録から感想を作成できない、読書記録削除で感想本体・手紙ID保持、重複送信拒否、退会時の両側CASCADE、未削除Letter作者との一致、元Letter削除・ブロック・相手退会時の送信拒否、感想通知の原子性、二重操作・通信結果不明時の確認。`Feedback`の作成直後に元読書記録が削除される競合、Drizzleの生成SQLも実DBで検証する。

**実装検証に残す詳細**：送信時は送受信者UserをID文字列昇順で1行ずつ`FOR NO KEY UPDATE` → `ReadingRecord FOR UPDATE` → `Letter FOR UPDATE`の順に行ロックを取得する方針とし、二重送信は状態確認・`UNIQUE (reading_record_id)`・単一トランザクションで防ぐ。完全なリクエスト冪等キーはMVPで追加しない。送信結果不明時の照会、DB競合、性能に応じた検索インデックス、文字数のUI表示細部を実DB／API設計で検証する。**2026-11-21の`opened_at`追加以外にカラムを無断追加しない**。

**初回開封のSQL例（設計案）**

```sql
UPDATE feedbacks
SET opened_at = now()
WHERE id = $1
  AND recipient_user_id = $2
  AND opened_at IS NULL
RETURNING id, body, opened_at;
```

更新できなかったときは、本人宛て感想の既開封状態を再照会する。対象が存在しない、または他人の感想であれば本文を返さない。複数タブで同時開封しても初回更新は1回だけ成立する。送信済み感想の閲覧は送信者IDで別に認可し、`opened_at`を返さず更新もしない。

**実装・検証状況（2026-11-24）**：mainに`feedbacks`は未実装。列指定SET NULLのマイグレーションと実DB制約、送信・開封・退会の認可および競合テストが必要。関連API：[06_感想・通知](api/06-feedback-notifications.md)第4章。

**関連資料**：PostgreSQL公式「CREATE TABLE / Constraints」の列指定`ON DELETE SET NULL`、Drizzle ORM issue #5684（列指定SET NULLのスキーマ表現に関する提案、2026-04-25）。

本人の受信感想は `recipient_user_id` と `sender_user_id` の方向でBlockを判定し、ページング前に除外する。書籍詳細は `source_letter_id` に対応する `Letter.book_id` を使い、Letterの論理削除で既存感想を除外しない。送信済み感想の本人照会には受信側除外を適用しない。

### 7.2 Notification（`notifications`）

**役割**：手紙の受信者が「読んでみる」を選択したとき、推薦された本が読了されたとき、感想が送信されたときの**アプリ内通知**を保持する。メール／プッシュ通知はMVP対象外。

| カラム              | PostgreSQL型  | NULL   | DEFAULT             | 制約・用途                                                                    |
| ------------------- | ------------- | ------ | ------------------- | ----------------------------------------------------------------------------- |
| `id`                | `uuid`        | 不可   | `gen_random_uuid()` | PRIMARY KEY。通知ID                                                           |
| `recipient_user_id` | `text`        | 不可   | なし                | `User.id`へのFK、`ON DELETE CASCADE`。通知の受信者                            |
| `actor_user_id`     | `text`        | **可** | なし                | `User.id`へのFK、`ON DELETE SET NULL`。通知を発生させたユーザー。退会後はNULL |
| `book_id`           | `uuid`        | 不可   | なし                | `Book.id`へのFK、`ON DELETE RESTRICT`。通知の対象書籍                         |
| `type`              | `text`        | 不可   | なし                | 3つの通知種類だけを許可するCHECK                                              |
| `event_key`         | `text`        | 不可   | なし                | サーバー生成のイベント識別子。受信者と組み合わせてUNIQUE                      |
| `read_at`           | `timestamptz` | **可** | `NULL`              | 未読はNULL。既読へ変更した日時を保持                                          |
| `created_at`        | `timestamptz` | 不可   | `now()`             | 通知の作成日時。新着順表示に使用                                              |

**確定した制約**

1. `type`は`'want_to_read'`（「読んでみる」選択）、`'finished'`（推薦本の読了）、`'feedback_received'`（感想受信）の3値のみ。`TEXT NOT NULL`とCHECKを採用し、ENUMは使わない。
2. `UNIQUE (recipient_user_id, event_key)`で同一受信者・同一業務イベントの二重通知を防ぐ。`event_key`は**サーバー側で不変のイベント識別子から生成**し、クライアントの入力を信頼しない。
3. イベントキーの形式：`want_to_read:received_letter:{ReceivedLetter.id}`、`finished:reading_record:{ReadingRecord.id}`、`feedback_received:feedback:{Feedback.id}`。識別子は実際のPKを使用する。`event_key`そのものをユーザーへ表示せず、URLや権限判定に直接利用しない。
4. `recipient_user_id`はNOT NULLのUser FKで`ON DELETE CASCADE`。退会した本人宛ての通知は削除する。
5. `actor_user_id`はNULL可のUser FKで`ON DELETE SET NULL`。発生元のみ退会した場合は他ユーザー宛て通知を残し、元のユーザー名・画像・プロフィールURLは表示せず匿名的な表示に切り替える。**新規通知を作成する際はサービス層で実在する発生元Userを設定する**。NULL許可は主に退会後の履歴維持のため。
6. `book_id`はNOT NULLのBook FKで`ON DELETE RESTRICT`。Bookの物理削除と読書記録／Letterの削除は別である。対象書誌の取得失敗は表示側で対処し、通知を失わない。
7. `read_at IS NULL`を未読、`read_at IS NOT NULL`を既読とする。既読化では`id`と認証済み`recipient_user_id`をWHEREに含め、`read_at IS NULL`の行だけを更新する。`is_read`は作らない。
8. 通知一覧の一般的な検索用に`(recipient_user_id, created_at DESC)`のB-tree複合インデックスを作成する。`event_key`の一意制約に伴う自動インデックスとは用途が異なる。一覧の順序は`created_at DESC, id DESC`、カーソル方式、初回・追加各最大10件（DBからは先読み込み最大11件）に確定済み。既存インデックスを維持し、`id DESC`を含む索引への改訂は実行計画・性能検証後に判断する。

**通知の発生と削除時の整合性**

- 「読んでみる」の選択／読了登録／感想送信の成立と通知条件を満たす場合の通知INSERTは、同一トランザクションで整合的に扱う。通知重複を避けるため、`event_key`のUNIQUEとサービス層の再実行判定を併用する。
- 「見送る」（任意読了登録を含む）、推薦元のない直接読了登録、手紙の開封・受信などでは通知を作成しない。既に削除済みの手紙への新しい通知や、退会者宛ての通知を作成しない。
- 読書記録を削除しても通知は維持する。感想の送信者が退会するとFeedback自体は削除されるが、通知は残り得る。**元データがない場合は本文・詳細リンクを表示しない**。イベントキーを解析して、失われたFeedbackや退会者プロフィールへ無条件に遷移させない。
- 通知一覧のページングと遷移先は[06_感想・通知](api/06-feedback-notifications.md)第15章で確定済み。遷移先はサーバー内で`event_key`を解析して現行の参照先・本人権限を照合し、遷移不可なら`destination: null`とする。発生元退会時は`actor: null`とする。保持期間・具体的なカーソルのエンコード・表示文言は実装／運用設計で確定する。通知の既読化と感想の開封は独立し、一覧取得ではどちらも変更しない。新しい通知タイプやFKカラムは追加しない。

**SQL例（構文イメージ）**

```sql
ALTER TABLE notifications
  ADD CONSTRAINT notifications_type_valid CHECK (
    type IN ('want_to_read', 'finished', 'feedback_received')
  ),
  ADD CONSTRAINT notifications_recipient_event_unique
    UNIQUE (recipient_user_id, event_key);

CREATE INDEX notifications_recipient_created_idx
  ON notifications (recipient_user_id, created_at DESC);

-- $1: 通知ID、$2: サーバー側で特定したログインユーザーID
UPDATE notifications
SET read_at = now()
WHERE id = $1
  AND recipient_user_id = $2
  AND read_at IS NULL;
```

**重点テスト（未実行）**：3種類以外のtype拒否、イベントキー衝突、通知の二重作成、他人の既読化拒否、既読日時の非上書き、受信者退会時の通知削除、発生元退会時の他人宛て通知維持とNULL化、Book物理削除拒否、既存通知の読書記録削除後の維持、Feedback削除後にリンク・個人情報を誤表示しないこと。同一日時・DBのマイクロ秒精度でのページ境界、他人のカーソルの拒否、通知既読と感想開封の独立性も検証する。

**実装・検証状況（2026-11-24）**：mainに`notifications`は未実装。イベントキー・FK・索引・既読化・ページング・遷移先の認可は実装後に検証する。

---

通知は本人 `recipient_user_id` で絞り、本人が `actor_user_id` を対象にBlockしている行を一覧・未読件数・既読化・遷移先解決から除外する。ページングと追加有無の判定は除外後に行う。発生元がNULLの匿名通知はこのBlock条件に該当しない。元データ消失は `destination` のみの問題として判定し、通知の表示・既読化を維持する。

## 8. プロフィール・名刺

![プロフィール・名刺ER図](../assets/03-07-profile-book-er-diagram.svg)

### 8.1 ProfileBook

**役割**：本人の読了済み読書記録から選択した名刺代わりの0〜10冊と、その表示順を保持する。独立した書誌データは持たない。

**物理テーブル名（確定：2026-12-26、Issue #63）**：`profile_books`。

| カラム              | PostgreSQL型                      | NULL | DEFAULT | 制約・用途                             |
| ------------------- | --------------------------------- | ---- | ------- | -------------------------------------- |
| `user_id`           | text（参照先Userと同型）          | 不可 | なし    | 複合PK・複合FKの一部。所有者           |
| `reading_record_id` | uuid（参照先ReadingRecordと同型） | 不可 | なし    | 複合PK・複合FKの一部。選択した読書記録 |
| `position`          | integer                           | 不可 | なし    | 表示順1〜10、User内でUNIQUE            |

既存の業務テーブルと命名規則・整数型を統一する。所有者・読書記録・表示順は保存処理が明示的に指定するため、DEFAULTは設けない。独立したID・新しいカラム・実装時点での追加索引は設けず、確定済みの複合制約を維持する。設計の確定は実装・実DB検証の完了を意味しない。

**制約・インデックス**

- **参照先**：`ProfileBook` は `Book` ではなく、本人の `ReadingRecord` を直接参照する。`user_id`・`reading_record_id`・`position` は `NOT NULL` とする。
- **所有者整合性**：`FOREIGN KEY (user_id, reading_record_id) REFERENCES ReadingRecord(user_id, id) ON DELETE CASCADE` を採用。参照先に `UNIQUE (user_id, id)` が必要（`ReadingRecord.id` 自体の主キーとは別の複合UNIQUE）。
- **読了条件**：追加時にサーバーのサービス層が `ReadingRecord.status = finished` を検証する。通常の外部キーだけでステータス条件は保証できないため、検証から登録までをトランザクション内で整合させる。現行要件では `finished` から `want_to_read` への逆遷移は定義しない。将来逆遷移を導入する場合には名刺の自動解除を追加設計する。
- **最大10冊**：`PRIMARY KEY (user_id, reading_record_id)`・`UNIQUE (user_id, position)`・`CHECK (position BETWEEN 1 AND 10)` を組み合わせる。登録可能数は0〜10冊。
- **インデックス**：複合PKと`UNIQUE (user_id, position)`に伴う索引を使用する。追加索引は実行計画と退会・削除時の参照検索を確認して判断する。
- **削除動作**：ReadingRecordの削除時は名刺登録だけ `ON DELETE CASCADE` で削除する。名刺解除ではReadingRecordを変更しない。削除後に同じ本を再登録しても、新しいReadingRecord IDに旧名刺登録は引き継がない。退会時の本人名刺は本人のReadingRecordに従い消去する。
- **追加・解除**：通常のプロフィールでは1冊ごとに即時保存する。本人Userを先に`FOR UPDATE`でロックし、現在の集合・上限・所有者・読了状態を検証する。末尾追加・解除後の表示順は[07_プロフィール・画像](api/07-profile-images.md)第14.3〜14.4節に従う。欠番対策は下記の確定方式に従う。
- **並び替え／同時更新**：画面では表紙のドラッグ＆ドロップ（タッチ・キーボード操作も対応）で順序を変更し、ドロップ時に自動保存する。サーバーは対象User行を`SELECT ... FOR UPDATE`でロックし、**送信された読書記録IDの集合が現在の名刺登録と完全一致**すること、すべて本人の`finished`記録であることを検証する。`ProfileBook`行を同一トランザクションで全件DELETEし、表示順にINSERTし直す。集合が一致しないときは競合として保存を拒否・再取得する。同じ集合の複数タブ更新は後からDBコミットした更新を採用し、タブのフォーカス復帰時・保存失敗時に再取得する。バージョン列は追加しない。
- **主要テスト**：他人の記録指定、未読・読みたい状態からの登録、11冊目、重複、読書記録削除、名刺解除、読書記録再登録、並び替え、自動保存、同じID集合の複数タブ更新、集合不一致時の拒否・再取得。

**オンボーディングSTEP 2**：通常画面の即時保存とは異なり、最終のSTEP完了操作で名刺集合と順序の保存・`step2 → completed`を同一Txで確定する。

**確定：名刺位置の欠番管理（2026-11-24、ADR-015）**

ReadingRecordのCASCADE削除でpositionが1・3などとなることを許容する。読み取りは現存行のposition昇順とし、欠番を空欄として表示しない。件数N+1のみ・最大位置+1のみの追加は、UNIQUEまたは位置上限CHECK違反となり得るため採用しない。

1. 名刺追加・解除・並び替え・STEP 2保存・読書記録削除は、トランザクション内で**認証済み本人User行を最初にFOR UPDATE**でロックする。ロック後の最新状態を検証する。読書記録削除は続いて本人所有の対象ReadingRecordをロック・再検証して削除し、名刺解除はFK CASCADEに任せる。
2. 名刺追加では現在の名刺をposition昇順に取得し、本人所有・finished・重複なし・10冊未満を検証する。既存位置が1〜NならN+1で新規INSERTする。
3. 欠番がある場合は同じTxで本人のProfileBookだけ全件DELETEし、既存の相対順で1〜Nに再INSERTした後、新規行をN+1へINSERTする。解除・並び替えは既存の全件DELETE＋再INSERT方式で1〜Nに詰める。
4. すべて成功した場合のみCOMMITし、途中失敗時はROLLBACKする。追加のカラム・トリガーは設けない。全体のロック循環（公開等との競合）を実DBで検証し、デッドロック不在を仮定しない。

重点テスト：位置1・3、位置10が残る欠番、0・9・10冊、追加途中例外、同時追加・解除・並び替え・STEP 2・読書記録削除・退会との競合、集合不一致時の再取得。最大10冊・所有者・読了条件・末尾追加の業務仕様は維持する。

設計判断：[015_名刺の表示順と欠番管理方式](../adr/0015-profile-book-order-and-gaps.md)。

**実装・検証状況（2026-11-24）**：mainにProfileBookは未実装。複合FK・最大10冊・本人の読了状態・自動保存・欠番と競合の検証は未確認。具体的なSQLとDrizzle記法は実装時に確認する。

プロフィール基本情報は第3.1節。名刺の登録・解除・並び替えの契約は[07_プロフィール・画像](api/07-profile-images.md)。

---

## 9. ブロック・日次制限

![ブロック・日次制限ER図](../assets/03-08-block-daily-usage-er-diagram.svg)

[Figmaで図解を開く](https://www.figma.com/design/KROfa706Bbd94jlRttIjDu?node-id=37-464)

### 9.1 Block（`blocks`）

**役割**：特定ユーザーへのブロック関係を保持する。ブロック解除は関係レコードのDELETEで表し、履歴・状態カラムは設けない。

| カラム            | PostgreSQL型  | NULL | DEFAULT | 制約・用途                                             |
| ----------------- | ------------- | ---- | ------- | ------------------------------------------------------ |
| `blocker_user_id` | `text`        | 不可 | なし    | `User.id`へのFK、`ON DELETE CASCADE`。ブロックした人   |
| `blocked_user_id` | `text`        | 不可 | なし    | `User.id`へのFK、`ON DELETE CASCADE`。ブロックされた人 |
| `created_at`      | `timestamptz` | 不可 | `now()` | ブロック成立日時                                       |

**確定した制約・動作**

1. `PRIMARY KEY (blocker_user_id, blocked_user_id)`を採用。別途`id`カラムや重複防止UNIQUEは不要。A→BとB→Aは独立したブロック関係になる。
2. `CHECK (blocker_user_id <> blocked_user_id)`で自分自身へのブロックを禁止する。両ユーザーIDは複合PKなのでNOT NULL。
3. 両ユーザーIDは`User.id`へのFKに`ON DELETE CASCADE`を付ける。どちらかが退会してUser行が削除されれば、そのユーザーを含むブロック関係を削除する。
4. ブロック操作はINSERT、ブロック解除はDELETE、再ブロックは新規INSERTで新たな`created_at`を記録する。`updated_at`・`deleted_at`・`status`は追加しない。
5. ブロックによる新規配信除外、新規感想送信禁止、通知抑止は**サービス層で現在のBlock関係を確認**して実装する。DBのFK/CHECK/PKだけでは業務上の禁止条件を保証しない。**[08_ブロック](api/08-blocking.md)第16.9節の確定方式**：ブロック変更はブロック者のUser行`FOR NO KEY UPDATE`を共通同期点とし、配信は受信者User`FOR UPDATE`を維持、感想は送受信者User行をID昇順で先に取得し`ReadingRecord→Letter`の順に進む。現行Blockをロック後に再検証する。実DB競合試験は未実施。
6. 複合PKは`blocker_user_id`からの検索に適する。逆向き検索（`blocked_user_id`のみ）の性能で必要になった場合は追加インデックスを検討するが、現段階では追加しない。

**SQL例（構文イメージ）**

```sql
CREATE TABLE blocks (
  blocker_user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  blocked_user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_user_id, blocked_user_id),
  CHECK (blocker_user_id <> blocked_user_id)
);
```

**重点テスト（未実行）**：A→Bの再登録拒否、A→BとB→Aの別扱い、自己ブロック拒否、双方の退会時CASCADE、解除と再登録、ブロック中の手紙配信・感想送信・通知の制御。

**ブロック判定の方向**：AがBをブロックしたとき、B→Aの新規手紙配信・感想送信を禁止し、A→Bの新規通知を抑止する。逆方向のBlockは独立して判定する。既存データを遡及削除しない。解除時の0行DELETEも成功扱いとする（[08_ブロック](api/08-blocking.md)）。

**実装・検証状況（2026-11-24）**：mainに`blocks`は未実装。逆方向の同時登録・解除・他業務との競合を含めて検証する。

操作間の同期は第11.2節。

### 9.2 DailyUsage

**役割**：JSTの暦日ごとに、そのユーザーが公開した手紙の件数を保持する。受信組は管理しない。

| カラム            | PostgreSQL型 | NULL | DEFAULT | 制約・用途                                                |
| ----------------- | ------------ | ---- | ------- | --------------------------------------------------------- |
| `user_id`         | `text`       | 不可 | なし    | Better Authの`User.id`へのFK。退会時`ON DELETE CASCADE`   |
| `usage_date`      | `date`       | 不可 | なし    | 公開枠確保時刻をJSTに変換した日付。DBデフォルトは設けない |
| `published_count` | `integer`    | 不可 | `0`     | `CHECK (published_count BETWEEN 0 AND 3)`                 |

**確定した制約と処理**

物理テーブル名は実装時に確定する。複合PKに伴う索引を使用し、追加索引は具体SQL・性能を確認して判断する。

1. `PRIMARY KEY (user_id, usage_date)`により日ごとの1ユーザー1行を保証する。`published_count`は0〜3をDBで制限する。
2. 公開処理では`ReadingRecord`の読了行をロックし、公開枠の確保直前にDBで`clock_timestamp()`を**一度だけ**取得する。同じ時刻を`Letter.published_at`に保存し、`(publication_time AT TIME ZONE 'Asia/Tokyo')::date`を`usage_date`とする。トランザクション開始時刻を返す`now()`は公開基準時刻として使わない。
3. 条件付きUPSERTで`published_count`が3未満のときに限り加算し、1件も追加・更新できなければ公開上限到達として失敗させる。加算と`Letter`のINSERTは同一トランザクションとし、INSERT失敗時は加算もロールバックする。削除しても減算しない。
4. この日次カウンターで管理するのは**公開枠のみ**である。受信組1日1組は`DeliveryBatch`で保証する。

**条件付きUPSERTの概念SQL**（`daily_usage`は説明上の仮名。`$1`は認証済み本人ID、`$2`は同一DB公開基準時刻から算出したJST日付）：

```sql
INSERT INTO daily_usage (user_id, usage_date, published_count)
VALUES ($1, $2, 1)
ON CONFLICT (user_id, usage_date)
DO UPDATE SET published_count = daily_usage.published_count + 1
WHERE daily_usage.published_count < 3
RETURNING published_count;
```

結果0行は上限到達として公開Txを中止する。日付取得・枠予約・Letter INSERTは同じTxで実行する。退会時はUser FKで削除し、手紙削除では減算しない。

**実装・検証状況（2026-11-24）**：mainにDailyUsageは未実装。

**実装時の検証**：JST 23:59〜00:01のロック待機、同時公開・上限到達、公開失敗時のカウンター巻き戻し、削除後の枠非回復、退会時CASCADE、`clock_timestamp()`を取得する位置と同一時刻の利用。DBのタイムゾーン設定に依存しないJST変換を使用する。

---

## 10. 退会再認証・削除設計

### 10.1 退会再認証補助表（`account_deletion_rate_limits`）

**確定した設計**：独自の`deleteAccountAction`の再認証試行を、認証済みセッションの**本人User ID単位**で、**最初に許可した試行から300秒の固定窓につき最大5回**に制限する。直近300秒を毎回数え直す移動窓は採用しない。Neon PostgreSQLに専用補助表`account_deletion_rate_limits`を1つ設け、Better Auth 1.7.28内部の`rate_limit`表は流用せず、Redisも追加しない。処理とエラーの正本は[09_アカウント退会](api/09-account-deletion.md)第17.11〜17.15節。設計判断：[005_アカウント退会方式](../adr/0005-account-deletion.md)。

**物理カラム・制約**

| カラム              | PostgreSQL型  | NULL | DEFAULT | 制約・用途                                                |
| ------------------- | ------------- | ---- | ------- | --------------------------------------------------------- |
| `user_id`           | `text`        | 不可 | なし    | PK／UserへのFK `ON DELETE CASCADE`。同一Userにつき高々1行 |
| `window_started_at` | `timestamptz` | 不可 | なし    | 現在の固定窓を開始した、最初の許可済み予約のDB時刻        |
| `attempt_count`     | `smallint`    | 不可 | なし    | 現在の窓で許可・予約した回数。CHECK 1〜5                  |

**制約・インデックス**：User参照FK・PK・回数CHECKを採用し、追加の二次インデックスは設けない。

時刻配列`attempt_timestamps`は採用せず、User以外の主要11エンティティの定義も変更しない。追加される補助表は1つのままである。

**確定DDL（設計用。未実装・未検証）**

```sql
CREATE TABLE account_deletion_rate_limits (
  user_id TEXT PRIMARY KEY
    REFERENCES "user"(id) ON DELETE CASCADE,
  window_started_at TIMESTAMPTZ NOT NULL,
  attempt_count SMALLINT NOT NULL,
  CONSTRAINT deletion_attempt_count_valid
    CHECK (attempt_count BETWEEN 1 AND 5)
);
```

**原子的な予約処理**

1. 認証済みセッションから本人`user_id`を取得し、確認チェックとパスワード入力形式を検証した場合だけ予約を試みる。クライアント由来のUser IDやIPを識別キーにしない。
2. `READ COMMITTED`の**短い独立トランザクション**で、`INSERT ... ON CONFLICT DO NOTHING RETURNING`を使い、本人の行がない場合は`clock_timestamp()`で開始時刻・回数1を記録する。INSERTが成功すれば予約をCOMMITする。
3. 既存行なら**同じトランザクション／接続**で`SELECT ... FOR UPDATE`を実行してからDBの`clock_timestamp()`を取得する。ロック待機前の時刻は使わない。窓の開始から300秒以上経っていれば、`window_started_at`を現在時刻に更新し`attempt_count = 1`へリセットする。300秒未満なら、回数5未満のときだけ1増やす。
4. 窓が有効で回数5なら`RATE_LIMITED`として照合しない。期限切れ窓の更新／カウント増加は原子的に`UPDATE ... RETURNING`する。行消失やDB障害は`RATE_LIMITED`に誤分類しない。INSERT競合後の既存行ロックで行が消失していれば、本人SessionとUser存在を再検証し、安全に限定的再試行または失敗とする。
5. **予約トランザクションのCOMMIT確認後にだけパスワード照合**する。誤パスワード、通信断、後続の退会削除Txロールバックでも試行枠は返還しない。退会DB削除TxはKoyori側の単一Txとする。標準削除は利用しない。

**固定窓の境界**：最初の予約が12:00:00なら、12:05:00より前は同じ窓、12:05:00以降に初めて許可された予約から新しい窓が始まる。窓が期限切れになっても、新しい操作がなければリセット処理は実行されない。JSTの0時や5分刻みには連動しない。**窓の境界付近で短時間に最大10回近く許可され得る**ことは、固定窓のトレードオフ。

**期限切れの保存・清掃**

- 期限切れの判定は毎回の予約時に行う。本人退会時は`ON DELETE CASCADE`で補助行を同一DB Txで削除する。退会後にパスワード照合させない。
- 休眠Userでは期限切れの最終カウンター行が残り得る。MVPは定期ジョブを追加せず、必要時に運用権限で少量ずつ清掃する。**300秒後の物理自動消去を保証しない**。清掃の頻度や最長保持期間は運用設計で扱う。

**運用用の期限切れ行清掃SQL例（未検証）**

```sql
WITH stale AS (
  SELECT r.user_id
  FROM account_deletion_rate_limits AS r
  WHERE r.window_started_at <= clock_timestamp() - INTERVAL '300 seconds'
  ORDER BY r.user_id
  LIMIT 200
  FOR UPDATE OF r SKIP LOCKED
)
DELETE FROM account_deletion_rate_limits AS r
USING stale
WHERE r.user_id = stale.user_id;
```

予約中の行を飛ばす例であり、予約Txの`INSERT`／行ロックとの競合・清掃後の再作成・退会との競合は実DBで検証する。管理者用の清掃HTTPエンドポイントは作らない。

**重点テスト（未実施）**：初回／5回目／6回目、最初の予約から299.999秒・ちょうど300秒、境界直前5回目と直後の新窓、別User・別端末・別IP、6〜20並行要求、予約COMMIT後の認証失敗・通信断、行消失・清掃競合・User退会のCASCADE、`CHECK`で0回・6回を拒否、DB障害で失敗閉鎖。固定窓の境界集中リスクは許容する。SQLとNeon／Drizzleの競合試験は未実施。

**実装・検証状況（2026-11-24）**：mainに補助表・退会専用予約処理は未実装。認証HTTP用の既存`rate_limit`と混同しない。

### 10.2 削除と参照整合性

**削除ごとに残すべき情報が異なります。** 読書記録の削除は本人の一覧と統計から外しますが、送信済みの感想や配信履歴は保持します。一方、アカウント退会では本人に関わる感想・認証情報を削除し、手紙は親子関係を残した匿名の骨格だけにします。

| 操作             | 削除・変更対象                                                                                                                 | 残す情報                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| 読書記録削除     | `ReadingRecord`を削除し、対応する`ProfileBook`も削除。当該ブラウザにある未送信感想の入力退避データを消去                       | `ReceivedLetter`、送信済み`Feedback`、既存`Notification`、公開済み`Letter`と世代関係。別端末の退避データは遠隔削除不可       |
| 公開済み手紙削除 | `Letter`の宛名・本文・投稿者参照を消去し、削除日時を記録して新規配信停止                                                       | **手紙ID、書籍ID、親ID、世代数、削除日時**を非公開の構造データとして保持。既存配信・読書記録・送信済み感想・子孫の手紙も維持 |
| ユーザー退会     | 公開手紙の個人情報を匿名化し、認証・プロフィール・読書記録・配信履歴・本人の送受信感想・本人宛通知・ブロック・日次利用等を削除 | 他ユーザーの読書記録、作成済みの子孫の手紙、匿名化された世代の骨格                                                           |

- **`Feedback.reading_record_id`**：DBには送信済み感想のみ存在する。`(reading_record_id, source_letter_id)`複合FKの**`ON DELETE SET NULL (reading_record_id)`**で読書記録の参照だけNULLにする。感想・`source_letter_id`は維持する。ブラウザの未送信入力消去はDBトランザクション外でクライアントが成功後に行う。
- **`ProfileBook.reading_record_id`**：読書記録削除時は `ON DELETE CASCADE`（確定）。逆方向（名刺解除→読書記録削除）は行わない。
- **`ReadingRecord.source_letter_id`・`ReceivedLetter.letter_id`**：公開済みLetterの骨格を残すため、手紙削除では参照先が失われない。
- **`Notification.recipient_user_id`**：User削除時はCASCADEで本人宛の通知を削除。**`actor_user_id`** は発生元が退会した場合にSET NULLで他人宛通知を維持（確定）。ユーザー名・画像・プロフィールリンクは残さず、元Feedbackが削除された場合は詳細リンクを無効化する。
- **`Block.blocker_user_id`・`Block.blocked_user_id`**：どちらかのユーザーが削除された場合にCASCADEでブロック関係を削除（確定）。
- **`Letter.author_user_id`**：退会・手紙削除前に投稿者参照と本文等を消去する。`ON DELETE SET NULL`だけでは本文削除を保証できないため、退会処理に明示的な消去手順が必要。
- **`Letter.book_id`の保持**：公開済み手紙の削除後も `book_id` を保持し、非公開の構造データとして扱う。書籍を参照中は物理削除して外部キーを破壊しない。削除済みLetterの書籍ID・本文・投稿者情報を通常の手紙表示APIから返さない。
- **退会トランザクション**：本人確認後、User行ロック→本人のLetter個人情報消去→本人に紐づく非FK認証トークンを削除→**User行の物理削除を同一DBトランザクションで行い、Better AuthのAccount／Session・業務従属行はFKのCASCADE等で削除する**。FKを持たない本人の認証トークン等は同Tx内で明示的に処理する。**`user.onboarding_status`が`step1`・`step2`・`completed`のいずれでも、再認証を通った本人の退会を許可する**。初期設定Actionと退会は本人User行を共通の同期点とし、競合時はロック後に現在のUser・進捗を再検証して、退会したUserに新規の初期設定データを残さない。**退会専用の固定窓カウンター`account_deletion_rate_limits`はUser FKの`ON DELETE CASCADE`で一緒に削除する。固定窓の開始時刻と予約回数（最大5回）を保持し、予約は本人カウンターの同時更新を防ぐ短い別TxでCOMMITする。業務削除のロールバックで予約を巻き戻さない**。その他のCASCADE/SET NULLも併用する。削除順序は実際のFK構成を見て確定する。Better Auth標準`deleteUser`＋フック方式は採用せず、サーバー専用`verifyPassword`とKoyoriの単一Drizzle Txを使う（[09_アカウント退会](api/09-account-deletion.md)第17.17節）。パスワード変更・Session失効との競合および実DBでの連鎖削除を検証する。
- **R2画像の削除**：DB内のUser削除・`user.image`変更とR2オブジェクト削除は単一DBトランザクションにできない。DBコミット確認後、R2削除成功後に対象URLのCDNパージを行う。失敗時の再実行・残存対象の安全な保全は[02_基本設計](architecture.md)第9.4節に従い公開前に検証する。

### 10.3 User削除を起点とする連鎖削除

![退会時の参照整合性](../assets/03-09-account-deletion-integrity.svg)

**KoyoriのDB削除トランザクション**では、認証済み本人のUser行を`FOR UPDATE`で最初にロックし、認証SessionとCredential Accountの現行状態を再確認する。認証情報がパスワード照合直前のスナップショットと不一致なら全てロールバックする。匿名化対象Letterを更新し、User FKを持たない本人の認証情報（パスワード再設定用`verification`等）を固定版の保存形式に従って削除した後、**User行を1件削除する**。全更新を同一`db.transaction(async tx => ...)`内に置く。

**FKの方針**：

| 対象                                                              | User退会時の処理                                      | 現行の根拠                                        |
| ----------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------- |
| `account`・`session`                                              | User FK CASCADEで削除                                 | mainの生成SQLで確認済み（実DBは別途確認）         |
| `verification`                                                    | 本人所属が確認できる非FKトークンを同一Txで明示削除    | mainでUser FKなしを確認。対象形式・清掃は実装検証 |
| `rate_limit`                                                      | User FKなし。認証HTTP制限用であり退会専用表ではない   | mainの生成SQLで確認済み。運用清掃は別途扱う       |
| `ReadingRecord`・`DeliveryBatch`・`ReceivedLetter`・`ProfileBook` | 本人の行を削除。複合FKを含む削除順序を検証            | 設計段階、第4・6・8章                             |
| `Feedback`                                                        | 送信者または受信者が本人なら削除                      | 両User FK CASCADE、第7.1節                        |
| `Notification`                                                    | 本人宛てを削除。本人発生の他人宛てはactor参照をNULL化 | 第7.2節                                           |
| `Block`・`DailyUsage`・`account_deletion_rate_limits`             | 本人に属する行をCASCADE削除                           | 第9章・第10.1節                                   |
| `book_api_rate_limits`                                            | 本人の書籍API共通カウンターをCASCADE削除              | 第4.4節                                           |
| `Letter`                                                          | User削除に先行して匿名化。世代骨格・Book参照を維持    | 第5章、ADR-009                                    |
| `Book`                                                            | 維持                                                  | 書籍は共有データ、第4.1節                         |

- Better Auth 1.7.26の定義では`session.userId`／`account.userId`のUser参照は`ON DELETE CASCADE`。採用版から生成したDrizzleスキーマと**実際のPostgreSQL FK**でこの動作を必ず検証する。認証情報の物理テーブルをKoyori独自スキーマ名で推測しない。mainの`src/db/auth-schema.ts`と`drizzle/0001_blue_skrulls.sql`でAccount／Sessionの`user_id` CASCADE、verification／rate_limitにUser FKがないことを照合済み。
- Koyori固有の`Feedback`両User参照・`Notification`受信者・`ReadingRecord`・`ReceivedLetter`・`DeliveryBatch`・`ProfileBook`・`Block`・`DailyUsage`等は既存の参照設計に従って削除／NULL化する。**他人の読書記録・残すべき通知・世代骨格は削除しない**。実DBのFK欠落があれば本番採用不可とする。
- `Letter`はUser削除に先行して`deleted_at`を設定し、`author_user_id`・`addressee`・`body`・`published_at`・`delivery_suspended_at`をNULL化。親子関係を示す`id`・`book_id`・`parent_letter_id`・`generation`等は保持。FKの`SET NULL`だけでは手紙本文が残るため不可。
- `verification`はUser FKを前提としない。Better Auth 1.7.26のパスワード再設定トークンが`identifier = reset-password:<token>`、`value = user.id`を用いることはソースから確認済み。本人に紐づくその他の認証トークン形式を監査し、**誤って他人のtokenを削除しない条件**で同Tx内の明示的清掃を行う。対応範囲は実装試験で確定する。
- 退会試行制限用`account_deletion_rate_limits.user_id`の`ON DELETE CASCADE`および既に確定した**300秒固定窓最大5回**は変更しない。予約Txは削除Txから独立して先にCOMMITする。

**退会時の複合FK削除順序（実装前の確定・検証事項）**：ReadingRecordがReceivedLetterを参照し、ReceivedLetterがDeliveryBatchを参照する。通常操作で履歴を消してはならない一方、退会では本人の3種類のデータをすべて消す必要がある。具体的な`ON DELETE`指定は未確定部分を残している。候補はUser FK／受信組のFKにCASCADEを用い、本人のReadingRecordを先に整理してから本人の配信履歴・受信組を削除する順序（すべて単一Tx内）。複合FKを無効化したり他人の履歴・読書記録を削除したりしない。直接CASCADEのみで成立するか、明示削除が必要かは生成DDLと実PostgreSQLで確認する。`RESTRICT`と`NO ACTION`の検査時点の違いも考慮する。Letterの作者FKは匿名化を必須とする非CASCADE方針を維持し、具体指定は実装前に決定する。採用済みのFeedback列指定SET NULL、ProfileBook CASCADE、通知CASCADE／SET NULLは変更しない。

**セッション失効の前提**：DB Sessionを使用し、`session.cookieCache.enabled: false`を明示する。標準`deleteUser`を無効化し、標準削除HTTP経路とトークンコールバックを遮断する。mainの`src/lib/auth.ts`ではパスワード再設定時のSession失効設定は確認済みだが、退会向けCookieキャッシュ・標準削除無効化の明示設定と迂回防止の検証は未確認。COMMIT結果が不明なら退会成功と断定しない。ハッシュ照合はUser等をロックした削除Txの外で実施する。

**外部副作用**：User画像の旧R2オブジェクトキーとURLはDB削除前に安全に回収し、DB COMMIT後に削除・CDNパージする。Cookieの削除はクライアント整備であり、DB Session削除の代わりにしない。画像削除失敗時の復旧可能性は公開前の運用検証事項とする。

**未実装の必須検証**：PostgreSQL`pg_constraint`とDrizzle生成スキーマで全FK削除動作を照合、途中例外によるLetter／User／Account／Sessionの一括ロールバック、認証Sessionとハッシュ更新の競合、別端末の即時失効、親子Letter保持、`verification`本人清掃、二重退会・他業務と競合、R2失敗時のDB結果を確認。採用方針の決定は実DBでの保証完了を意味しない。

**実装・検証状況（2026-11-24）**：認証管理スキーマ・生成SQLの存在を確認したが、退会C案の一括削除・実DBの原子性・全端末の失効・画像後処理は未実装／未検証。一般公開前の必須検証とする。

設計判断：[005_アカウント退会方式](../adr/0005-account-deletion.md)。

---

## 11. トランザクション・排他制御

### 11.1 操作別トランザクション

![トランザクション・排他制御](../assets/03-10-database-locking.svg)

**同時実行制御の要点**

| 操作                     | 最初の重要なロック・制御                                                                     | まとめて確定するもの                                               |
| ------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 公開                     | 読了済み`ReadingRecord`を`FOR UPDATE`                                                        | `DailyUsage`加算＋`Letter`公開                                     |
| 受信・開封・選択・交換   | 受信者の`User`行を`FOR UPDATE`                                                               | 受信状態、必要な新規履歴と通知                                     |
| 配信候補の採用           | 候補`Letter`を`FOR SHARE`                                                                    | 削除・配信停止との競合回避                                         |
| 感想送信                 | 送受信者UserをID昇順で`FOR NO KEY UPDATE` → `ReadingRecord FOR UPDATE` → `Letter FOR UPDATE` | `Feedback`＋通知条件を満たす場合の`Notification`                   |
| 名刺追加・解除・並び替え | 本人`User`を最初にFOR UPDATE、所有・読了・上限・集合一致を操作に応じて検証                   | 欠番がある追加・解除・並び替えは全件DELETE＋再INSERT。追加は末尾へ |
| 読書記録削除             | 本人`User`を最初にFOR UPDATE→対象ReadingRecordロック・本人所有再検証                         | ReadingRecord削除・名刺CASCADE・感想参照のみNULL化                 |
| 読了本一括登録           | 本人User `FOR UPDATE` → 進捗・対象書籍の既登録を再確認 → Volume ID昇順でBook INSERT          | ReadingRecord一括INSERT。STEP 1は進捗更新も同じTx                  |
| 通常読了                 | 本人User `FOR NO KEY UPDATE` → ReadingRecordロック                                           | 読了更新＋条件を満たす場合の通知                                   |
| ブロック登録・解除       | ブロック者User `FOR NO KEY UPDATE`                                                           | Block INSERT／DELETE                                               |
| STEP 2保存               | 本人User `FOR UPDATE` → 現行進捗・読了資格・順序の確認                                       | 名刺の一括保存＋進捗更新                                           |
| 手紙削除                 | 対象Letter `FOR UPDATE` → 本人所有・未削除の再検証                                           | 内容消去・世代骨格保持                                             |
| 退会再認証枠予約         | 専用表INSERT競合時は本人カウンター行 `FOR UPDATE`                                            | 固定窓の試行枠予約を独立Txで確定                                   |
| 退会                     | 再認証後の独立削除Txで本人User `FOR UPDATE` → Session・Credential Accountロック              | 本人のDBデータ削除・手紙の匿名化（実DB原子性未検証）               |

個別APIで確定したロック順序を守り、トランザクションを短く保つ。対象のUser・所有権・業務状態は必要なロック取得後の最新状態で再検証する。外部API・R2・メール・パスワードハッシュ照合はロック保持中に実行しない。通信結果不明時に無条件で再実行するのではなく、DBの確定状態を確認する方針です。

| 操作                               | 原子的に扱う主な処理                                                                                                                 | 補足                                                                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 手紙公開                           | `finished`読書記録・重複・日次枠を検証し、親ID・世代数確定、公開済みLetterのINSERT、DailyUsage公開数加算                             | **下書きからの状態更新ではない**。全処理を同一トランザクションとし、同時公開でも3通を超えない。削除後も枠は回復しない                     |
| 受信組開始・初回配信               | JST当日の新組開始資格、前組の未選択の有無、候補抽出、新`DeliveryBatch`と最大3件の`ReceivedLetter`を整合的に登録する                  | 1日に最大1組。候補0件なら開始しない。物理テーブルは確定済み。User行を起点とする排他方針は確定。具体SQL・再試行は実DBで検証                |
| 「読んでみる」                     | 配信状態確定、必要ならReadingRecord作成／既存の推薦元なし`want_to_read`への紐づけ、Notification作成                                  | 既存の別推薦元を上書きしない。既に`finished`なら拒否。二重選択・二重通知を防ぐ                                                            |
| 「見送る」                         | 選択を`declined`で確定。任意読了登録OFFは記録変更なし、ONはBR-46に従い新規finishedまたは既存want_to_read更新、既存finishedは変更なし | 通知なし・補充なし。記録更新と選択は同一Tx                                                                                                |
| 削除・管理者停止中の手紙の手動交換 | 対象Letter削除済みまたは管理者停止中・未選択・最新受信組の現行スロットで交換資格ありを検証し、同一スロットへ別の手紙を配信           | 成功時のみ対応する`deletion_replacement`／`moderation_replacement`履歴を追加。業務上の回数上限なし。次の受信組の開始との競合を防ぐ        |
| 読了登録                           | ReadingRecordを`finished`へ変更、必要な通知追加                                                                                      | 既に送信済みのイベントは重複発行しない                                                                                                    |
| 感想送信                           | 読了・推薦元・相手・ブロック・未送信状態を検証し、FeedbackのINSERTと通知条件を満たす場合のNotification作成                           | **下書きの状態更新ではない**。`UNIQUE (reading_record_id)`で重複拒否し、推薦元一致は複合FKで保証。1読書記録につき1回・原子的に処理する    |
| 読書記録削除                       | ReadingRecord削除、名刺CASCADE、感想のreading_record_idのみNULL化                                                                    | 既存の感想・通知・配信履歴・世代は保持。通知行は更新しない                                                                                |
| 通常の書籍検索                     | 未登録本のReadingRecordを`finished`で一括INSERT                                                                                      | 既存の`want_to_read`／`finished`は変更せず、1冊でも失敗した場合は全件ロールバック。進捗は変更しない                                       |
| オンボーディング STEP 1            | 読了記録の一括登録成功と`user.onboarding_status = step2`への更新                                                                     | 進捗が`step1`であること、認証本人とGoogle Volume IDを検証し、1冊でも失敗したら書籍登録も進捗更新も全件ロールバック                        |
| オンボーディング STEP 2            | 1〜10冊のProfileBook一括保存と`user.onboarding_status = completed`への更新                                                           | 本人のfinished記録と選択順を検証。スキップ時は進捗だけを更新                                                                              |
| 退会                               | DB上の個人データ削除と公開手紙の匿名化                                                                                               | 本人宛通知・本人に関係するBlockはCASCADE削除。発生元だけが退会した他人宛通知はactor参照だけSET NULLにする。外部R2削除は別途失敗対策が必要 |

**同時実行制御（2026-11-21追加確定）**：新組作成・既存組の開封／選択／交換は、**受信者User行の`FOR UPDATE`を最初にロック**してから状態を再検証し、候補Letterには`FOR SHARE`を使用する。この既存順序は維持。**候補作者Userへの追加の明示的な排他ロックは不要**（[08_ブロック](api/08-blocking.md)第16.10節）。**Block関連の新規成立制御は同第16.9節に従う**：ブロック変更の同期点は**ブロック者Userの`FOR NO KEY UPDATE`**。感想は**送信者・宛先UserをID昇順に先行ロック→ReadingRecord→Letter**（RRとLetterの相対順は維持）へ拡張。通常読了の通知生成は**本人User→ReadingRecord**の順でBlockを再検証。公開は`finished`のReadingRecordをロックする既存方針を維持。ADR-015により読書記録削除と名刺更新は本人Userの`FOR UPDATE`を先行取得する。公開のReadingRecordロック後のUser FK参照と、削除・退会のUser先行ロックとの循環は実装前に確認する。日次公開枠とLetter INSERT、感想と必要な通知、退会処理は各トランザクションで原子的に扱う。**User以外も含めたデッドロック・再試行回数・分離レベル・Better Auth退会の整合性は実DBで要検証**。

**冪等性の範囲**：MVPでリクエストIDカラムを追加せず、現在の業務状態とUNIQUE／CHECKで重複確定を防ぐ。通信結果が不明な場合はDBの確定状態を照会して再操作可否を判断する。**完全なリクエスト単位のexactly-once保証とは区別する**。

**障害処理の境界**：DBがTxの中断を確定した場合（例：デッドロック）と、通信断でCOMMIT結果が不明な場合を区別する。中断が確認でき、安全に再試行可能な処理のみ、トランザクション全体を回数制限付きで再試行する。COMMIT結果不明では現在の状態を再照会し、盲目的な再送・成功断定をしない。再試行回数・待機時間・lock_timeout等の具体値は実DB検証後に決める。

### 11.2 Blockと業務操作の同期

**同期手段**：新テーブルやアドバイザリーロックを追加せず、ブロック者User行を`FOR NO KEY UPDATE`で保護する。同じUser行へのブロック変更と新規業務操作が競合するときは、トランザクション内の**ロック取得後に別SQL文で最新Blockを再確認**する。`FOR NO KEY UPDATE`同士は競合し、FK参照に用いる`FOR KEY SHARE`とは競合しない（[PostgreSQL公式](https://www.postgresql.org/docs/18/explicit-locking.html#LOCKING-ROWS)）。

| 処理                 | ロックと再検証の順序                                                                                                                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Block登録            | **ブロック者User `FOR NO KEY UPDATE` → 対象User存在確認 → INSERT**。対象Userの排他ロックは必須にしない。複合PK/FKと本人・重複条件を検証                                                                                                     |
| Block解除            | **ブロック者User `FOR NO KEY UPDATE` → DELETE**。対象User不在でも0行DELETEを成功扱い                                                                                                                                                        |
| 新組・補償交換の配信 | **受信者User `FOR UPDATE`（既存どおり最初）→候補Letter `FOR SHARE`→受信者による作者Block・候補Letterの公開状態／作者を再確認→新配信のINSERT**。**候補作者Userへの明示的な追加排他ロックなし**（[08_ブロック](api/08-blocking.md)第16.10節） |
| 感想送信             | **本人の読書記録／推薦元Letterを非ロックで予備照会→送受信者Userを文字列ID昇順に`FOR NO KEY UPDATE`→ReadingRecord `FOR UPDATE`→Letter `FOR UPDATE`→最新Block・送信資格確認→Feedback／通知INSERT**                                            |
| 読了時の通知生成     | **本人User `FOR NO KEY UPDATE`→ReadingRecordロック→本人から通知先へのBlock再確認→必要な通知INSERT**                                                                                                                                         |

**送信先の特定**：感想送信の予備照会から取り出す宛先は確定値ではない。User行をロックした後でReadingRecord・Letterの所有者、推薦元、在籍・未削除、読了状態、未送信を再確認し、予備照会と矛盾すれば古い宛先へ送らず安全に失敗またはトランザクション全体の限定的再試行を行う。クライアントに宛先User IDを決めさせない。

**順序制約**：複数User行を同時にロックする必要がある場合は、IDを**文字列昇順にソートし各行を別SQLで順次取得**する。User行を先に取得することにより、感想送信では**従来のReadingRecord→Letterの相対順を残しつつ全体順序を拡張**する。受信の`User FOR UPDATE`を`FOR NO KEY UPDATE`へ勝手に弱めない。**受信時の候補作者Userへの追加排他ロックは採用しない**。Blockが存在しない状態の排他制御を`SELECT Block FOR UPDATE`だけに依存しない。

**可視性と失敗処理**：原則`READ COMMITTED`で、Userロック待機後の**新しいSQL文**で現行Blockを読み直す。分離レベル変更時のスナップショット、FKの鍵共有ロック、User退会・Letter削除・ReadingRecord更新とのロック循環を実DBでテストする。デッドロック・タイムアウト時は中途半端な配信／感想／通知を残さずロールバックし、必要に応じ限定的にトランザクション全体を再試行する。**ロック設計だけであらゆるデッドロック不在を保証したものではない**。

**変更範囲**：`Block`テーブルの3列、複合PK・FK・CHECK、既存の配信・感想・通知ルールは維持。新しいDBオブジェクトは不要。実装手順とテストは[06_感想・通知](api/06-feedback-notifications.md)第4.6節、[05_受信・配信](api/05-receiving-delivery.md)第8.3〜8.6節、[03_書籍検索・読書記録](api/03-books-reading-records.md)第9.4節、[08_ブロック](api/08-blocking.md)第16.9〜16.11節を参照。

**配信候補作者Userへの排他ロックの扱い**

- 配信のBlock制限は**受信者が作者をブロックしているか**で決まり、その変更は**受信者（ブロック者）User行の共通ロック**で同期する。作者User行まで明示的に`FOR NO KEY UPDATE`／`FOR UPDATE`する必要はない。
- 候補Letterは従来どおり`FOR SHARE`で保護し、未削除・非停止・作者参照あり・既存候補資格を**ReceivedLetter INSERT直前**に再検証する。
- 作者退会時のLetter匿名化、削除、停止と並行する場合は**既存のLetter行ロック・User FK・退会処理の原子性**で整合する設計として、実DBで競合を検証する。**作者が既に退会し、公開手紙として有効でない候補を新規配信しない**。
- FKが内部的に作者Userの`FOR KEY SHARE`等を取得する場合はある。本決定は**アプリケーションによる追加の排他Userロックを不要とする**もので、内部のFKロックを無効化する意味ではない。
- 受信者Userロックを最初に取得する既存方針を維持し、作者Userの追加排他ロックによる取得順逆転を回避する。新規DB列・索引は不要。作者退会と配信が競合したときのデッドロック、待機、ロールバック、再試行は実DB検証事項とする。

設計判断：[008_排他制御と冪等性の実現方式](../adr/0008-locking-and-idempotency.md)。

感想開封・通知既読化は受取人本人User行 `FOR NO KEY UPDATE` を先に取得し、本人行が消失していれば終了する。原則 `READ COMMITTED` の同じTx・同じ接続の別SQLで、最新Block・対象の所有権・存在と状態を確認する。非表示なら本文も成功結果も返さず、日時を更新しない。表示可能なら初回日時のみ条件付きで設定し、再操作は既存日時を保持する。許可済みの結果はCOMMIT成功後に返し、ロック中に外部APIを呼ばない。単なる読取には一律にロックを課さない。Block／更新の両コミット順、退会・暗黙FKロック・デッドロック・タイムアウトを実PostgreSQLで検証する（未実施）。

### 11.3 DB接続と行ロックの境界

**採用構成**：`pg`の`Pool`をNode.js Runtimeで共有し、`drizzle-orm/node-postgres`の`db.transaction(async tx => {...})`で複数のSQL文を**同一コネクション・同一PostgreSQLトランザクション**に閉じ込める。Koyoriの本番はNeonの**Pooled connection string（PgBouncer transaction pooling）**、ローカル／結合テストはDocker Compose PostgreSQLの通常の接続文字列を用いる（[02_基本設計](architecture.md)第6.1節）。

- **試行枠予約**：専用表へ初回なら`INSERT ... ON CONFLICT DO NOTHING RETURNING`、既存行なら`SELECT ... FOR UPDATE`→ロック取得後のDB時刻取得→固定窓カウンター`UPDATE`→COMMITを**同じ`tx`**で実行する。第10.1節の固定窓定義と[09_アカウント退会](api/09-account-deletion.md)第17.13〜17.15節を正本とする。`pg.Pool.query`や外側の`db.execute`を混ぜて別接続に逃がしてはならない。すべてのDB操作を同一`tx`へ渡す。
- **トランザクションプール**：NeonのPgBouncerはCOMMITでサーバー接続を再利用するため、**Tx内の行ロックと`SET LOCAL`だけを前提**とする。COMMIT後のセッション状態、`SET`、セッション単位アドバイザリロック、コネクション固定を利用した設計は禁止する。`SET LOCAL lock_timeout`等を使う場合は、同じTx内の設定として適用し、値は負荷・結合試験後に決める。
- **接続数・待機**：Vercelのインスタンスごとに`pg.Pool`を再利用する。現行mainの`src/db/client.ts`は`max: 5`、`idleTimeoutMillis: 10_000`、`connectionTimeoutMillis: 5_000`。本番の最終値は未確定であり、複数インスタンス・Neon pooled URLの接続上限・タイムアウト・異常時の接続再取得を負荷試験で確認する。
- **ローカルと本番の差**：Docker Compose PostgreSQLはNeon PgBouncerを通らないため、**本番Neonのプール経由でも別途ロック・コミット試験が必要**。開発環境の成功だけでVercel経由の成功と断定しない。
- **マイグレーション**：Drizzle Kitでは本番ランタイム用pooled URLから独立した**管理者用の直接接続URLを使用する設計**（ADR-003）。現行の`drizzle.cloud.config.ts`は対象環境別の`DATABASE_DIRECT_URL`を読み込み、資格情報から独立した許可ホスト設定で照合する。PR #48の検証記録では、Preview／Productionの管理用Directとアプリ用Pooledの接続先・ロールの分離、Neonの正常系のTLS、対象別の移行適用を確認した。実NeonのTLS異常系と実通信でのチャネルバインディングは未検証。ランタイム用の接続情報はサーバー側の環境変数に置く。設定・適用手順は[運用手順](../development/operations.md#5-dbマイグレーション)を参照する。[PR #48](https://github.com/konyee11/koyori/pull/48)
- **退会のTx境界**：Better Auth標準`deleteUser`は使わず、Koyoriの単一TxでUser削除し、Account／Sessionなどの連鎖削除を実DBのFKで保証する。[09_アカウント退会](api/09-account-deletion.md)第17.17節を正本とし、FK制約、全行のロールバック、認証／再設定競合、全Session失効を実DBで検証する。

**最低限の実DBゲート**：①NeonとDockerで`db.transaction()`と故意の例外でROLLBACK、②2接続以上で`FOR UPDATE`が待機・直列化すること、③退会試行6〜20並列で許可が5件以下、④User FKのCASCADEとセッション削除・画像削除の境界、⑤接続断とCOMMITの成否不明時の安全処理。**設計確定であって実装・動作確認ではない**。

設計判断：[003_データベース接続方式](../adr/0003-database-connections.md)。

---

## 12. 検索・集計設計

### 12.1 検索用インデックス

採用済みの業務検索用索引は次のとおり。実装・実DB適用は各テーブルの検証状況を参照する。

| 対象           | 採用済みの検索用索引                   | 目的                   |
| -------------- | -------------------------------------- | ---------------------- |
| DeliveryBatch  | `(user_id, started_at DESC)`           | 本人の最新受信組       |
| ReceivedLetter | `(batch_id, slot_number, id DESC)`     | 各スロットの現在の封筒 |
| Notification   | `(recipient_user_id, created_at DESC)` | 本人宛通知の新着順検索 |

PK・UNIQUE・部分UNIQUE・式UNIQUEに伴う索引とは区別する。ReadingRecord等の索引は第4章、認証索引は第3章を参照。通知の一覧順は`created_at DESC, id DESC`で確定済みだが、idまで含める索引への改訂は性能検証後に判断する。PostgreSQLはFKの参照元側の索引を自動生成しないため、削除・参照・集計の実行計画も確認する。追加索引候補は`letters(parent_letter_id)`・`reading_records(source_letter_id)`（既存の採用済み索引との重複を避ける）。削除済みの親子関係も探索するため未削除行のみに絞る部分索引では代用しない。具体SQLと`EXPLAIN (ANALYZE, BUFFERS)`で追加要否を決める。

### 12.2 統計と推薦の世代

![推薦連鎖の集計構造](../assets/03-11-recommendation-statistics.svg)

- `Letter.parent_letter_id` と `generation` は**初回公開時に確定して保存**する。親IDのNULLは第1世代。
- **BR-47**：「直接の次世代の手紙数」は`SELECT COUNT(*) FROM letters WHERE parent_letter_id = 対象Letter.id`で数える。`deleted_at IS NULL`を条件に入れず、削除済みの直接子Letterも数える。子の削除によって数は減らず、孫以下は直接子の件数に含まれない。削除済みの作者・宛名・本文等は公開しない。
- 削除された親Letterの骨格は残し、子・孫の世代数を変更しない。
- 削除済みLetterも `book_id` を保持するため、世代の親子関係に加えて、同じ書籍に属することを内部で検証できる。これは書籍単位の統計機能をMVPへ追加する決定ではない。
- 直接の読者数・読了者数は **現在存在する `ReadingRecord`** の`source_letter_id`と`status`を使って集計する。
- **画面設計で確定した6つ目の統計「直接の読んでみる状態の人数」**は、`source_letter_id`が対象Letterで`status = 'want_to_read'`の現存記録数とする。直接の読者数はこの人数と`status = 'finished'`の直接読了者数の和。新規カラム・新規テーブルは不要で、書籍・手紙の関係は変更しない。
- 推薦の連鎖全体は対象自身と全子孫をたどり、現存するReadingRecordの件数と最大世代数を算出する。再帰CTEの概念SQLは[04_手紙・推薦連鎖](api/04-letters-recommendation-chain.md)第13.5節に存在する。具体SQL・実行計画は未検証。
- 「見送る」の任意読了登録で**新規作成**した記録は推薦元NULLで、今回受信した手紙の読者数・読了者数に加算しない。既存want_to_readを更新した場合は元の推薦元を維持し、その元の推薦元の読了者数に反映する。

**確定した6指標**（要件定義第12章、API第13.2節）

| 指標                 | 集計対象                                                            |
| -------------------- | ------------------------------------------------------------------- |
| 直接の読者数         | 対象Letterを推薦元とする現存ReadingRecord数                         |
| 直接の読んでみる人数 | 上記のうちwant_to_read                                              |
| 直接の読了者数       | 上記のうちfinished                                                  |
| 直接の次世代の手紙数 | 対象を親とする直下のLetter数（削除済みも含む）                      |
| 連鎖全体の読者数     | 対象自身＋全子孫を推薦元とする現存ReadingRecord数                   |
| 最大到達世代数       | 対象自身＋全子孫のgeneration最大値。子孫0でも対象自身の絶対世代番号 |

**認可とSQL方針**：作者本人の未削除Letterを起点に限定し、認証・所有条件を集計の入口／クエリで検証する。対象外は正当な0人と区別してNOT_FOUNDとする。詳細は6指標・直接読者一覧、手紙一覧は直接読者数・want_to_read件数・finished件数の3指標のみ。子孫の個人情報や削除済み手紙の構造データ・本文は公開しない。状態別COUNTはFILTER、連鎖は再帰CTE（UNIONで重複除外）、集計は現存レコード数を基準とする。手紙一覧の3指標には連鎖の再帰探索は不要であり、詳細の連鎖集計は詳細画面でのみ行う。COUNTのbigintを安全に型変換し、入力はパラメータバインドする。複数カードの集計は一括取得しN+1を避ける。新しい集計テーブル・永続化カウンター・定期集計ジョブ・マテリアライズドビューはMVPに導入しない。

**検証**：0人、状態別合計、BR-46/47、削除済み中間親をたどる連鎖、子孫なしの第3世代、他人のID・削除済み起点、異常循環、深い連鎖・多数分岐、一覧と詳細の整合、クエリ数・実行計画を確認する。直接読者プレビューは最大6人、ダイアログは受信新着順で初回・追加各最大10人（04F確定）。現存ReadingRecordと対応するReceivedLetterを既存の複合FKで結合する。配信日時降順・配信履歴ID降順を安定順序の実装案とし、受信組内の最大IDによる現行履歴判定は変更しない。スキーマ追加は不要。内部ページング・索引は実装時に検証する。詳細は[04_手紙・推薦連鎖](api/04-letters-recommendation-chain.md)第13章。

---

## 13. マイグレーション・検証

### 13.1 実装と検証の進め方

- 実装計画・Issue単位で必要なテーブル・制約を作る。全テーブルの先行完成を強制しない。Drizzleスキーマと生成SQLを照合し、適用前に破壊的変更・既存データの影響を確認する。
- Better Auth固定版の認証スキーマは生成定義と実際のPostgreSQLを照合する。独自列・CHECK・FKを保持する。ORMの型定義や生成成功だけでDB制約の存在を保証しない。
- PostgreSQLの実DB結合テストで正常系・制約違反・削除動作・意図的例外時のROLLBACK・別接続の競合を検証する。認可・E2Eと外部連携は別途検証する。
- Feedbackの列指定`ON DELETE SET NULL (reading_record_id)`は手書きSQLマイグレーションに含める。Drizzleの通常のSET NULLで代用せず、スキーマ再生成や後続マイグレーションで失われないか実DBの制約定義を確認する。
- ReadingRecordの必須複合FK2本は参照先Letter・ReceivedLetterの実装時に追加・実DB検証する。それまでは推薦元非NULLを書き込む処理を実装・公開しない（Issue #16）。設計から削除したものではない。
- ローカル／専用テスト／Preview／ProductionのDBと秘密情報を分離する。管理者用直接接続、バックアップ・復旧、失敗時対応を確認してから本番適用する。環境別適用・復旧試験は公開前の品質ゲート。

### 13.2 現行実装との対応（2026-11-24）

GitHub mainのコード・SQL・Issueを照合した時点の状態。ローカルの未Push変更はmainの実装済みと数えない。

| 対象                                                                                          | mainの確認状況                                                                                                                                                           | 検証・残作業                                                                                                 |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| User・認証管理表                                                                              | `src/db/auth-schema.ts`、`drizzle/0001_blue_skrulls.sql`あり。Account・SessionのUser FK CASCADEを確認                                                                    | 実DBの認証・トークン・全Session失効・退会は別検証                                                            |
| Book                                                                                          | `src/db/schema.ts`、3列・UNIQUE・空白拒否CHECKあり                                                                                                                       | 外部書誌取得と実DB適用の証拠を個別PRで確認                                                                   |
| ReadingRecord                                                                                 | [Issue #16](https://github.com/konyee11/koyori/issues/16) 完了。[PR #22](https://github.com/konyee11/koyori/pull/22)でスキーマ・マイグレーション・結合テストをmainに反映 | 推薦元の必須複合FK2本は[Issue #21](https://github.com/konyee11/koyori/issues/21)で追加・検証する             |
| Letter・DeliveryBatch・ReceivedLetter・Feedback・Notification・ProfileBook・Block・DailyUsage | mainの業務schemaに未収載                                                                                                                                                 | 機能別実装・マイグレーション・実DB検証                                                                       |
| 退会補助表                                                                                    | mainに未収載                                                                                                                                                             | 固定窓・退会C案の実装と検証                                                                                  |
| DB接続                                                                                        | `src/db/client.ts`にpg.Pool・node-postgres構成あり                                                                                                                       | Neon経由の接続・Tx・競合・Pool設定調整                                                                       |
| Drizzle Kit                                                                                   | `drizzle.config.ts`は.env.localのDATABASE_URL、schema/auth-schema、出力drizzleを指定                                                                                     | 本番管理用直接接続・適用と復旧の検証                                                                         |
| 実DB結合テスト                                                                                | `pnpm test:integration`、`vitest.integration.config.mts`、`tests/integration/onboarding-skip.test.ts`あり                                                                | localhost等のkoyori設定からkoyori_testへ限定。STEP 1スキップの報告はPR #12/#13。追加の業務制約・競合は未検証 |

mainのマイグレーションは`drizzle/0000_groovy_starhawk.sql`・`0001_blue_skrulls.sql`とmetaを確認。実際に適用されたDBの制約・行ロック・テスト成功まではファイルの存在だけで断定しない。

### 13.3 検証証拠と一般公開の判定

機能Issue・PRで対象環境、実施日、検証対象、結果、証拠リンク、未検証事項を記録する。実DB結合テスト・E2E・CIは別々に記録する。一般公開の判定は[品質判定Issue #10](https://github.com/konyee11/koyori/issues/10)（オープン、判定未実施）と[06_実装計画](../roadmap.md)に従う。PRマージやCI成功を実DB・本番検証の代替にしない。必須項目未検証なら公開を延期する。

---

## 14. 未決定事項・検証待ち

### 14.1 実装時に具体化する項目

| 領域             | 未決定・具体化対象                                                                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 物理設計         | 第6・8・9章で未確定としたDEFAULT・採番方式・物理名・整数型等、ReadingRecord・DeliveryBatch・ReceivedLetter等の未明記のFK削除動作と退会削除順序（第10.3節）。確定済み列・制約は維持 |
| DBアクセス       | 詳細SQL、必要な追加索引と実行計画、本人の手紙一覧・直接読者一覧のページング内部方式・安定順序、通知カーソルの具体エンコード                                                        |
| 同時実行         | 全業務を含むロック循環・再試行可否と上限・タイムアウト。確定済み個別ロック順は無断変更しない                                                                                       |
| 入力             | 文字数・Unicode空白判定のUI/ZodとDBの一致                                                                                                                                          |
| 配信・管理者運用 | 補償交換APIレート制限値、停止解除時の表示・交換資格、権限と操作記録                                                                                                                |

### 14.2 一般公開前に具体化・確認する運用項目

| 領域         | 残る判断                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------- |
| DB・配備     | NeonのPool設定、管理者用直接接続・権限・TLS、環境別マイグレーション、バックアップ保持・復旧 |
| 保持・清掃   | 通知の保持期間、退会試行カウンターの清掃・保持期間                                          |
| 外部サービス | Google Booksの利用条件・キャッシュ条件、R2・CDN後処理失敗対象の安全な管理と再実行           |

業務仕様の未決定事項は[01_要件定義](../requirements.md)第19章、基本設計の運用論点は[02_基本設計](architecture.md)第14章が正本。

### 14.3 確定済み・実装／検証待ち

| 領域           | 重点検証（詳細は各章）                                                                                               |
| -------------- | -------------------------------------------------------------------------------------------------------------------- |
| 認証・User     | 実DBのFK/CHECK、進捗・本人認可、再設定後の全Session失効、認証レート制限                                              |
| 書籍・読書記録 | Volume ID、429・タイムアウト、一括登録の原子性、必須複合FK2本の追加、再登録と削除                                    |
| 手紙公開・削除 | 部分UNIQUE、同一書籍の親子、世代保持、JST境界、日次UPSERT、削除・停止後の認可                                        |
| 受信・配信     | JST式UNIQUE、複合FK、部分UNIQUE、現行履歴・候補0件、補償交換と新組開始の競合、BR-46、2択と任意読了登録の原子性       |
| 感想・通知     | 列指定SET NULL、推薦元・所有者・開封、同時送信、通知重複・既読・遷移先認可、退会時CASCADE／SET NULL                  |
| 名刺・ブロック | 最大10冊・所有・読了・欠番対策（ADR-015）・削除との同期、Block方向別の配信／感想／通知制御                           |
| 集計           | 6指標、BR-46/47、削除済み親の探索、認可、実DB性能                                                                    |
| 退会・運用     | 300秒固定窓5回、再認証後の資格再検証、非FKトークン清掃、単一削除Tx、全Session失効、標準削除入口の遮断、R2／CDN後処理 |

採用済みの物理制約・排他方式・退会C案・冪等性の範囲・集計基準は再び未決定として扱わない。実装・テストは個別Issueで進め、公開可否は品質判定Issue #10で確認する。

---

## 付録｜関連資料・設計判断記録

- [01_要件定義](../requirements.md)・[02_基本設計](architecture.md)・[04_画面設計](ui.md)・[05_API設計](api/README.md)・[06_実装計画](../roadmap.md)
- [003_データベース接続方式](../adr/0003-database-connections.md)・[004_書誌情報の管理方式](../adr/0004-book-metadata.md)・[005_アカウント退会方式](../adr/0005-account-deletion.md)・[006_プロフィール情報の管理方式](../adr/0006-profile-data.md)・[007_受信組と配信履歴の管理方式](../adr/0007-delivery-batches-and-history.md)・[008_排他制御と冪等性の実現方式](../adr/0008-locking-and-idempotency.md)・[009_手紙削除後の推薦連鎖の維持方式](../adr/0009-recommendation-chain-after-letter-deletion.md)・[012_手紙・感想のブラウザ内入力退避方式](../adr/0012-browser-input-recovery.md)・[015_名刺の表示順と欠番管理方式](../adr/0015-profile-book-order-and-gaps.md)

**再構成前のDB設計書（2026-11-24時点）**（移行対象外の旧版）。旧第8章の設計判断履歴と旧付録は同版に記録されている。現在の採用方式は本文を正本とする。

> **2026-11-25仕様更新**：受信2択・任意読了登録への変更理由は[016_受信時の選択と任意読了登録](../adr/0016-receive-selection-and-optional-reading-record.md)を参照。旧3択・既読再抽選は廃止。補償交換は維持。
