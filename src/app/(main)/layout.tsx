import type { ReactNode } from "react";

import { AppShell } from "@/components/layouts/app-shell";
import { Header } from "@/components/layouts/header";
import { requireCompletedUser } from "@/features/auth/lib/require-completed-user";

import { UserMenu } from "@/components/ui/user-menu";

export default async function MainRouteLayout({ children }: { children: ReactNode }) {
    const currentUser = await requireCompletedUser();

    return (
        <AppShell
            header={
                <Header
                    logoHref="/receive"
                    actions={<UserMenu name={currentUser.name} image={currentUser.image} />}
                />
            }
            navigation={null}
        >
            {children}
        </AppShell>
    );
}
