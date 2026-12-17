import type { ReactNode } from "react";

type AuthLayoutProps = {
    children: ReactNode;
};

export function AuthLayout({ children }: AuthLayoutProps) {
    return (
        <main className="flex flex-col items-center justify-center min-h-dvh px-4 py-12 bg-background text-foreground">
            {children}
        </main>
    );
}
