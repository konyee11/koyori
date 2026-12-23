import type { BookSearchResponse } from "@/features/books/types";
import { BookCover } from "@/features/books/components/book-cover.tsx";

type BookSearchResultItemProps = {
    item: BookSearchResponse["items"][number];
};

/**
 * 検索結果に含まれる書籍1冊分の情報を表示する。
 */
export function BookSearchResultItem({ item }: BookSearchResultItemProps) {
    return (
        <li className="flex items-center gap-3 py-3">
            <BookCover thumbnailUrl={item.thumbnailUrl} />

            <div className="min-w-0 flex-1">
                {/* 書名 */}
                <p>{item.title}</p>

                {/* 著者 */}
                <p>{item.authors.length > 0 ? item.authors.join("、") : "著者不明"}</p>

                {/* 出版社・刊行日 */}
                {item.publisher && <p>{item.publisher}</p>}
                {item.publishedDate && <p>{item.publishedDate}</p>}

                {/* 登録状態 */}
                {item.readingStatus === "want_to_read" && (
                    <>
                        <p>登録済み（読んでみる）</p>
                        <p>読書リストから読了登録できます</p>
                    </>
                )}

                {item.readingStatus === "finished" && <p>登録済み（読み終わった）</p>}
            </div>
        </li>
    );
}
