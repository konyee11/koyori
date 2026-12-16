import type { ReactNode } from "react";

import { OnboardingLayout } from "@/components/layouts/onboarding-layout";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export default function OnboardingRouteLayout({ children }: { children: ReactNode }) {
    return (
        <OnboardingLayout
            header={
                <div className="flex items-center justify-between">
                    <span className="px-4 py-3 font-brand text-2xl">Koyori</span>
                    <ThemeToggle />
                </div>
            }
        >
            {children}
        </OnboardingLayout>
    );
}
