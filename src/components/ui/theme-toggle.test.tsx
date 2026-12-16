import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ThemeToggle } from "./theme-toggle";

const mocks = vi.hoisted(() => ({
    useTheme: vi.fn(),
    setTheme: vi.fn(),
}));

vi.mock("next-themes", () => ({
    useTheme: mocks.useTheme,
}));

beforeEach(() => {
    vi.clearAllMocks();

    mocks.useTheme.mockReturnValue({
        resolvedTheme: "light",
        setTheme: mocks.setTheme,
    });
});

describe("ThemeToggle", () => {
    it("アクセス可能な名前を持つボタンが表示される", () => {
        render(<ThemeToggle />);

        const button = screen.getByRole("button", {
            name: "テーマを切り替える",
        });

        expect(button).toBeInTheDocument();
        expect(button).toHaveAttribute("type", "button");
    });

    it("ライトテーマからダークテーマに切り替えられる", async () => {
        const user = userEvent.setup();

        render(<ThemeToggle />);

        const button = screen.getByRole("button", {
            name: "テーマを切り替える",
        });

        await user.click(button);

        expect(mocks.setTheme).toHaveBeenCalledTimes(1);
        expect(mocks.setTheme).toHaveBeenCalledWith("dark");
    });

    it("ダークテーマからライトテーマに切り替えられる", async () => {
        const user = userEvent.setup();

        mocks.useTheme.mockReturnValue({ resolvedTheme: "dark", setTheme: mocks.setTheme });

        render(<ThemeToggle />);

        const button = screen.getByRole("button", { name: "テーマを切り替える" });

        await user.click(button);

        expect(mocks.setTheme).toHaveBeenCalledTimes(1);
        expect(mocks.setTheme).toHaveBeenCalledWith("light");
    });

    it("テーマが未確定時にはsetThemeが呼び出されない", async () => {
        const user = userEvent.setup();

        mocks.useTheme.mockReturnValue({ resolvedTheme: undefined, setTheme: mocks.setTheme });

        render(<ThemeToggle />);

        const button = screen.getByRole("button", { name: "テーマを切り替える" });

        await user.click(button);

        expect(mocks.setTheme).not.toHaveBeenCalled();
    });

    it("Tabでフォーカスし、EnterとSpaceでそれぞれsetThemeが呼び出される", async () => {
        const user = userEvent.setup();

        render(<ThemeToggle />);

        const button = screen.getByRole("button", { name: "テーマを切り替える" });

        await user.tab();
        expect(button).toHaveFocus();

        await user.keyboard("{Enter}");
        expect(mocks.setTheme).toHaveBeenCalledTimes(1);
        expect(mocks.setTheme).toHaveBeenNthCalledWith(1, "dark");
        expect(button).toHaveFocus();

        await user.keyboard(" ");
        expect(mocks.setTheme).toHaveBeenCalledTimes(2);
        expect(mocks.setTheme).toHaveBeenNthCalledWith(2, "dark");
        expect(button).toHaveFocus();
    });
});
