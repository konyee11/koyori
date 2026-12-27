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

            // ビューポート上端と固定領域上端の間に、フォーカスした項目を表示する。
            const { top, height } = actions.getBoundingClientRect();
            if (height === 0) return;

            const focusMargin = 8;
            const visibleBottom = Math.min(window.innerHeight, top) - focusMargin;
            const targetRect = target.getBoundingClientRect();

            if (targetRect.top < focusMargin || targetRect.height > visibleBottom - focusMargin) {
                window.scrollBy(0, targetRect.top - focusMargin);
            } else if (targetRect.bottom > visibleBottom) {
                window.scrollBy(0, targetRect.bottom - visibleBottom);
            }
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
