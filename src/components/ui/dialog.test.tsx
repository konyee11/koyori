import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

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

function renderDialog() {
    return render(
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
        </Dialog>,
    );
}

describe("Dialog", () => {
    it("初期状態ではDialogが閉じている", () => {
        // Arrange
        renderDialog();

        // Assert
        const trigger = screen.getByRole("button", { name: "手紙を削除する" });
        const dialog = screen.queryByRole("dialog");
        expect(trigger).toBeInTheDocument();
        expect(dialog).not.toBeInTheDocument();
    });

    it("TriggerをクリックするとDialogが開く", async () => {
        // Arrange
        const user = userEvent.setup();
        renderDialog();
        const trigger = screen.getByRole("button", { name: "手紙を削除する" });

        // Act
        await user.click(trigger);

        // Assert
        const dialog = screen.getByRole("dialog");
        expect(dialog).toBeInTheDocument();
    });

    it("Dialogにタイトルと説明文が関連付けられている", async () => {
        // Arrange
        const user = userEvent.setup();
        renderDialog();

        const trigger = screen.getByRole("button", { name: "手紙を削除する" });

        // Act
        await user.click(trigger);

        // Assert
        const dialog = screen.getByRole("dialog");
        expect(dialog).toHaveAccessibleName("手紙を削除しますか？");
        expect(dialog).toHaveAccessibleDescription("この操作は取り消せません。");
    });

    it("Dialogを開くと内部にフォーカスが移動する", async () => {
        // Arrange
        const user = userEvent.setup();
        renderDialog();
        const trigger = screen.getByRole("button", { name: "手紙を削除する" });

        // Act
        await user.click(trigger);

        // Assert
        const dialog = screen.getByRole("dialog");
        await waitFor(() => {
            expect(dialog.contains(document.activeElement)).toBe(true);
        });
    });

    it.each(["閉じる", "キャンセル", "削除する"])(
        "%sボタンをクリックするとDialogが閉じる",
        async (name) => {
            // Arrange
            const user = userEvent.setup();
            renderDialog();

            const trigger = screen.getByRole("button", { name: "手紙を削除する" });

            await user.click(trigger);

            const dialog = screen.getByRole("dialog");
            expect(dialog).toBeInTheDocument();

            const button = screen.getByRole("button", { name });

            // Act
            await user.click(button);

            // Assert
            await waitFor(() => {
                expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
            });
        },
    );

    it("EscapeキーでDialogを閉じる", async () => {
        const user = userEvent.setup();
        renderDialog();

        const trigger = screen.getByRole("button", { name: "手紙を削除する" });
        await user.click(trigger);

        const dialog = screen.getByRole("dialog");
        expect(dialog).toBeInTheDocument();

        await waitFor(() => {
            expect(dialog.contains(document.activeElement)).toBe(true);
        });

        await user.keyboard("{Escape}");

        await waitFor(() => {
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        });
    });

    it("Dialogを閉じるとTriggerにフォーカスがもどる", async () => {
        const user = userEvent.setup();
        renderDialog();

        const trigger = screen.getByRole("button", { name: "手紙を削除する" });

        await user.tab();
        expect(trigger).toHaveFocus();
        await user.keyboard("{Enter}");

        const dialog = screen.getByRole("dialog");

        await waitFor(() => {
            expect(dialog).toBeInTheDocument();
            expect(dialog.contains(document.activeElement)).toBe(true);
        });

        await user.keyboard("{Escape}");
        await waitFor(() => {
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
            expect(trigger).toHaveFocus();
        });
    });

    it("Tabキーを繰り返し押してもDialog内にフォーカスが維持される", async () => {
        // Arrange
        const user = userEvent.setup();
        renderDialog();

        const trigger = screen.getByRole("button", { name: "手紙を削除する" });
        await user.click(trigger);

        const dialog = screen.getByRole("dialog");
        await waitFor(() => {
            expect(dialog).toBeInTheDocument();
            expect(dialog.contains(document.activeElement)).toBe(true);
        });

        // Act & Assert
        for (let i = 0; i < 4; i++) {
            const previous = document.activeElement;

            await user.tab();

            await waitFor(() => {
                expect(dialog.contains(document.activeElement)).toBe(true);
                expect(document.activeElement).not.toBe(previous);
            });
        }
    });
});
