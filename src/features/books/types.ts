/**
 * 書籍検索で取得・正規化された基本書誌情報。
 * 本人の読書状態や登録用トークンは含まない。
 */
export type BookSearchItem = {
    googleVolumeId: string;
    title: string;
    authors: string[];
    publisher: string | null;
    publishedDate: string | null;
    thumbnailUrl: string | null;
};

/**
 * Book Serviceが返す書籍検索結果。
 * 書誌情報とページング情報を保持する。
 */
export type BookSearchResult = {
    items: BookSearchItem[];
    startIndex: number;
    nextStartIndex: number | null;
};

/**
 * 書籍詳細取得で返す書誌情報。
 * 基本書誌情報にISBNと書籍の説明文を追加する。
 */
export type BookDetail = BookSearchItem & {
    isbn10: string | null;
    isbn13: string | null;
    descriptionText: string | null;
};

/**
 * 対象書籍に対する本人の読書状態。
 *
 * 未登録の場合は読書状態と読書記録IDの両方をnullとし、
 * 登録済みの場合は有効な読書状態と読書記録IDを必須とする。
 */
export type OwnReadingRecord =
    | { readingStatus: null; readingRecordId: null }
    | { readingStatus: "want_to_read" | "finished"; readingRecordId: string };

/**
 * 外部書誌検証済みの書籍に付与する登録用トークン。
 * 読了本登録時の不要な外部API再取得を省くために使用する。
 */
type BookRegistrationProof = {
    registrationProof: string;
};

export type BookSearchEntry = BookSearchItem & OwnReadingRecord & BookRegistrationProof;

/**
 * 書籍検索GETの成功レスポンスDTO。
 *
 * Book Serviceのページング情報を維持し、
 * 各書籍に本人の読書状態と登録用トークンを付加する。
 */
export type BookSearchResponse = Omit<BookSearchResult, "items"> & {
    items: BookSearchEntry[];
};

/**
 * 書籍詳細GETの成功レスポンスDTO。
 * 詳細書誌情報に本人の読書状態と登録用トークンを付加する。
 */
export type BookDetailResponse = BookDetail & OwnReadingRecord & BookRegistrationProof;

/**
 * 読了本として新規登録された書籍の成功結果DTO。
 *
 * コミット成功の確認後に返し、クライアントが書籍を
 * 再取得せずに本人の読書状態を更新するために使用する。
 */
export type RegisteredFinishedBook = {
    volumeId: string;
    readingRecordId: string;
    readingStatus: "finished";
};

export type ReadingRecordUpdate = OwnReadingRecord & {
    volumeId: string;
};
