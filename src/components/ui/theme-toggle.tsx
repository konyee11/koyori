"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";

import { Button } from "./button";

export function ThemeToggle() {
    const { resolvedTheme, setTheme } = useTheme();

    function handleToggle() {
        if (resolvedTheme === "dark") {
            setTheme("light");
        } else if (resolvedTheme === "light") {
            setTheme("dark");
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
