import { fn } from "storybook/test";
import preview from "../../../../.storybook/preview";
import type { getStep2ResultAction } from "@/features/onboarding/actions/get-step2-result.ts";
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
        getStep2ResultAction: fn(
            async () => ({ success: true, data: { onboardingStatus: "step2" } }) as const,
        ),
        refreshStep2BooksAction: fn(
            async () => ({ success: true, data: { status: "rate_limited" } }) as const,
        ),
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

export const DifferentCompletion = meta.story({
    args: {
        skipOnboardingStep2Action: fn(
            async () =>
                ({
                    success: false,
                    error: { code: "CONFLICT", message: "初回設定の状態が変更されています。" },
                }) as const,
        ),
        getStep2ResultAction: fn<typeof getStep2ResultAction>(async () => ({
            success: true,
            data: {
                onboardingStatus: "completed",
                readingRecordIds: [books[2].readingRecordId, books[0].readingRecordId],
            },
        })),
    },
});
