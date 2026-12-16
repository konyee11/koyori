import type { ReactNode } from "react";

type OnboardingLayoutProps = {
    header: ReactNode;
    children: ReactNode;
};

export function OnboardingLayout({ header, children }: OnboardingLayoutProps) {
    return (
        <div className="flex flex-col min-h-dvh bg-background text-foreground">
            <header>{header}</header>
            <main className="flex-1">{children}</main>
        </div>
    );
}
