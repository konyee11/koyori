import { fn } from "storybook/test";
import preview from "../../../../.storybook/preview";
import type { Step2BookCandidate } from "@/features/onboarding/types.ts";
import { Step2BookSelectionScreen } from "./step2-book-selection-screen";

const books = Array.from({ length: 11 }, (_, index): Step2BookCandidate => {
    const googleVolumeId = `sample-volume-${index + 1}`;

    return {
        readingRecordId: `sample-record-${index + 1}`,
        googleVolumeId,
        book:
            index === 1
                ? null
                : {
                      googleVolumeId,
                      title: `心に残った本 ${index + 1}`,
                      authors: ["架空の著者"],
                      publisher: null,
                      publishedDate: null,
                      thumbnailUrl: null,
                      isbn10: null,
                      isbn13: null,
                      descriptionText: null,
                  },
    };
});

const unavailable = {
    success: false,
    error: { code: "VALIDATION_ERROR", message: "Storybookでは保存・スキップできません。" },
} as const;

const meta = preview.meta({
    title: "Onboarding/Step2BookSelectionScreen",
    component: Step2BookSelectionScreen,
    parameters: { layout: "fullscreen", nextjs: { appDirectory: true } },
    decorators: [
        (Story) => (
            <main className="min-h-dvh bg-background text-foreground">
                <Story />
            </main>
        ),
    ],
    args: {
        books,
        bookFetchStatus: "completed",
        completeOnboardingStep2Action: fn(async () => unavailable),
        skipOnboardingStep2Action: fn(async () => unavailable),
        getOnboardingStatusAction: fn(async () => ({ success: true, data: "step2" }) as const),
    },
});

export const Candidates = meta.story({});

export const Empty = meta.story({ args: { books: [] } });

export const RateLimited = meta.story({
    args: {
        books: books.map((candidate) => ({ ...candidate, book: null })),
        bookFetchStatus: "rate_limited",
    },
});
