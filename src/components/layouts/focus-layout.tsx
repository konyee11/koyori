import type { ReactNode } from "react";

type FocusLayoutProps = {
    header?: ReactNode;
    children: ReactNode;
};

export function FocusLayout({ header, children }: FocusLayoutProps) {
    return (
        <div className="flex flex-col min-h-dvh bg-background text-foreground">
            {header != null && <header>{header}</header>}
            <main className="flex-1">{children}</main>
        </div>
    );
}
