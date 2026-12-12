import { useState } from "react";

import preview from "../../../.storybook/preview";
import { Button } from "./button";
import { InlineLoading } from "./inline-loading";

const meta = preview.meta({ title: "UI/InlineLoading", component: InlineLoading });

export const Default = meta.story({});

export const CustomLabel = meta.story({
    args: {
        className: "max-w-56",
        label: "読書会の共有リストを取得中です… ReadingNotesForOurNextBookClubMeetingWithoutSpaces",
    },
});

export const LoadMore = meta.story({
    render: function Render() {
        const [phase, setPhase] = useState<"ready" | "loading" | "complete">("ready");
        return (
            <div className="grid w-full max-w-90 gap-4">
                <ul className="grid gap-2">
                    <li>夜の図書室</li>
                    <li>窓辺の読書会</li>
                    {phase === "complete" && <li>雨の日の本棚</li>}
                </ul>
                <div role="status">
                    {phase === "loading" && <InlineLoading label="次の書籍を読み込み中…" />}
                    {phase === "complete" && "書籍を1冊追加しました。"}
                </div>
                <Button
                    type="button"
                    variant="outline"
                    disabled={phase === "complete"}
                    onClick={() => setPhase(phase === "ready" ? "loading" : "complete")}
                >
                    {phase === "loading" ? "取得完了を表示" : "続きを読み込む"}
                </Button>
            </div>
        );
    },
});
