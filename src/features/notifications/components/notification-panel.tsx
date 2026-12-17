"use client";

import { useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { BellIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger, PopoverContent, PopoverTitle } from "@/components/ui/popover";

import { NotificationList, type NotificationListProps } from "./notification-list";

type NotificationPanelProps = {
    unreadCount?: number | null;
    list?: NotificationListProps;
};

const unconnectedList: NotificationListProps = {
    state: { status: "unconnected" },
    onSelect: () => {},
    onReload: () => {},
    onLoadMore: () => {},
};

export function NotificationPanel({ unreadCount, list = unconnectedList }: NotificationPanelProps) {
    const titleRef = useRef<HTMLHeadingElement>(null);
    const [session, setSession] = useState(0);

    const badge =
        unreadCount === null
            ? "?"
            : unreadCount === undefined || unreadCount === 0
              ? null
              : unreadCount > 99
                ? "99+"
                : String(unreadCount);

    const label =
        unreadCount === null
            ? "通知、未読件数を取得できませんでした"
            : unreadCount === undefined
              ? "通知"
              : `通知、未読${unreadCount}件`;

    const pathname = usePathname();
    const searchParams = useSearchParams();
    const routeKey = `${pathname}?${searchParams.toString()}`;

    return (
        <Popover
            key={routeKey}
            onOpenChange={(open) => {
                // 閉じるアニメーションの途中で開き直しても、位置と選択状態を引き継がない。
                if (open) setSession((previous) => previous + 1);
            }}
        >
            <PopoverTrigger
                render={<Button variant="ghost" size="icon" className="relative" />}
                aria-label={label}
            >
                <BellIcon aria-hidden="true" />

                {badge !== null && (
                    <span
                        aria-hidden="true"
                        className="absolute -top-0.5 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-muted px-1 text-xs font-bold text-primary"
                    >
                        {badge}
                    </span>
                )}
            </PopoverTrigger>

            <PopoverContent
                className="w-[400px] max-h-[min(70dvh,var(--available-height))] rounded-2xl"
                initialFocus={titleRef}
            >
                <PopoverTitle
                    ref={titleRef}
                    tabIndex={-1}
                    className="shrink-0 rounded-t-2xl border-b border-border-subtle px-4 py-3 text-base font-bold outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                    通知
                </PopoverTitle>

                <div key={session} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                    <NotificationList {...list} />
                </div>
            </PopoverContent>
        </Popover>
    );
}
