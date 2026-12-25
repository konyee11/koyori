import { useEffect } from "react";
import preview from "../../../../.storybook/preview";
import {
    NavigationGuardProvider,
    useNavigationGuard,
} from "@/components/providers/navigation-guard-provider";
import { useBookSelection } from "@/features/books/hooks/use-book-selection";
import type { BookSearchResponse } from "@/features/books/types";
import { BookSearchResults } from "./book-search-results";

// Storybook専用の架空データ。API通信やDB登録をせず、各登録状態を確認する。
const items: BookSearchResponse["items"] = [
    {
        googleVolumeId: "sample-unregistered",
        title: "静かな朝",
        authors: ["架空の著者"],
        publisher: "試験用出版社",
        publishedDate: "2026",
        thumbnailUrl: null,
        readingRecordId: null,
        readingStatus: null,
        registrationProof: "storybook-fixture",
    },
    {
        googleVolumeId: "sample-want-to-read",
        title: "湖の向こう",
        authors: ["架空の著者"],
        publisher: "試験用出版社",
        publishedDate: "2025",
        thumbnailUrl: null,
        readingRecordId: "sample-want-to-read-record",
        readingStatus: "want_to_read",
        registrationProof: "storybook-fixture",
    },
    {
        googleVolumeId: "sample-finished",
        title: "遠い灯り",
        authors: ["架空の著者"],
        publisher: "試験用出版社",
        publishedDate: "2024",
        thumbnailUrl: null,
        readingRecordId: "sample-finished-record",
        readingStatus: "finished",
        registrationProof: "storybook-fixture",
    },
];

function SearchResultsPreview({ narrow }: { narrow?: boolean }) {
    const { selectedBooks, isSelected, toggleSelection } = useBookSelection();
    const { setIsBlocked } = useNavigationGuard();

    useEffect(() => {
        setIsBlocked(selectedBooks.length > 0);
        return () => setIsBlocked(false);
    }, [selectedBooks.length, setIsBlocked]);

    return (
        <div className={narrow ? "mx-auto w-full max-w-80" : "mx-auto w-full max-w-2xl"}>
            <BookSearchResults
                items={items}
                isSelected={isSelected}
                onToggle={toggleSelection}
                isSelectionFull={selectedBooks.length >= 10}
                isSubmitting={false}
            />
        </div>
    );
}

const meta = preview.meta({
    title: "Books/BookSearchResults",
    component: SearchResultsPreview,
    parameters: { nextjs: { appDirectory: true }, layout: "fullscreen" },
    decorators: [
        (Story) => (
            <NavigationGuardProvider>
                <div className="min-h-dvh bg-background p-2 text-foreground sm:p-4">
                    <Story />
                </div>
            </NavigationGuardProvider>
        ),
    ],
});

export const RegistrationStates = meta.story({ args: { narrow: false } });
export const Narrow = meta.story({ args: { narrow: true } });
