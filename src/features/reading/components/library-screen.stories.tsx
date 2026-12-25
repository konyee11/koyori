import preview from "../../../../.storybook/preview";
import type { ComponentProps } from "react";
import type { LibraryItem } from "@/features/reading/types";
import { LibraryGridSkeleton, LibraryResults, LibraryScreen } from "./library-screen";

function LibraryPreview(props: ComponentProps<typeof LibraryResults>) {
    return (
        <LibraryScreen status={props.status} source={props.source}>
            <LibraryResults {...props} />
        </LibraryScreen>
    );
}

const items: LibraryItem[] = Array.from({ length: 12 }, (_, index) => ({
    recordId: `record-${index}`,
    googleVolumeId: `volume-${index}`,
    status: "finished",
    finishedAt: new Date("2026-12-24T00:00:00Z"),
    hasSourceLetter: index % 3 === 0,
    book: {
        googleVolumeId: `volume-${index}`,
        title: ["冬の書斎", "小さな手紙", "星をめぐる旅"][index % 3],
        authors: ["架空の著者"],
        publisher: null,
        publishedDate: null,
        thumbnailUrl: null,
        isbn10: null,
        isbn13: null,
        descriptionText: null,
    },
}));

const meta = preview.meta({
    title: "Reading/LibraryScreen",
    component: LibraryPreview,
    parameters: { nextjs: { appDirectory: true }, layout: "fullscreen" },
    args: {
        status: "finished",
        source: "all",
        page: 1,
        items,
        hasNextPage: true,
        hasRecordsInTab: true,
        bookFetchStatus: "completed",
    },
});

export const Default = meta.story({});
export const Loading = meta.story({
    render: ({ status, source, items }) => (
        <LibraryScreen status={status} source={source}>
            <LibraryGridSkeleton count={items.length} />
        </LibraryScreen>
    ),
});
export const Filtered = meta.story({
    args: {
        source: "letter",
        items: items.filter((item) => item.hasSourceLetter),
        hasNextPage: false,
    },
});
export const PartialFailure = meta.story({
    args: { items: items.map((item, index) => (index % 3 === 0 ? { ...item, book: null } : item)) },
});
export const RateLimited = meta.story({
    args: {
        items: items.map((item) => ({ ...item, book: null })),
        bookFetchStatus: "rate_limited",
    },
});
export const Empty = meta.story({
    args: { status: "want_to_read", items: [], hasNextPage: false, hasRecordsInTab: false },
});
