import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ToggleButton } from "@/components/ui/toggle-button.tsx";

describe("ToggleButton", () => {
    it("指定した名前のボタンがOFF状態で表示される", () => {
        render(<ToggleButton>手紙からの出会い</ToggleButton>);

        const button = screen.getByRole("button", { name: "手紙からの出会い" });

        expect(button).toBeInTheDocument();
        expect(button).toHaveAttribute("aria-pressed", "false");
    });

    it("defaultPressedを指定すると初期状態がONになる", () => {
        render(<ToggleButton defaultPressed>手紙からの出会い</ToggleButton>);

        const button = screen.getByRole("button", { name: "手紙からの出会い" });

        expect(button).toBeInTheDocument();
        expect(button).toHaveAttribute("aria-pressed", "true");
    });

    it("クリックするたびに選択状態が切り替わる", async () => {
        const user = userEvent.setup();
        render(<ToggleButton>手紙からの出会い</ToggleButton>);

        const button = screen.getByRole("button", { name: "手紙からの出会い" });
        expect(button).toHaveAttribute("aria-pressed", "false");

        await user.click(button);
        expect(button).toHaveAttribute("aria-pressed", "true");

        await user.click(button);
        expect(button).toHaveAttribute("aria-pressed", "false");
    });

    it("キーボードで選択状態を切り替えられる", async () => {
        const user = userEvent.setup();
        render(<ToggleButton>手紙からの出会い</ToggleButton>);

        const button = screen.getByRole("button", { name: "手紙からの出会い" });
        expect(button).toHaveAttribute("aria-pressed", "false");
        expect(button).not.toHaveFocus();

        await user.tab();
        expect(button).toHaveFocus();

        await user.keyboard("{Enter}");
        expect(button).toHaveFocus();
        expect(button).toHaveAttribute("aria-pressed", "true");

        await user.keyboard(" ");
        expect(button).toHaveFocus();
        expect(button).toHaveAttribute("aria-pressed", "false");
    });

    it("無効状態ではクリックしても選択状態が変化しない", async () => {
        const user = userEvent.setup();
        const handlePressedChange = vi.fn();
        render(
            <ToggleButton disabled onPressedChange={handlePressedChange}>
                手紙からの出会い
            </ToggleButton>,
        );

        const button = screen.getByRole("button", { name: "手紙からの出会い" });
        expect(button).toBeDisabled();
        expect(button).toHaveAttribute("aria-pressed", "false");

        await user.click(button);
        expect(handlePressedChange).not.toHaveBeenCalled();
        expect(button).toHaveAttribute("aria-pressed", "false");
    });

    it("コールバックが正しく呼び出される", async () => {
        const user = userEvent.setup();
        const handlePressedChange = vi.fn();
        render(<ToggleButton onPressedChange={handlePressedChange}>手紙からの出会い</ToggleButton>);

        const button = screen.getByRole("button", { name: "手紙からの出会い" });

        expect(handlePressedChange).not.toHaveBeenCalled();

        await user.click(button);
        expect(handlePressedChange).toHaveBeenCalledTimes(1);
        expect(handlePressedChange).toHaveBeenNthCalledWith(1, true, expect.anything());

        await user.click(button);
        expect(handlePressedChange).toHaveBeenCalledTimes(2);
        expect(handlePressedChange).toHaveBeenNthCalledWith(2, false, expect.anything());
    });

    it("Controlled方式でも正しく選択状態を切り替えれる", async () => {
        const user = userEvent.setup();
        const setPressed = vi.fn();

        const { rerender } = render(
            <ToggleButton pressed={false} onPressedChange={setPressed}>
                手紙からの出会い
            </ToggleButton>,
        );

        const button = screen.getByRole("button", { name: "手紙からの出会い" });
        expect(button).toHaveAttribute("aria-pressed", "false");

        await user.click(button);

        expect(setPressed).toHaveBeenCalledTimes(1);
        expect(setPressed).toHaveBeenCalledWith(true, expect.anything());

        expect(button).toHaveAttribute("aria-pressed", "false");

        rerender(
            <ToggleButton pressed={true} onPressedChange={setPressed}>
                手紙からの出会い
            </ToggleButton>,
        );
        expect(button).toHaveAttribute("aria-pressed", "true");
    });

    it("チェックマークがスクリーンリーダーの読み上げ対象から除外されている", () => {
        render(<ToggleButton defaultPressed>手紙からの出会い</ToggleButton>);

        const button = screen.getByRole("button", { name: "手紙からの出会い" });
        const icon = button.querySelector("svg");

        expect(icon).toBeInTheDocument();
        expect(icon).toHaveAttribute("aria-hidden", "true");
    });
});
