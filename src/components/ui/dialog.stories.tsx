import preview from "../../../.storybook/preview";

import { Button } from "./button";
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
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
            <DialogTrigger render={<Button />}>手紙を削除する</DialogTrigger>
            <DialogContent>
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
