import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ThemeToggle } from "./theme-toggle";

const mocks = vi.hoisted(() => ({
    useTheme: vi.fn(),
    setTheme: vi.fn(),
    useMotionPreference: vi.fn(),
}));

vi.mock("@/components/providers/motion-preference-provider", () => ({
    useMotionPreference: mocks.useMotionPreference,
}));

vi.mock("next-themes", () => ({
    useTheme: mocks.useTheme,
}));

beforeEach(() => {
    vi.resetAllMocks();
    mocks.useMotionPreference.mockReturnValue({ effectiveEnabled: true });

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

describe("テーマ切り替えの円形演出", () => {
    const root = document.documentElement;

    function setupTransition() {
        const ready = Promise.withResolvers<void>();
        const finished = Promise.withResolvers<void>();
        const skipTransition = vi.fn();
        const cancel = vi.fn();
        const animate = vi.fn(() => ({ cancel }));
        const start = vi.fn((update: () => void) => {
            update();
            return {
                ready: ready.promise,
                updateCallbackDone: Promise.resolve(),
                finished: finished.promise,
                skipTransition,
            };
        });
        Object.defineProperty(document, "startViewTransition", {
            configurable: true,
            value: start,
        });
        Object.defineProperty(root, "animate", { configurable: true, value: animate });
        vi.stubGlobal(
            "KeyframeEffect",
            class {
                get pseudoElement() {
                    return null;
                }
            },
        );
        mocks.setTheme.mockImplementation((theme: string) => root.classList.add(theme));
        const view = render(<ThemeToggle />);
        const button = screen.getByRole("button", { name: "テーマを切り替える" });
        return { button, view, start, animate, cancel, skipTransition, ready, finished };
    }

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        Reflect.deleteProperty(document, "startViewTransition");
        Reflect.deleteProperty(document, "activeViewTransition");
        Reflect.deleteProperty(root, "animate");
        root.classList.remove("dark", "light");
        delete root.dataset.themeTransition;
    });

    it("準備完了後にボタン中心から最遠隅まで600msで広げ、完了まで連打を抑止する", async () => {
        const { button, start, animate, cancel, ready, finished } = setupTransition();
        vi.stubGlobal("innerWidth", 400);
        vi.stubGlobal("innerHeight", 400);
        // 中心 (240, 80) から左下隅までの距離は 400px。400px 四方の円の基準半径と一致する。
        vi.spyOn(button, "getBoundingClientRect").mockReturnValue(new DOMRect(218, 58, 44, 44));
        button.focus();
        fireEvent.click(button);
        fireEvent.click(button);
        expect(start).toHaveBeenCalledOnce();
        expect(animate).not.toHaveBeenCalled();
        expect(root.dataset.themeTransition).toBe("active");
        await act(async () => ready.resolve());
        expect(animate).toHaveBeenCalledWith(
            { clipPath: ["circle(0% at 60% 20%)", "circle(100% at 60% 20%)"] },
            {
                duration: 600,
                easing: "ease-in-out",
                fill: "forwards",
                pseudoElement: "::view-transition-new(root)",
            },
        );
        fireEvent.click(button);
        expect(mocks.setTheme).toHaveBeenCalledOnce();
        await act(async () => finished.resolve());
        expect(root.dataset.themeTransition).toBeUndefined();
        expect(cancel).toHaveBeenCalledOnce();
        expect(button).toHaveFocus();
    });

    it.each(["動きを減らす設定", "疑似要素非対応", "他の遷移中"])(
        "%s では即時反映する",
        (reason) => {
            const { button, start, view } = setupTransition();
            if (reason === "動きを減らす設定") {
                mocks.useMotionPreference.mockReturnValue({ effectiveEnabled: false });
                view.rerender(<ThemeToggle />);
            } else if (reason === "疑似要素非対応") {
                vi.stubGlobal("KeyframeEffect", class {});
            } else {
                Object.defineProperty(document, "activeViewTransition", {
                    configurable: true,
                    value: {},
                });
            }
            fireEvent.click(button);
            expect(start).not.toHaveBeenCalled();
            expect(mocks.setTheme).toHaveBeenCalledWith("dark");
            expect(root.dataset.themeTransition).toBeUndefined();
        },
    );

    it.each(["start", "ready", "animate", "finished"])(
        "%s の失敗でもテーマを1回反映し、操作を再開できる",
        async (stage) => {
            const { button, start, animate, ready, finished } = setupTransition();
            const fail = () => {
                throw new Error("fixture");
            };
            if (stage === "start") start.mockImplementationOnce(fail);
            if (stage === "animate") animate.mockImplementationOnce(fail);
            fireEvent.click(button);
            await act(async () => {
                if (stage === "ready") ready.reject(new Error("fixture"));
                else ready.resolve();
                if (stage === "finished") finished.reject(new Error("fixture"));
                else finished.resolve();
            });
            expect(mocks.setTheme).toHaveBeenCalledOnce();
            expect(mocks.setTheme).toHaveBeenCalledWith("dark");
            expect(root.dataset.themeTransition).toBeUndefined();
            await act(async () => {
                fireEvent.click(button);
            });
            expect(start).toHaveBeenCalledTimes(2);
        },
    );

    it("演出中のアンマウントで実行中のアニメーションと遷移を破棄する", async () => {
        const { button, view, ready, finished, cancel, skipTransition } = setupTransition();
        fireEvent.click(button);
        await act(async () => ready.resolve());
        view.unmount();
        expect(skipTransition).toHaveBeenCalledOnce();
        expect(cancel).toHaveBeenCalledOnce();
        expect(root.dataset.themeTransition).toBeUndefined();
        await act(async () => finished.resolve());
        expect(cancel).toHaveBeenCalledOnce();
    });

    it("準備中に破棄された遷移の応答が次の演出に干渉しない", async () => {
        const first = setupTransition();
        fireEvent.click(first.button);
        first.view.unmount();
        const next = setupTransition();
        fireEvent.click(next.button);
        await act(async () => {
            first.ready.resolve();
            first.finished.resolve();
        });
        expect(next.animate).not.toHaveBeenCalled();
        expect(root.dataset.themeTransition).toBe("active");
        await act(async () => {
            next.ready.resolve();
            next.finished.resolve();
        });
        expect(next.animate).toHaveBeenCalledOnce();
        expect(root.dataset.themeTransition).toBeUndefined();
    });
});
