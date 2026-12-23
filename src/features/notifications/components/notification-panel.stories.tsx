import { fn, within } from "storybook/test";
import preview from "../../../../.storybook/preview";
import { MotionPreferenceProvider } from "@/components/providers/motion-preference-provider";
import { NavigationGuardProvider } from "@/components/providers/navigation-guard-provider";
import { UserMenu } from "@/components/ui/user-menu";
import type { NotificationListItem, NotificationListState } from "../types";
import { NotificationPanel } from "./notification-panel";

const now = Date.now();
const feedback: NotificationListItem = {
    id: "feedback",
    type: "feedback_received",
    createdAt: new Date(now - 600_000).toISOString(),
    isRead: false,
    actor: { id: "a", name: "読者A", imageUrl: null },
    book: { title: "カフネ" },
    destination: { kind: "feedback", feedbackId: "feedback-a" },
};
const interest: NotificationListItem = {
    id: "interest",
    type: "want_to_read",
    createdAt: new Date(now - 86_400_000).toISOString(),
    isRead: true,
    actor: { id: "c", name: "読者C", imageUrl: null },
    book: { title: "火車" },
    destination: { kind: "letter", letterId: "letter-c" },
};
const items = [feedback, interest];
const page = { status: "success", items, nextCursor: "next", moreStatus: "idle" } as const;

function list(state: NotificationListState) {
    return { state, onSelect: fn(), onReload: fn(), onLoadMore: fn() };
}

const meta = preview.meta({
    title: "Notifications/NotificationPanel",
    component: NotificationPanel,
    parameters: { nextjs: { appDirectory: true }, layout: "fullscreen" },
    decorators: [
        (Story) => (
            <MotionPreferenceProvider>
                <NavigationGuardProvider>
                    <div className="flex min-h-14 items-center justify-end gap-1 px-4 md:min-h-16">
                        <Story />
                        <UserMenu name="読書好きのユーザー" image={null} />
                    </div>
                </NavigationGuardProvider>
            </MotionPreferenceProvider>
        ),
    ],
    args: { unreadCount: 3, list: list(page) },
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole("button", { name: /^通知/ }));
    },
});

export const Default = meta.story({});
export const Unconnected = meta.story({ args: { unreadCount: undefined, list: undefined } });
export const CountFailed = meta.story({ args: { unreadCount: null } });
export const Loading = meta.story({ args: { list: list({ status: "loading" }) } });
export const Empty = meta.story({
    args: { unreadCount: 0, list: list({ ...page, items: [], nextCursor: null }) },
});
export const Error = meta.story({ args: { list: list({ status: "error" }) } });
export const LoadingMore = meta.story({ args: { list: list({ ...page, moreStatus: "loading" }) } });
export const MoreFailed = meta.story({ args: { list: list({ ...page, moreStatus: "error" }) } });
export const InvalidCursor = meta.story({
    args: { list: list({ ...page, moreStatus: "invalid" }) },
});
export const AllRead = meta.story({
    args: { unreadCount: 0, list: list({ ...page, items: [interest], nextCursor: null }) },
});
export const LongList = meta.story({
    args: {
        unreadCount: 100,
        list: list({
            ...page,
            items: [
                ...items,
                { ...interest, id: "finished", type: "finished", actor: null, isRead: false },
                { ...interest, id: "missing", book: { title: null }, destination: null },
                {
                    ...interest,
                    id: "anonymous",
                    type: "finished",
                    actor: null,
                    book: { title: null },
                    isRead: false,
                    destination: null,
                },
                {
                    ...interest,
                    id: "long",
                    actor: { id: "b", name: "読者B", imageUrl: "data:image/png;base64,AAAA" },
                    book: { title: "A-Very-Long-Book-Title".repeat(6) },
                },
            ],
        }),
    },
});
export const Selecting = meta.story({
    args: { unreadCount: 1, list: { ...list(page), onSelect: () => new Promise<void>(() => {}) } },
    play: async ({ canvas, canvasElement, userEvent }) => {
        await userEvent.click(canvas.getByRole("button", { name: /^通知/ }));
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(await body.findByRole("button", { name: /カフネ/ }));
    },
});

export const SelectionFailed = meta.story({
    args: {
        unreadCount: 99,
        list: {
            ...list(page),
            onSelect: async () => {
                throw new globalThis.Error("Storybook fixture");
            },
        },
    },
    play: async ({ canvas, canvasElement, userEvent }) => {
        await userEvent.click(canvas.getByRole("button", { name: /^通知/ }));
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(await body.findByRole("button", { name: /カフネ/ }));
        await body.findByRole("alert");
    },
});
