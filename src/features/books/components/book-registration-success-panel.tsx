"use client";

import { CheckIcon, XIcon } from "lucide-react";
import type { Ref } from "react";
import { Button, buttonVariants } from "@/components/ui/button.tsx";
import { GuardedLink } from "@/components/ui/guarded-link.tsx";
import "./book-selection-panel.css";

type BookRegistrationSuccessPanelProps = {
    panelRef?: Ref<HTMLElement>;
    registeredCount: number;
    onClose: () => void;
};

export function BookRegistrationSuccessPanel({
    panelRef,
    registeredCount,
    onClose,
}: BookRegistrationSuccessPanelProps) {
    return (
        <section
            ref={panelRef}
            tabIndex={-1}
            aria-label="登録完了"
            className="book-selection-panel mt-auto flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-floating sm:p-4"
        >
            <div className="flex min-w-0 items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3 pl-1">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-success-background text-success">
                        <CheckIcon aria-hidden="true" className="size-5" />
                    </span>
                    <p role="status" className="text-(length:--text-small) font-medium">
                        {registeredCount}冊を登録しました。
                    </p>
                </div>
                <Button
                    variant="ghost"
                    size="icon"
                    type="button"
                    className="text-muted-foreground"
                    onClick={onClose}
                    aria-label="登録完了のお知らせを閉じる"
                >
                    <XIcon aria-hidden="true" />
                </Button>
            </div>
            <GuardedLink
                href="/library?tab=finished"
                prefetch={false}
                className={buttonVariants({ variant: "default", className: "w-full" })}
            >
                本棚を見る
            </GuardedLink>
        </section>
    );
}
