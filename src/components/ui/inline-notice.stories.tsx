import { useState } from "react";

import preview from "../../../.storybook/preview";
import { Button } from "./button";
import { InlineNotice } from "./inline-notice";

const meta = preview.meta({ title: "UI/InlineNotice", component: InlineNotice });

export const Variants = meta.story({
    render: () => (
        <div className="grid w-full max-w-100 gap-4">
            <InlineNotice variant="success" heading="登録しました">
                本棚に追加されました。
            </InlineNotice>
            <InlineNotice variant="warning" heading="送信結果を確認できませんでした">
                現在の送信状況を確認してから再操作してください。
            </InlineNotice>
            <InlineNotice variant="error" heading="保存できませんでした">
                入力内容は保持されています。通信状況を確認して、もう一度お試しください。
            </InlineNotice>
            <InlineNotice heading="お知らせ">登録内容は後から変更できます。</InlineNotice>
        </div>
    ),
});

export const NarrowWithLongContent = meta.story({
    render: () => (
        <InlineNotice
            className="w-full max-w-64"
            variant="warning"
            heading="送信結果を確認できませんでした。現在の送信状況を確認してください"
        >
            結果が確認できるまで、送信し直さずにお待ちください。確認用の識別名
            ReadingNotesForOurNextBookClubMeetingWithoutSpaces
        </InlineNotice>
    ),
});

export const DynamicStatus = meta.story({
    render: function Render() {
        const [saved, setSaved] = useState(false);

        return (
            <div className="grid w-full max-w-100 justify-items-start gap-4">
                <Button type="button" onClick={() => setSaved(true)}>
                    保存する
                </Button>
                <div role="status" aria-atomic="true" className="w-full">
                    {saved && (
                        <InlineNotice variant="success" heading="保存しました">
                            読書の記録を更新しました。
                        </InlineNotice>
                    )}
                </div>
            </div>
        );
    },
});

export const Compact = meta.story({
    render: () => (
        <div className="grid w-full max-w-100 gap-4">
            <InlineNotice
                compact
                variant="error"
                role="alert"
                heading="メールアドレスまたはパスワードが正しくありません。"
            />
            <InlineNotice
                compact
                variant="error"
                className="max-w-64"
                heading="サーバーに接続できませんでした。時間をおいてお試しください。"
            />
        </div>
    ),
});
