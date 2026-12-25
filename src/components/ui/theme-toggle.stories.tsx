import { mocked } from "storybook/test";
import preview from "../../../.storybook/preview";
import { Header } from "@/components/layouts/header";
import { MotionPreferenceProvider } from "@/components/providers/motion-preference-provider";
import { NavigationGuardProvider } from "@/components/providers/navigation-guard-provider";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { NotificationPanel } from "@/features/notifications/components/notification-panel";
import { authClient } from "@/lib/auth-client";
import { AccountMenu } from "./account-menu";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

const meta = preview.meta({
    title: "UI/ThemeToggle",
    component: ThemeToggle,
    parameters: { layout: "fullscreen", nextjs: { appDirectory: true } },
    decorators: [
        (Story) => (
            <ThemeProvider>
                <MotionPreferenceProvider>
                    <NavigationGuardProvider>
                        <div className="min-h-dvh bg-background text-foreground">
                            <Story />
                        </div>
                    </NavigationGuardProvider>
                </MotionPreferenceProvider>
            </ThemeProvider>
        ),
    ],
    beforeEach: () => {
        mocked(authClient.signOut).mockRejectedValue(new Error("Storybook fixture"));
    },
});

export const MainHeader = meta.story({
    render: () => (
        <Header
            actions={
                <>
                    <NotificationPanel unreadCount={3} />
                    <UserMenu name="読書好きのユーザー" image={null} />
                </>
            }
        />
    ),
});

export const OnboardingHeader = meta.story({
    render: () => <Header actions={<AccountMenu />} />,
});
