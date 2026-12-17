"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useRef, type MouseEvent } from "react";
import { flushSync } from "react-dom";

import { useMotionPreference } from "@/components/providers/motion-preference-provider";
import { motionDuration } from "@/lib/motion";
import { Button } from "./button";
import "./theme-toggle.css";

// Magic UI Animated Theme Toggler の円形マスク。分数倍率でもスナップショットと
// 中心・半径が一致するよう、スクロールバーを含むビューポートに対する割合を使う。
function getRevealClipPath(button: HTMLButtonElement) {
    const rect = button.getBoundingClientRect();
    const width = window.innerWidth;
    const height = window.innerHeight;
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
    const center = `${(x / width) * 100}% ${(y / height) * 100}%`;
    const radiusPercent = (radius / (Math.hypot(width, height) / Math.SQRT2)) * 100;

    return [`circle(0% at ${center})`, `circle(${radiusPercent}% at ${center})`];
}

export function ThemeToggle() {
    const { resolvedTheme, setTheme } = useTheme();
    const { effectiveEnabled } = useMotionPreference();
    const cancelReveal = useRef<(() => void) | null>(null);

    useEffect(() => {
        return () => cancelReveal.current?.();
    }, [effectiveEnabled]);

    async function handleToggle(event: MouseEvent<HTMLButtonElement>) {
        const root = document.documentElement;
        if (resolvedTheme !== "light" && resolvedTheme !== "dark") return;
        if (root.dataset.themeTransition === "active") return;

        const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
        if (
            !effectiveEnabled ||
            typeof document.startViewTransition !== "function" ||
            typeof root.animate !== "function" ||
            typeof KeyframeEffect === "undefined" ||
            !("pseudoElement" in KeyframeEffect.prototype) ||
            ("activeViewTransition" in document && document.activeViewTransition)
        ) {
            setTheme(nextTheme);
            return;
        }

        const clipPath = getRevealClipPath(event.currentTarget);
        let transition: ViewTransition | undefined;
        let animation: Animation | undefined;
        let applied = false;

        function applyTheme() {
            if (applied) return;
            setTheme(nextTheme);
            applied = true;
        }

        function cleanup() {
            if (cancelReveal.current !== cancel) return;
            cancelReveal.current = null;
            animation?.cancel();
            delete root.dataset.themeTransition;
        }

        function cancel() {
            transition?.skipTransition();
            applyTheme();
            cleanup();
        }

        cancelReveal.current = cancel;
        root.dataset.themeTransition = "active";
        try {
            transition = document.startViewTransition(() => {
                if (cancelReveal.current !== cancel) return;
                flushSync(applyTheme);
                if (!root.classList.contains(nextTheme)) transition?.skipTransition();
            });

            await Promise.all([
                transition.updateCallbackDone,
                transition.ready.then(() => {
                    if (cancelReveal.current !== cancel) return;
                    animation = root.animate(
                        { clipPath },
                        {
                            duration: motionDuration.signature,
                            easing: "ease-in-out",
                            fill: "forwards",
                            pseudoElement: "::view-transition-new(root)",
                        },
                    );
                }),
                transition.finished,
            ]);
        } catch {
            if (cancelReveal.current !== cancel) return;
            transition?.skipTransition();
            applyTheme();
        } finally {
            cleanup();
        }
    }

    return (
        <Button
            variant="ghost"
            size="icon"
            onClick={handleToggle}
            type="button"
            aria-label="テーマを切り替える"
        >
            <MoonIcon className="dark:hidden" aria-hidden="true" />
            <SunIcon className="hidden dark:block" aria-hidden="true" />
        </Button>
    );
}
