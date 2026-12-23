import type { ReactNode } from "react";

import { ThemeToggle } from "@/components/ui/theme-toggle";
import { GuardedLink } from "@/components/ui/guarded-link.tsx";

type HeaderProps = {
    logoHref?: string;
    actions?: ReactNode;
};

export function Header({ logoHref, actions }: HeaderProps) {
    return (
        <div className="flex items-center justify-between min-h-14 md:min-h-16 px-4">
            {logoHref ? (
                <GuardedLink href={logoHref} className="font-brand text-2xl">
                    Koyori
                </GuardedLink>
            ) : (
                <span className="font-brand text-2xl">Koyori</span>
            )}
            <div className="flex items-center gap-1">
                <ThemeToggle />
                {actions}
            </div>
        </div>
    );
}
