"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import "./onboarding-bottom-actions.css";

export function OnboardingBottomActions({ children }: { children: ReactNode }) {
    const actionsRef = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const actions = actionsRef.current;
        if (!actions) return;

        const root = document.documentElement;
        const updateScrollPadding = () => {
            root.style.setProperty("--onboarding-actions-height", `${actions.offsetHeight}px`);
        };

        updateScrollPadding();
        const observer =
            typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateScrollPadding);
        observer?.observe(actions);
        return () => {
            observer?.disconnect();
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
