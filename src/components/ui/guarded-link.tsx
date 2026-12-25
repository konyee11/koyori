"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useConfirmNavigation } from "@/components/providers/navigation-guard-provider";

type GuardedLinkProps = Omit<ComponentProps<typeof Link>, "onNavigate">;

export function GuardedLink(props: GuardedLinkProps) {
    const confirmNavigation = useConfirmNavigation();

    return (
        <Link
            {...props}
            onNavigate={(event) => {
                // 離脱確認が拒否された場合は遷移を中止する
                if (!confirmNavigation()) {
                    event.preventDefault();
                }
            }}
        />
    );
}
