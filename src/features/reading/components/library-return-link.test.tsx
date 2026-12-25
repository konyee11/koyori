import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import type Link from "next/link";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LibraryReturnLink } from "./library-return-link";

const { back, preventDefault } = vi.hoisted(() => ({ back: vi.fn(), preventDefault: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ back }) }));
vi.mock("next/link", () => ({
    default: ({ onNavigate, children, href, ...props }: ComponentProps<typeof Link>) => (
        <a
            aria-label={props["aria-label"]}
            href={String(href)}
            onClick={(event) => {
                event.preventDefault();
                onNavigate?.({ preventDefault });
            }}
        >
            {children}
        </a>
    ),
}));

describe("本棚への戻るリンク", () => {
    const original = Object.getOwnPropertyDescriptor(window, "navigation");
    beforeEach(() => {
        vi.clearAllMocks();
    });
    afterEach(() => {
        if (original) Object.defineProperty(window, "navigation", original);
        else Reflect.deleteProperty(window, "navigation");
    });

    it.each([
        ["/library?tab=finished&source=letter&page=2", true],
        ["/books/search", false],
        ["https://example.invalid/library", false],
        [null, false],
    ] as const)("直前の履歴が%sの場合、必要なときだけ履歴を戻す", (previous, shouldGoBack) => {
        Object.defineProperty(window, "navigation", {
            configurable: true,
            value: {
                currentEntry: { index: 1 },
                entries: () => [
                    { url: previous ? new URL(previous, window.location.origin).href : null },
                    { url: window.location.href },
                ],
            },
        });
        render(<LibraryReturnLink status="finished" />);
        const link = screen.getByRole("link", { name: "本棚に戻る" });
        expect(link).toHaveAttribute("href", "/library?tab=finished&source=all&page=1");
        fireEvent.click(link);

        expect(back).toHaveBeenCalledTimes(shouldGoBack ? 1 : 0);
        expect(preventDefault).toHaveBeenCalledTimes(shouldGoBack ? 1 : 0);
    });

    it("Navigation APIがない場合も通常の本棚リンクを利用する", () => {
        Object.defineProperty(window, "navigation", { configurable: true, value: undefined });
        render(<LibraryReturnLink status="want_to_read" />);
        const link = screen.getByRole("link", { name: "本棚に戻る" });
        expect(link).toHaveAttribute("href", "/library?tab=want-to-read&source=all&page=1");
        fireEvent.click(link);
        expect(back).not.toHaveBeenCalled();
        expect(preventDefault).not.toHaveBeenCalled();
    });
});
