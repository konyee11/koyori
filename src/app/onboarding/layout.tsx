import type { ReactNode } from "react";

import { AccountMenu } from "@/components/ui/account-menu";

import { OnboardingLayout } from "@/components/layouts/onboarding-layout";
import { Header } from "@/components/layouts/header";
import { NavigationGuardProvider } from "@/components/providers/navigation-guard-provider.tsx";

export default function OnboardingRouteLayout({ children }: { children: ReactNode }) {
    return (
        <NavigationGuardProvider>
            <OnboardingLayout header={<Header actions={<AccountMenu />} />}>
                {children}
            </OnboardingLayout>
        </NavigationGuardProvider>
    );
}
