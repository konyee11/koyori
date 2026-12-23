import preview from "../../../.storybook/preview";
import { MotionPreferenceProvider } from "@/components/providers/motion-preference-provider";
import { NavigationGuardProvider } from "@/components/providers/navigation-guard-provider";
import { UserMenu } from "@/components/ui/user-menu";
import { AppShell } from "./app-shell";
import { FloatingNavigation } from "./floating-navigation";

const meta = preview.meta({
    title: "Layouts/FloatingNavigation",
    component: FloatingNavigation,
    parameters: {
        layout: "fullscreen",
        nextjs: { appDirectory: true, navigation: { pathname: "/receive" } },
    },
    decorators: [
        (Story) => (
            <MotionPreferenceProvider>
                <NavigationGuardProvider>
                    <AppShell
                        header={
                            <div className="flex justify-end p-2">
                                <UserMenu name="読者" image={null} />
                            </div>
                        }
                        navigation={<Story />}
                    >
                        <div className="mx-auto grid max-w-80 grid-cols-3 gap-2 px-4">
                            {Array.from({ length: 12 }, (_, row) => (
                                <div
                                    key={row}
                                    className="col-span-3 grid grid-cols-3 gap-2 text-center text-sm font-bold text-white"
                                >
                                    <div className="h-36 rounded bg-[#a8bdbf] pt-3 dark:bg-[#344c56]">
                                        言葉の庭
                                    </div>
                                    <div className="rounded bg-[#c3a57d] pt-3 dark:bg-[#887054]">
                                        遠い灯り
                                    </div>
                                    <div className="rounded bg-[#315f78] pt-3 dark:bg-[#426475]">
                                        冬の便り
                                    </div>
                                </div>
                            ))}
                        </div>
                        <button className="mx-auto block p-3">本文の最後の操作</button>
                    </AppShell>
                </NavigationGuardProvider>
            </MotionPreferenceProvider>
        ),
    ],
});

export const ThreeLetters = meta.story({
    parameters: { nextjs: { navigation: { pathname: "/library" } } },
    args: { state: { status: "success", remainingCount: 3, canReceive: false } },
});
export const MaximumHalo = meta.story({
    args: { state: { status: "success", remainingCount: 3, canReceive: true } },
});
export const TwoLetters = meta.story({
    parameters: { nextjs: { navigation: { pathname: "/letters/feedback" } } },
    args: { state: { status: "success", remainingCount: 2, canReceive: false } },
});
export const OneLetter = meta.story({
    parameters: { nextjs: { navigation: { pathname: "/settings" } } },
    args: { state: { status: "success", remainingCount: 1, canReceive: null } },
});
export const EmptyEligible = meta.story({
    args: { state: { status: "success", remainingCount: 0, canReceive: true } },
});
export const EmptyIneligible = meta.story({
    args: { state: { status: "success", remainingCount: 0, canReceive: false } },
});
export const UnknownCount = meta.story({
    args: { state: { status: "success", remainingCount: null, canReceive: true } },
});
export const Unconnected = meta.story({ args: { state: { status: "unconnected" } } });
export const Loading = meta.story({ args: { state: { status: "loading" } } });
export const Error = meta.story({
    parameters: { nextjs: { navigation: { pathname: "/letters" } } },
    args: { state: { status: "error" } },
});
