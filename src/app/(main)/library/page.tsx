import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense, use } from "react";
import { ErrorState } from "@/components/ui/error-state";
import { requireCompletedUser } from "@/features/auth/lib/require-completed-user";
import {
    getBooksForDisplay,
    type GetBooksForDisplayResult,
} from "@/features/books/services/get-books-for-display";
import { LibraryRefreshButton } from "@/features/reading/components/library-refresh-button";
import {
    LibraryGridSkeleton,
    LibraryResults,
    LibraryScreen,
} from "@/features/reading/components/library-screen";
import {
    getLibraryHref,
    parseLibrarySearchParams,
    type LibrarySearchParams,
} from "@/features/reading/library-params";
import { getReadingRecords } from "@/features/reading/services/get-reading-records";
import type {
    GetReadingRecordsInput,
    GetReadingRecordsResult,
    LibraryItem,
} from "@/features/reading/types";

// 即時遷移の検証を無効にする。プリレンダリング自体は実行され得る。
export const instant = false;

type PageProps = {
    searchParams: Promise<LibrarySearchParams>;
};

export default async function LibraryPage({ searchParams }: PageProps) {
    const user = await requireCompletedUser();
    const conditions = parseLibrarySearchParams(await searchParams);
    const input = { ...conditions, userId: user.id };

    // DB取得失敗を「記録がない」と扱わず、書誌取得を開始しない。
    let records;
    try {
        records = await getReadingRecords(input);
    } catch {
        return (
            <LibraryScreen {...conditions}>
                <ErrorState
                    heading="本棚を読み込めませんでした"
                    description="時間をおいて再取得してください。"
                    className="mx-auto"
                >
                    <LibraryRefreshButton />
                </ErrorState>
            </LibraryScreen>
        );
    }

    const { items, hasNextPage, hasRecordsInTab } = records;

    // 範囲外のページでは、同じ条件の1ページ目を表示する。
    if (input.page > 1 && items.length === 0) {
        redirect(getLibraryHref(input.status, input.source, 1));
    }

    // 0件なら書誌取得を待たず、空状態を直ちに表示する。
    if (items.length === 0) {
        return (
            <LibraryScreen {...conditions}>
                <LibraryResults
                    {...conditions}
                    items={[]}
                    hasNextPage={hasNextPage}
                    hasRecordsInTab={hasRecordsInTab}
                    bookFetchStatus="completed"
                />
            </LibraryScreen>
        );
    }

    // プリレンダリング・先読みでは利用枠を消費しない。
    // headers()だけではランタイムプリレンダリングを止められないため、実リクエストを待つ。
    await connection();

    // 通信を一度だけ開始し、完了を待たずに操作領域と表紙のSkeletonを返す。
    const booksPromise = getBooksForDisplay({
        userId: user.id,
        googleVolumeIds: items.map((item) => item.googleVolumeId),
    });

    return (
        <LibraryScreen {...conditions}>
            {/* URLの条件が変化したら境界をリセットし、前の一覧を表示し続けない。 */}
            <Suspense
                key={getLibraryHref(input.status, input.source, input.page)}
                fallback={<LibraryGridSkeleton count={items.length} />}
            >
                <LibraryBookResults
                    conditions={conditions}
                    records={records}
                    booksPromise={booksPromise}
                />
            </Suspense>
        </LibraryScreen>
    );
}

function LibraryBookResults({
    conditions,
    records,
    booksPromise,
}: {
    conditions: Omit<GetReadingRecordsInput, "userId">;
    records: GetReadingRecordsResult;
    booksPromise: Promise<GetBooksForDisplayResult>;
}) {
    // Promiseの解決をSuspense内で待つ。再レンダリング時も同じPromiseを参照する。
    const result = use(booksPromise);
    // 元の記録の順序・件数を維持し、失敗した書誌だけをnullにする。
    const libraryItems: LibraryItem[] = records.items.map((item) => ({
        ...item,
        book:
            result.status === "completed"
                ? (result.booksByVolumeId.get(item.googleVolumeId) ?? null)
                : null,
    }));

    return (
        <LibraryResults
            {...conditions}
            items={libraryItems}
            hasNextPage={records.hasNextPage}
            hasRecordsInTab={records.hasRecordsInTab}
            bookFetchStatus={result.status}
        />
    );
}
