import { fn } from "storybook/test";
import preview from "../../../../.storybook/preview";
import type { BookSearchResponse } from "@/features/books/types";
import { BookSelectionPanel } from "./book-selection-panel";

// 実際の登録やAPI通信をせず、競合・結果不明時の選択状態を確認する。
const books: BookSearchResponse["items"] = [
    {
        googleVolumeId: "sample-unregistered",
        title: "静かな朝",
        authors: ["架空の著者"],
        publisher: null,
        publishedDate: null,
        thumbnailUrl: null,
        readingRecordId: null,
        readingStatus: null,
        registrationProof: "storybook-fixture",
    },
    {
        googleVolumeId: "sample-registered",
        title: "遠い灯り",
        authors: ["架空の著者"],
        publisher: null,
        publishedDate: null,
        thumbnailUrl: null,
        readingRecordId: "sample-record-id",
        readingStatus: "finished",
        registrationProof: "storybook-fixture",
    },
];

const meta = preview.meta({
    title: "Books/BookSelectionPanel",
    component: BookSelectionPanel,
    parameters: { layout: "fullscreen" },
    decorators: [
        (Story) => (
            <div className="mx-auto flex min-h-dvh w-full max-w-(--container-reading) flex-col bg-background px-4 py-6 text-foreground sm:px-6">
                <Story />
            </div>
        ),
    ],
    args: {
        selectedBooks: books,
        registrationError: "既に登録されている書籍が含まれています。登録状況を確認してください。",
        onRemove: fn(),
        onClear: fn(),
        isSubmitting: false,
        unconfirmedVolumeIds: new Set<string>(),
        onRegister: fn(),
        isRegistrationDisabled: true,
        isInteractionDisabled: false,
    },
    play: async ({ args, canvas, userEvent }) => {
        await userEvent.click(
            canvas.getByRole("button", { name: `選択中の本（${args.selectedBooks.length}冊）` }),
        );
    },
});

export const RegistrationConflict = meta.story({});

export const RegistrationUnconfirmed = meta.story({
    args: {
        registrationError: "登録結果を確認できませんでした。登録状況を確認してください。",
        unconfirmedVolumeIds: new Set(["sample-unregistered"]),
    },
});

const lockedSelectionArgs = {
    selectedBooks: [books[0]],
    registrationError: null,
    isInteractionDisabled: true,
};

export const InteractionsLocked = meta.story({ args: lockedSelectionArgs });

export const Registering = meta.story({
    args: { ...lockedSelectionArgs, isSubmitting: true },
});
