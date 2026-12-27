"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import "./onboarding-bottom-actions.css";

export function OnboardingBottomActions({ children }: { children: ReactNode }) {
    const actionsRef = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const actions = actionsRef.current;
        const screen = actions?.parentElement;
        if (!actions || !screen) return;

        const root = document.documentElement;
        const updateScrollPadding = () => {
            root.style.setProperty("--onboarding-actions-height", `${actions.offsetHeight}px`);
        };

        const revealKeyboardFocus = (event: FocusEvent) => {
            const target = event.target;
            if (
                !(target instanceof HTMLElement) ||
                actions.contains(target) ||
                !target.matches(":focus-visible")
            )
                return;

            // ビューポート内にある項目でも、固定領域の下に隠れている場合は表示位置を戻す。
            const { top, height } = actions.getBoundingClientRect();
            if (height === 0 || top >= window.innerHeight) return;

            const overlap = target.getBoundingClientRect().bottom + 8 - top;
            if (overlap > 0) window.scrollBy(0, overlap);
        };

        updateScrollPadding();
        const observer =
            typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateScrollPadding);
        observer?.observe(actions);
        screen.addEventListener("focusin", revealKeyboardFocus);
        return () => {
            observer?.disconnect();
            screen.removeEventListener("focusin", revealKeyboardFocus);
            root.style.removeProperty("--onboarding-actions-height");
        };
    }, []);

    return (
        <div
            ref={actionsRef}
            role="group"
            aria-label="初回設定の操作"
            className="onboarding-bottom-actions mx-auto mt-auto flex w-full flex-col gap-1 bg-background sm:max-w-[400px]"
        >
            {children}
        </div>
    );
}
