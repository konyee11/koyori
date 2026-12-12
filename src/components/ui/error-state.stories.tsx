import { useState } from "react";

import preview from "../../../.storybook/preview";
import { Button } from "./button";
import { ErrorState } from "./error-state";

const meta = preview.meta({ title: "UI/ErrorState", component: ErrorState });

export const Default = meta.story({
    render: () => (
        <ErrorState
            heading={<h2>読み込めませんでした</h2>}
            description="通信状況を確認してから、ページを開き直してください。"
        />
    ),
});

export const NarrowWithLongContent = meta.story({
    render: () => (
        <ErrorState
            className="max-w-64"
            heading={<h2>読書会で共有した読書の記録を読み込めませんでした</h2>}
            description="通信状況を確認してから、もう一度お試しください。共有された記録の名前は ReadingNotesForOurNextBookClubMeetingWithoutSpaces です。"
        />
    ),
});

export const Retry = meta.story({
    render: function Render() {
        const [recovered, setRecovered] = useState(false);

        if (recovered) {
            return (
                <h2 tabIndex={-1} ref={(heading) => heading?.focus()}>
                    読書の記録を読み込みました。
                </h2>
            );
        }

        return (
            <ErrorState
                heading={<h2>読み込めませんでした</h2>}
                description="通信状況を確認して、もう一度お試しください。"
            >
                <Button
                    type="button"
                    variant="outline"
                    className="text-primary"
                    onClick={() => setRecovered(true)}
                >
                    もう一度試す
                </Button>
            </ErrorState>
        );
    },
});
