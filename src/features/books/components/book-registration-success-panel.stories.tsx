import { fn } from "storybook/test";
import preview from "../../../../.storybook/preview";
import { NavigationGuardProvider } from "@/components/providers/navigation-guard-provider";
import { BookRegistrationSuccessPanel } from "./book-registration-success-panel";

const meta = preview.meta({
    title: "Books/BookRegistrationSuccessPanel",
    component: BookRegistrationSuccessPanel,
    parameters: { nextjs: { appDirectory: true }, layout: "fullscreen" },
    decorators: [
        (Story) => (
            <NavigationGuardProvider>
                <div className="mx-auto flex min-h-dvh w-full max-w-(--container-reading) flex-col bg-background px-4 py-6 text-foreground sm:px-6">
                    <Story />
                </div>
            </NavigationGuardProvider>
        ),
    ],
    // 実際の書籍登録やAPI通信をせずに成功表示を確認する。
    args: { registeredCount: 3, onClose: fn() },
});

export const Default = meta.story({});
