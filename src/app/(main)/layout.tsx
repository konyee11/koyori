import type { ReactNode } from "react";

import { AppShell } from "@/components/layouts/app-shell";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export default function MainRouteLayout({ children }: { children: ReactNode }) {
    return (
        <AppShell
            header={
                <div className="flex items-center justify-between">
                    <span className="px-4 py-3 font-brand text-2xl">Koyori</span>
                    <ThemeToggle />
                </div>
            }
            navigation={null}
        >
            {children}
        </AppShell>
    );
}
