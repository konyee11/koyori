import type { ReactNode } from "react";

import { AppShell } from "@/components/layouts/app-shell";
import { Header } from "@/components/layouts/header";

export default function MainRouteLayout({ children }: { children: ReactNode }) {
    return (
        <AppShell header={<Header logoHref="/receive" />} navigation={null}>
            {children}
        </AppShell>
    );
}
