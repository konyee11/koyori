"use client";

import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { CheckIcon } from "lucide-react";

const toggleButtonVariants = cva([
    // Layout
    "group/toggle-button inline-flex items-center justify-center gap-2 min-h-11 min-w-11",

    // Appearance
    "rounded-full border px-3",
    // OFF
    "not-data-disabled:not-data-pressed:bg-background",
    "not-data-disabled:not-data-pressed:text-foreground",
    "not-data-disabled:not-data-pressed:border-border",
    //On
    "not-data-disabled:data-pressed:bg-muted",
    "not-data-disabled:data-pressed:text-primary",
    "not-data-disabled:data-pressed:border-transparent",

    // Typography
    "font-normal text-(length:--text-small) leading-(--leading-label) tracking-(--tracking-label)",

    // Focus
    "outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",

    // Disabled
    "disabled:pointer-events-none",
    "data-disabled:bg-disabled-background",
    "data-disabled:text-disabled-foreground",
    "data-disabled:border-disabled-border",

    // Motion
    "motion-safe:transition-[background-color,color,border-color,box-shadow,scale]",
    "motion-safe:duration-(--motion-normal)",
    "motion-safe:ease-(--ease-move)",
    "motion-safe:not-data-disabled:active:scale-[0.98]",
]);

type ToggleButtonProps = TogglePrimitive.Props & VariantProps<typeof toggleButtonVariants>;

function ToggleButton({ className, children, ...props }: ToggleButtonProps) {
    const classes = toggleButtonVariants();

    return (
        <TogglePrimitive
            {...props}
            data-slot="toggle-button"
            className={
                typeof className === "function"
                    ? (state) => cn(classes, className(state))
                    : cn(classes, className)
            }
        >
            <CheckIcon
                aria-hidden="true"
                className="size-5 shrink-0 -translate-x-3.5 opacity-0 group-data-pressed/toggle-button:translate-x-0 group-data-pressed/toggle-button:opacity-100 motion-safe:transition-[translate,opacity] motion-safe:duration-(--motion-normal) motion-safe:ease-move"
            />
            <span className="-translate-x-3.5 group-data-pressed/toggle-button:translate-x-0 motion-safe:transition-transform motion-safe:duration-(--motion-normal) motion-safe:ease-move">
                {children}
            </span>
        </TogglePrimitive>
    );
}

export { ToggleButton };
