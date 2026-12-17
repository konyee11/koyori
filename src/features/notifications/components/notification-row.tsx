import { BookOpenIcon, BookCheckIcon, MailIcon, UserRoundIcon } from "lucide-react";
import { cn } from "cn";

import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Spinner } from "@/components/ui/spinner";

import type { NotificationListItem } from "../types";
import { formatNotificationTime } from "../lib/format-notification-time";

const notificationIcons = {
    want_to_read: BookOpenIcon,
    finished: BookCheckIcon,
    feedback_received: MailIcon,
} as const;

type NotificationRowProps = {
    item: NotificationListItem;
    now: number;
    onSelect: (id: string) => void;
    pendingId: string | null;
    showSpinner: boolean;
};

export function NotificationRow({
    item,
    now,
    onSelect,
    pendingId,
    showSpinner,
}: NotificationRowProps) {
    const Icon = notificationIcons[item.type];
    const pending = pendingId === item.id;

    const selectable = !item.isRead || item.destination !== null;

    const actor = item.actor ? <strong>{item.actor.name}さん</strong> : "ある読者";

    const book = item.book.title ? (
        <>
            『<strong>{item.book.title}</strong>』
        </>
    ) : (
        "あなたの紹介した本"
    );

    const message =
        item.type === "want_to_read" ? (
            <>
                {actor}が{book}に興味を持ちました。
            </>
        ) : item.type === "finished" ? (
            <>
                {actor}が{book}を読み終えました。
            </>
        ) : (
            <>
                {actor}から{book}の感想が届きました。
            </>
        );

    const classes = cn(
        "flex w-full items-start gap-3 py-3 pr-11 pl-4 text-left",
        "text-(length:--text-small)",
    );
    const secondaryText = pending
        ? "text-foreground"
        : "text-muted-foreground group-active:text-foreground";

    const content = (
        <>
            <span className="relative shrink-0">
                <Avatar className="size-10">
                    {item.actor?.imageUrl && <AvatarImage src={item.actor.imageUrl} alt="" />}
                    <AvatarFallback className={item.isRead ? "bg-muted" : "bg-popover"}>
                        <UserRoundIcon className="size-5" aria-hidden="true" />
                    </AvatarFallback>
                </Avatar>

                <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-popover">
                    <Icon className="size-3" aria-hidden="true" />
                </span>
            </span>

            <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="sr-only">{item.isRead ? "既読" : "未読"}</span>

                <span className="wrap-anywhere leading-(--leading-body)">{message}</span>

                <time
                    dateTime={item.createdAt}
                    className={cn("text-(length:--text-caption)", secondaryText)}
                >
                    {formatNotificationTime(item.createdAt, now)}
                </time>

                {item.destination === null && (
                    <span className={secondaryText}>この内容は現在閲覧できません</span>
                )}
            </span>
        </>
    );

    return (
        <li
            className={cn(
                "relative motion-safe:transition-colors motion-safe:duration-(--motion-fast)",
                !item.isRead && "bg-muted",
            )}
        >
            {selectable ? (
                <button
                    type="button"
                    className={cn(
                        classes,
                        "outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                        pendingId === null &&
                            "group cursor-pointer hover:bg-primary/5 active:bg-primary/15",
                        pending && "bg-primary/10",
                    )}
                    aria-disabled={pendingId !== null}
                    aria-busy={pending}
                    onClick={() => {
                        if (pendingId === null) onSelect(item.id);
                    }}
                >
                    {content}
                </button>
            ) : (
                <div className={classes}>{content}</div>
            )}
            <span
                aria-hidden="true"
                className="pointer-events-none absolute top-4 right-4 grid size-4 place-items-center text-primary"
            >
                {pending && showSpinner ? (
                    <Spinner />
                ) : (
                    <span
                        className={cn(
                            "size-2 rounded-full bg-primary motion-safe:transition-opacity motion-safe:duration-(--motion-fast)",
                            item.isRead && "opacity-0",
                        )}
                    />
                )}
            </span>
        </li>
    );
}
