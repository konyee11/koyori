import preview from "../../../.storybook/preview";

import { Button } from "./button";
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogBody,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "./dialog";

const meta = preview.meta({
    title: "UI/Dialog",
    component: Dialog,
});

export const Default = meta.story({
    render: () => (
        <Dialog>
            <DialogTrigger render={<Button />}>詳細を見る</DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>書籍の詳細</DialogTitle>
                    <DialogDescription>書籍の基本情報を表示します。</DialogDescription>
                </DialogHeader>
                <DialogBody>
                    <p>あなたの一冊が、誰かの次の一冊に。</p>
                    <p>手紙を通じて、新しい読書体験をつないでいきます。</p>
                </DialogBody>
            </DialogContent>
        </Dialog>
    ),
});

export const Confirmation = meta.story({
    render: () => (
        <Dialog disablePointerDismissal>
            <DialogTrigger render={<Button />}>手紙を削除する</DialogTrigger>
            <DialogContent showCloseButton={false}>
                <DialogHeader>
                    <DialogTitle>手紙を削除しますか？</DialogTitle>
                    <DialogDescription>この操作は取り消せません。</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <DialogClose render={<Button variant="outline" />}>キャンセル</DialogClose>
                    <DialogClose render={<Button variant="destructive" />}>削除する</DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    ),
});

export const LongContent = meta.story({
    render: () => (
        <Dialog>
            <DialogTrigger render={<Button />}>開く</DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>長文の表示確認</DialogTitle>
                    <DialogDescription>本文のスクロールを確認します</DialogDescription>
                </DialogHeader>
                <DialogBody>
                    {Array.from({ length: 100 }, (_, index) => (
                        <p key={index}>あなたの一冊が、誰かの次の一冊に。</p>
                    ))}
                </DialogBody>
                <DialogFooter>
                    <DialogClose render={<Button variant="outline" />}>閉じる</DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    ),
});

export const PreventOutsideDismissal = meta.story({
    render: () => (
        <Dialog disablePointerDismissal>
            <DialogTrigger render={<Button />}>手紙を開く</DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>届いた手紙</DialogTitle>
                    <DialogDescription>おすすめの一冊が届きました</DialogDescription>
                </DialogHeader>
                <DialogBody>
                    <p>あなたの一冊が、誰かの次の一冊に。</p>
                </DialogBody>
            </DialogContent>
        </Dialog>
    ),
});
