import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Button } from "./button";
import { userEvent } from "@testing-library/user-event";

describe("Button", () => {
    it("指定された名前で描画される", () => {
        render(<Button>ボタン</Button>);

        expect(screen.getByRole("button", { name: "ボタン" })).toBeInTheDocument();
    });

    it("クリックするとonClickが1回呼び出される", async () => {
        // Arrange
        const user = userEvent.setup();
        const fn = vi.fn();
        render(<Button onClick={fn}>ボタン</Button>);

        // Act
        const button = screen.getByRole("button", { name: "ボタン" });
        await user.click(button);

        // Assert
        expect(fn).toHaveBeenCalledTimes(1);
    });

    it("無効状態ではクリックしてもonClickが呼び出されない", async () => {
        // Arrange：準備
        const user = userEvent.setup();
        const fn = vi.fn();

        render(
            <Button disabled onClick={fn}>
                ボタン
            </Button>,
        );

        const button = screen.getByRole("button", { name: "ボタン" });

        // Assert：無効状態の検証
        expect(button).toBeDisabled();

        // Act：操作
        await user.click(button);

        // Assert：結果の検証
        expect(fn).not.toHaveBeenCalled();
    });

    it("Tabキーでフォーカスできる", async () => {
        // Arrange
        const user = userEvent.setup();
        render(<Button>ボタン</Button>);
        const button = screen.getByRole("button", { name: "ボタン" });
        expect(button).not.toHaveFocus();

        // Act
        await user.tab();

        // Assert
        expect(button).toHaveFocus();
    });

    it.each([
        { label: "Enter", key: "{Enter}" },
        { label: "Space", key: " " },
    ])("$labelキーでonClickが1回呼び出される", async ({ key }) => {
        // Arrange
        const user = userEvent.setup();
        const fn = vi.fn();

        render(<Button onClick={fn}>ボタン</Button>);

        const button = screen.getByRole("button", { name: "ボタン" });

        // Act
        await user.tab();
        expect(button).toHaveFocus();
        await user.keyboard(key);

        // Assert
        expect(fn).toHaveBeenCalledTimes(1);
    });
});
