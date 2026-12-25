import preview from "../../../../.storybook/preview";
import type { ComponentProps } from "react";
import {
    ReadingRecordDetailLayout,
    ReadingRecordDetailScreen,
    ReadingRecordDetailSkeleton,
} from "./reading-record-detail-screen";

function ReadingRecordDetailPreview(props: ComponentProps<typeof ReadingRecordDetailScreen>) {
    return (
        <ReadingRecordDetailLayout readingRecord={props.readingRecord}>
            <ReadingRecordDetailScreen {...props} />
        </ReadingRecordDetailLayout>
    );
}

const meta = preview.meta({
    title: "Reading/ReadingRecordDetail",
    component: ReadingRecordDetailPreview,
    parameters: { nextjs: { appDirectory: true }, layout: "fullscreen" },
    args: {
        readingRecord: {
            recordId: "record-1",
            googleVolumeId: "volume-1",
            status: "finished",
            finishedAt: new Date("2026-12-24T00:00:00Z"),
            hasSourceLetter: false,
        },
        book: {
            googleVolumeId: "volume-1",
            title: "冬の書斎",
            authors: ["架空の著者"],
            publisher: "架空の出版社",
            publishedDate: "2026-12-24",
            thumbnailUrl: null,
            isbn10: null,
            isbn13: null,
            descriptionText:
                "冬の静かな書斎で、誰かからの手紙を読む物語。\nあたたかな言葉が次の読書へとつながります。",
        },
        bookFetchStatus: "completed",
    },
});

export const Finished = meta.story({});
export const WantToRead = meta.story({
    args: {
        readingRecord: {
            recordId: "record-1",
            googleVolumeId: "volume-1",
            status: "want_to_read",
            finishedAt: null,
            hasSourceLetter: false,
        },
    },
});
export const Loading = meta.story({
    render: ({ readingRecord }) => (
        <ReadingRecordDetailLayout readingRecord={readingRecord}>
            <ReadingRecordDetailSkeleton readingRecord={readingRecord} />
        </ReadingRecordDetailLayout>
    ),
});
export const Missing = meta.story({ args: { book: null } });
export const RateLimited = meta.story({ args: { book: null, bookFetchStatus: "rate_limited" } });
