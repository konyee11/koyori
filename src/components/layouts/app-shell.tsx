import type { ReactNode } from "react";

type AppShellProps = {
    header: ReactNode;
    navigation: ReactNode;
    children: ReactNode;
};

export function AppShell({ header, navigation, children }: AppShellProps) {
    return (
        <div className="flex flex-col min-h-dvh bg-background text-foreground">
            <header>{header}</header>
            <main className="flex-1">{children}</main>
            {navigation != null && <nav>{navigation}</nav>}
        </div>
    );
}
