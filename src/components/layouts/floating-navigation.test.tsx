import type { ComponentProps, ReactNode } from "react";
import { render as renderUI, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePathname } from "next/navigation";

import type { EncounterState } from "./encounter-button";
import { FloatingNavigation } from "./floating-navigation";
import { NavigationGuardProvider } from "@/components/providers/navigation-guard-provider";

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), motion: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: vi.fn() }));
vi.mock("@/components/providers/motion-preference-provider", () => ({
    useMotionPreference: mocks.motion,
}));
vi.mock("next/link", () => ({
    default: ({
        onNavigate,
        ...props
    }: ComponentProps<"a"> & {
        onNavigate: (event: { preventDefault: () => void }) => void;
    }) => (
        <a
            {...props}
            onClick={(event) => {
                event.preventDefault();
                const preventDefault = vi.fn();
                onNavigate({ preventDefault });
                if (!preventDefault.mock.calls.length) mocks.navigate(props.href);
            }}
        />
    ),
}));

beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(usePathname).mockReturnValue("/receive");
    mocks.motion.mockReturnValue({ effectiveEnabled: true });
});

function render(ui: ReactNode) {
    return renderUI(ui, { wrapper: NavigationGuardProvider });
}

const unconnected = { status: "unconnected" } as const;

describe("FloatingNavigation", () => {
    it.each([
        ["/letters", "page", "/letters"],
        ["/receive", "page", "/receive"],
        ["/library", "page", "/library"],
        ["/letters/recommendations/a", "location", "/letters"],
        ["/library/a", "location", "/library"],
        ["/receive/detail", "location", "/receive"],
    ])("%sの現在地を表示し、入口の再選択だけを抑止する", async (pathname, current, href) => {
        vi.mocked(usePathname).mockReturnValue(pathname);
        const user = userEvent.setup();
        render(<FloatingNavigation state={unconnected} />);
        const link = screen.getByRole("link", { current });
        expect(link).toHaveAttribute("href", href);
        await user.click(link);
        await user.keyboard("{Enter}");
        expect(link).toHaveFocus();
        if (pathname === href) {
            expect(mocks.navigate).not.toHaveBeenCalled();
        } else {
            expect(mocks.navigate).toHaveBeenCalledWith(href);
            expect(mocks.navigate).toHaveBeenCalledTimes(2);
        }
    });

    it.each(["/letters-old", "/library2", "/settings", "/profile"])(
        "%sでは強調しない",
        (pathname) => {
            vi.mocked(usePathname).mockReturnValue(pathname);
            const { container } = render(<FloatingNavigation state={unconnected} />);
            expect(container.querySelector("[aria-current]")).toBeNull();
            expect(container.querySelector(".navigation-indicator")).not.toBeVisible();
        },
    );

    it("手紙、出会い、本棚の順にTabで移動し、異なる入口に遷移できる", async () => {
        const user = userEvent.setup();
        render(<FloatingNavigation state={unconnected} />);
        expect(screen.getByRole("navigation", { name: "メインナビゲーション" })).toBeVisible();
        for (const name of [/^手紙/, /^出会い/, /^本棚/]) {
            await user.tab();
            expect(screen.getByRole("link", { name })).toHaveFocus();
            await user.keyboard("{Enter}");
        }
        expect(mocks.navigate.mock.calls).toEqual([["/letters"], ["/library"]]);
    });
});

describe("出会いの状態", () => {
    it.each([0, 1, 2, 3] as const)(
        "残り%i通の紙は上段から着色し、資格に応じてHaloだけを変える",
        (count) => {
            const view = (canReceive: boolean) => (
                <FloatingNavigation
                    state={{ status: "success", remainingCount: count, canReceive }}
                />
            );
            const { container, rerender } = render(view(false));
            const papers = container.querySelectorAll(".navigation-icon svg path");
            expect(papers).toHaveLength(3);
            // シンボルの描画順は下段、中段、上段。
            papers.forEach((paper, index) => {
                expect(paper).toHaveAttribute(
                    "fill",
                    count >= 3 - index ? "var(--symbol-active-fill)" : "#738995",
                );
            });
            expect(container.querySelector(".encounter-marker")?.textContent).toBe(
                count ? String(count) : "",
            );
            expect(container.querySelector(".encounter-halo-glow")).toBeNull();
            expect(screen.getByRole("status")).toHaveTextContent(`残り${count}通、新規受信不可`);
            rerender(view(true));
            expect(screen.getByRole("status")).toHaveTextContent(`残り${count}通、新規受信可能`);
            expect(container.querySelector(".encounter-halo-glow")).toHaveAttribute(
                "data-empty",
                String(count === 0),
            );
            expect(container.querySelectorAll("animateTransform")).toHaveLength(count ? 2 : 0);
        },
    );

    const cases: [EncounterState, string, string][] = [
        [unconnected, "?", "手紙の残数不明、新規受信資格不明"],
        [{ status: "loading" }, "…", "受信状態を確認中"],
        [{ status: "error" }, "", "受信状態の取得に失敗しました"],
        [
            { status: "success", remainingCount: null, canReceive: true },
            "?",
            "手紙の残数不明、新規受信可能",
        ],
        [
            { status: "success", remainingCount: 1, canReceive: null },
            "1",
            "残り1通、新規受信資格不明",
        ],
    ];
    it.each(cases)("%jを0件と区別し、リンクだけで操作できる", (state, marker, description) => {
        const { container } = render(<FloatingNavigation state={state} />);
        const link = screen.getByRole("link", { name: /^出会い/ });
        expect(link).toHaveAccessibleName(expect.stringContaining(description));
        expect(link).toHaveAttribute("href", "/receive");
        expect(link.querySelector("button")).toBeNull();
        expect(container.querySelector(".encounter-marker")?.textContent).toBe(marker);
        expect(Boolean(container.querySelector(".encounter-marker svg"))).toBe(
            state.status === "error",
        );
        expect(Boolean(container.querySelector(".encounter-halo-glow"))).toBe(
            state.status === "success" && state.canReceive === true,
        );
    });

    it("装飾停止時も残数・金色・Halo・現在地を保つ", () => {
        mocks.motion.mockReturnValue({ effectiveEnabled: false });
        const { container } = render(
            <FloatingNavigation
                state={{ status: "success", remainingCount: 2, canReceive: true }}
            />,
        );
        expect(screen.getByRole("navigation")).toHaveAttribute("data-animated", "false");
        expect(container.querySelector(".encounter-halo-glow")).toHaveAttribute(
            "data-animated",
            "false",
        );
        expect(container.querySelector("animateTransform")).toBeNull();
        expect(container.querySelectorAll('path[fill="var(--symbol-active-fill)"]')).toHaveLength(
            2,
        );
        expect(screen.getByRole("link", { current: "page" })).toHaveAccessibleName(/残り2通/);
    });
});
