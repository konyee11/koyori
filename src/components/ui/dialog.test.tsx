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

type RenderDialogOptions = {
    disablePointerDismissal?: boolean;
    showCloseButton?: boolean;
};

function renderDialog({
    disablePointerDismissal = false,
    showCloseButton = true,
}: RenderDialogOptions = {}) {
    return render(
        <Dialog disablePointerDismissal={disablePointerDismissal}>
            <DialogTrigger render={<Button />}>手紙を削除する</DialogTrigger>
            <DialogContent showCloseButton={showCloseButton}>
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
    it("既定のトークンを合成し、呼び出し元の指定で個別に上書きできる", async () => {
        render(
            <Dialog defaultOpen>
                <DialogContent className="max-w-lg motion-safe:ease-in">
                    <DialogTitle className="text-primary">書籍の詳細</DialogTitle>
                    <DialogDescription className="leading-tight">
                        書誌情報を表示します。
                    </DialogDescription>
                </DialogContent>
            </Dialog>,
        );

        const popup = await screen.findByRole("dialog", { name: "書籍の詳細" });
        expect(popup).toHaveClass(
            "text-(length:--text-small)",
            "text-popover-foreground",
            "max-w-lg",
        );
        expect(popup).not.toHaveClass("max-w-(--container-compact)");
        expect(popup).toHaveClass("motion-safe:ease-in");
        expect(popup).not.toHaveClass("motion-safe:ease-(--ease-move)");
        expect(screen.getByRole("heading", { name: "書籍の詳細" })).toHaveClass(
            "text-(length:--text-heading)",
            "text-primary",
        );
        const description = screen.getByText("書誌情報を表示します。");
        expect(description).toHaveClass(
            "text-(length:--text-small)",
            "text-muted-foreground",
            "leading-tight",
        );
        expect(description).not.toHaveClass("leading-(--leading-body)");
    });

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

    it("背景をクリックするとDialogが閉じる", async () => {
        const user = userEvent.setup();
        renderDialog();

        const trigger = screen.getByRole("button", { name: "手紙を削除する" });
        await user.click(trigger);

        const dialog = screen.getByRole("dialog");
        expect(dialog).toBeInTheDocument();

        const overlay = document.querySelector<HTMLElement>('[data-slot="dialog-overlay"]');
        if (!overlay) {
            throw new Error("Dialog overlay not found");
        }

        await user.click(overlay);
        await waitFor(() => {
            expect(dialog).not.toBeInTheDocument();
        });
    });

    it("背景クリックによる閉鎖を無効化できる", async () => {
        const user = userEvent.setup();
        renderDialog({ disablePointerDismissal: true });

        const trigger = screen.getByRole("button", { name: "手紙を削除する" });
        await user.click(trigger);

        const dialog = screen.getByRole("dialog");
        expect(dialog).toBeInTheDocument();

        const overlay = document.querySelector<HTMLElement>('[data-slot="dialog-overlay"]');
        if (!overlay) {
            throw new Error("Dialog overlay not found");
        }

        await user.click(overlay);
        expect(dialog).toBeInTheDocument();
    });

    it("showCloseButtonがfalseの場合は閉じるボタンが表示されない", async () => {
        const user = userEvent.setup();
        renderDialog({ showCloseButton: false });

        const trigger = screen.getByRole("button", { name: "手紙を削除する" });
        await user.click(trigger);

        const dialog = screen.getByRole("dialog");
        expect(dialog).toBeInTheDocument();

        const closeButton = screen.queryByRole("button", { name: "閉じる" });
        expect(closeButton).toBeNull();
    });

    it("背景クリックによる閉鎖を無効化しても閉じるボタンで閉じられる", async () => {
        const user = userEvent.setup();
        renderDialog({ disablePointerDismissal: true });

        const trigger = screen.getByRole("button", { name: "手紙を削除する" });
        await user.click(trigger);

        const dialog = screen.getByRole("dialog");
        expect(dialog).toBeInTheDocument();

        const closeButton = screen.getByRole("button", { name: "閉じる" });
        expect(closeButton).toBeInTheDocument();

        await user.click(closeButton);
        await waitFor(() => {
            expect(dialog).not.toBeInTheDocument();
        });
    });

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

    it("背景クリックによる閉鎖を無効化してもEscapeキーで閉じられる", async () => {
        const user = userEvent.setup();
        renderDialog({ disablePointerDismissal: true, showCloseButton: false });

        const trigger = screen.getByRole("button", { name: "手紙を削除する" });
        await user.click(trigger);

        const dialog = screen.getByRole("dialog");
        expect(dialog).toBeInTheDocument();

        await waitFor(() => {
            expect(dialog.contains(document.activeElement)).toBe(true);
        });

        await user.keyboard("{Escape}");
        await waitFor(() => {
            expect(dialog).not.toBeInTheDocument();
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

    it("Shift+Tabキーを繰り返し押してもDialog内にフォーカスが維持される", async () => {
        const user = userEvent.setup();
        renderDialog();

        const trigger = screen.getByRole("button", { name: "手紙を削除する" });
        await user.click(trigger);

        const dialog = screen.getByRole("dialog");
        await waitFor(() => {
            expect(dialog).toBeInTheDocument();
            expect(dialog.contains(document.activeElement)).toBe(true);
        });

        for (let i = 0; i < 4; i++) {
            const previous = document.activeElement;

            await user.tab({ shift: true });

            await waitFor(() => {
                expect(dialog.contains(document.activeElement)).toBe(true);
                expect(document.activeElement).not.toBe(previous);
            });
        }
    });
});
