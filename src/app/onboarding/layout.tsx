import type { ReactNode } from "react";

import { AccountMenu } from "@/components/ui/account-menu";

import { OnboardingLayout } from "@/components/layouts/onboarding-layout";
import { Header } from "@/components/layouts/header";

export default function OnboardingRouteLayout({ children }: { children: ReactNode }) {
    return (
        <OnboardingLayout header={<Header actions={<AccountMenu />} />}>
            {children}
        </OnboardingLayout>
    );
}
