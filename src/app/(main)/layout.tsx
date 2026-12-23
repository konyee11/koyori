import { Suspense, type ReactNode } from "react";

import { AppShell } from "@/components/layouts/app-shell";
import { FloatingNavigation } from "@/components/layouts/floating-navigation";
import { Header } from "@/components/layouts/header";
import { Skeleton } from "@/components/ui/skeleton";
import { UserMenu } from "@/components/ui/user-menu";
import { requireCompletedUser } from "@/features/auth/lib/require-completed-user";
import { NotificationPanel } from "@/features/notifications/components/notification-panel";
import { NavigationGuardProvider } from "@/components/providers/navigation-guard-provider.tsx";

export default async function MainRouteLayout({ children }: { children: ReactNode }) {
    const currentUser = await requireCompletedUser();

    return (
        <NavigationGuardProvider>
            <AppShell
                header={
                    <Header
                        logoHref="/receive"
                        actions={
                            <>
                                <Suspense fallback={<Skeleton className="size-11" />}>
                                    <NotificationPanel key={currentUser.id} />
                                </Suspense>

                                <UserMenu name={currentUser.name} image={currentUser.image} />
                            </>
                        }
                    />
                }
                navigation={<FloatingNavigation state={{ status: "unconnected" }} />}
            >
                {children}
            </AppShell>
        </NavigationGuardProvider>
    );
}
