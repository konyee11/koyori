"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { getLibraryHref } from "../library-params";
import type { ReadingRecordSummary } from "../types";

// Navigation APIがない環境でも通常のリンクで本棚へ戻れるようにする。
type HistoryNavigation = {
    currentEntry: { index: number } | null;
    entries(): { url: string | null }[];
};

export function LibraryReturnLink({ status }: Pick<ReadingRecordSummary, "status">) {
    const router = useRouter();

    return (
        <Link
            href={getLibraryHref(status, "all", 1)}
            prefetch={false}
            className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md px-2 text-sm text-muted-foreground outline-hidden hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="本棚に戻る"
            onNavigate={(event) => {
                // 直前が同一サイトの本棚と確認できる場合だけ履歴を戻し、絞り込みやスクロールを復元する。
                // 直接アクセス・検索経由・非対応ブラウザーでは現在の読書状態の本棚へ通常遷移する。
                const navigation = (window as Window & { navigation?: HistoryNavigation })
                    .navigation;
                const index = navigation?.currentEntry?.index ?? -1;
                const previous = index > 0 ? navigation?.entries()[index - 1]?.url : null;
                if (!previous) return;
                const url = new URL(previous);
                if (url.origin !== window.location.origin || url.pathname !== "/library") return;
                event.preventDefault();
                router.back();
            }}
        >
            <ArrowLeftIcon className="size-4" aria-hidden="true" />
            本棚
        </Link>
    );
}
