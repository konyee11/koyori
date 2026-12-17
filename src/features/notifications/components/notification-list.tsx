import { useEffect, useRef, useState } from "react";
import { BookOpenIcon, MailIcon } from "lucide-react";

import type { NotificationListItem, NotificationListState } from "@/features/notifications/types";
import { useNotificationClock } from "@/features/notifications/hooks/use-notification-clock";
import { NotificationRow } from "@/features/notifications/components/notification-row";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";

export type NotificationListProps = {
    state: NotificationListState;
    onSelect: (id: string) => void | Promise<void>;
    onReload: () => void;
    onLoadMore: () => void;
};

export function NotificationList({ state, onSelect, onReload, onLoadMore }: NotificationListProps) {
    if (state.status === "unconnected") {
        return <p className="p-4 text-muted-foreground">通知機能は準備中です。</p>;
    }

    if (state.status === "loading") {
        return (
            <div role="status">
                <span className="sr-only">通知を読み込んでいます</span>

                {Array.from({ length: 3 }, (_, index) => (
                    <div
                        key={index}
                        className="flex gap-3 border-b border-border-subtle px-4 py-3 last:border-b-0"
                    >
                        <Skeleton className="size-10 shrink-0 rounded-full" />

                        <div className="flex min-w-0 flex-1 flex-col gap-2">
                            <Skeleton className="h-4 w-full" />
                            <Skeleton className="h-4 w-3/4" />
                            <Skeleton className="h-3 w-16" />
                        </div>

                        <div className="w-4 shrink-0" />
                    </div>
                ))}
            </div>
        );
    }

    if (state.status === "error") {
        return (
            <ErrorState
                role="alert"
                className="mx-auto justify-items-center bg-transparent py-8 text-center [&>div:first-child]:text-base"
                heading="通知を読み込めませんでした"
                description="もう一度お試しください。"
            >
                <Button variant="outline" onClick={onReload}>
                    再読み込み
                </Button>
            </ErrorState>
        );
    }

    if (state.items.length === 0) {
        return (
            <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
                <div
                    aria-hidden="true"
                    className="relative grid h-20 w-28 place-items-end justify-center text-primary"
                >
                    <span className="absolute inset-x-0 bottom-1 h-14 rounded-[50%] bg-muted" />
                    <MailIcon
                        className="absolute top-0 left-14 size-8 rotate-12"
                        strokeWidth={1.5}
                    />
                    <BookOpenIcon className="relative size-14" strokeWidth={1.25} />
                </div>

                <h3 className="font-bold">まだ通知はありません</h3>

                <p className="text-muted-foreground">
                    あなたが紹介した一冊が、誰かの読書につながる日を楽しみに。
                </p>
            </div>
        );
    }

    return (
        <>
            <NotificationRows items={state.items} onSelect={onSelect} />

            {state.nextCursor !== null && (
                <div className="flex flex-col items-center gap-2 border-t border-border-subtle p-3">
                    {state.moreStatus === "invalid" ? (
                        <>
                            <p role="alert">通知一覧を更新する必要があります。</p>

                            <Button variant="outline" onClick={onReload}>
                                一覧を更新
                            </Button>
                        </>
                    ) : (
                        <>
                            {state.moreStatus === "error" && (
                                <p role="alert" className="text-error">
                                    読み込めませんでした
                                </p>
                            )}

                            <Button
                                variant="outline"
                                className="w-full bg-transparent text-primary"
                                loading={state.moreStatus === "loading"}
                                onClick={onLoadMore}
                                loadingLabel="読み込み中"
                            >
                                {state.moreStatus === "error" ? "再試行" : "もっと見る"}
                            </Button>
                        </>
                    )}
                </div>
            )}
        </>
    );
}

function NotificationRows({
    items,
    onSelect,
}: {
    items: NotificationListItem[];
    onSelect: NotificationListProps["onSelect"];
}) {
    const now = useNotificationClock();
    const selecting = useRef(false);
    const [pendingId, setPendingId] = useState<string | null>(null);
    const [showSpinner, setShowSpinner] = useState(false);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (pendingId === null) return;
        const timer = setTimeout(() => setShowSpinner(true), 300);
        return () => clearTimeout(timer);
    }, [pendingId]);

    async function handleSelect(id: string) {
        if (selecting.current) return;
        selecting.current = true;
        setPendingId(id);
        setFailed(false);
        try {
            // 既読表示は呼び出し元が確定したデータだけを反映する。
            await onSelect(id);
        } catch {
            setFailed(true);
        } finally {
            selecting.current = false;
            setPendingId(null);
            setShowSpinner(false);
        }
    }

    return (
        <>
            <span role="status" className="sr-only">
                {pendingId !== null && "通知を開いています"}
            </span>
            <ul className="divide-y divide-border-subtle">
                {items.map((item) => (
                    <NotificationRow
                        key={item.id}
                        item={item}
                        now={now}
                        onSelect={handleSelect}
                        pendingId={pendingId}
                        showSpinner={showSpinner}
                    />
                ))}
            </ul>
            {failed && (
                <div
                    role="alert"
                    className="sticky bottom-0 bg-popover p-3 text-center shadow-floating"
                >
                    <p className="font-bold">通知を開けませんでした</p>
                    <p>もう一度お試しください。</p>
                </div>
            )}
        </>
    );
}
