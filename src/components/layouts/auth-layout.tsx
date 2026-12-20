import type { ReactNode } from "react";

type AuthLayoutProps = {
    children: ReactNode;
};

export function AuthLayout({ children }: AuthLayoutProps) {
    return (
        <main className="flex flex-col items-center justify-center min-h-dvh px-4 py-12 bg-background text-foreground [&_a[href]:not([data-slot=button]):focus-visible]:[outline:2px_solid_var(--ring)] [&_a[href]:not([data-slot=button]):focus-visible]:outline-offset-2">
            {children}
        </main>
    );
}
