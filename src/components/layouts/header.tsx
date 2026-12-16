import type { ReactNode } from "react";
import Link from "next/link";

import { ThemeToggle } from "@/components/ui/theme-toggle";

type HeaderProps = {
    logoHref?: string;
    actions?: ReactNode;
};

export function Header({ logoHref, actions }: HeaderProps) {
    return (
        <div className="flex items-center justify-between min-h-14 md:min-h-16 px-4">
            {logoHref ? (
                <Link href={logoHref} className="font-brand text-2xl">
                    Koyori
                </Link>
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
