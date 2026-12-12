import { RefreshCwIcon } from "lucide-react";
import { useState } from "react";
import preview from "../../../.storybook/preview";

import { Button } from "./button";

const meta = preview.meta({
    title: "UI/Button",
    component: Button,
    args: {
        children: "手紙を送る",
    },
});

export const Default = meta.story({});

export const Outline = meta.story({
    args: {
        variant: "outline",
    },
});

export const Destructive = meta.story({
    args: {
        variant: "destructive",
        children: "削除する",
    },
});

export const Disabled = meta.story({
    args: {
        disabled: true,
    },
});

export const Invalid = meta.story({
    args: {
        variant: "outline",
        "aria-invalid": true,
    },
});

function LoadingExample() {
    const [loading, setLoading] = useState(false);

    return (
        <div className="flex flex-wrap items-center gap-4">
            <Button
                loading={loading}
                loadingLabel="手紙を送信しています…"
                onClick={() => setLoading(true)}
            >
                送信する
            </Button>
            <Button size="sm" variant="outline" loading={loading} onClick={() => setLoading(true)}>
                保存する
            </Button>
            <Button
                variant="destructive"
                loading={loading}
                loadingLabel="削除しています…"
                onClick={() => setLoading(true)}
            >
                確認した手紙を削除する
            </Button>
            <Button
                size="icon"
                variant="ghost"
                aria-label="同期"
                loading={loading}
                loadingLabel="同期しています…"
                onClick={() => setLoading(true)}
            >
                <RefreshCwIcon aria-hidden="true" />
            </Button>
            <Button variant="ghost" onClick={() => setLoading(false)}>
                処理をリセット
            </Button>
        </div>
    );
}

export const Loading = meta.story({
    render: () => <LoadingExample />,
});

function SmallTargetsExample() {
    const [selected, setSelected] = useState<string>();

    return (
        <div className="grid w-fit grid-cols-2 gap-x-2">
            {["左上", "右上", "左下", "右下"].map((position) => (
                <Button
                    key={position}
                    size="sm"
                    variant="outline"
                    onClick={() => setSelected(position)}
                >
                    {position}
                </Button>
            ))}
            <output className="col-span-2">選択：{selected ?? "なし"}</output>
        </div>
    );
}

export const SmallTargets = meta.story({
    render: () => <SmallTargetsExample />,
});

export const Variants = meta.story({
    render: () => (
        <div className="flex flex-wrap gap-4">
            <Button>送信する</Button>
            <Button variant="outline">詳細を見る</Button>
            <Button variant="ghost">閉じる</Button>
            <Button variant="destructive">削除する</Button>
            <Button variant="destructive-ghost">登録を解除する</Button>
        </div>
    ),
});

export const Sizes = meta.story({
    render: () => (
        <div className="flex flex-wrap items-center gap-4">
            <Button size="sm">手紙を送る</Button>
            <Button size="default">手紙を送る</Button>
            <Button size="lg">手紙を送る</Button>
            <Button size="icon" aria-label="同期">
                <RefreshCwIcon aria-hidden="true" />
            </Button>
        </div>
    ),
});
