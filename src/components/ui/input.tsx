"use client";

import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "cn";

function Input({ className, ...props }: InputPrimitive.Props) {
    const classes = cn(
        // Layout
        "min-h-11 min-w-0 w-full px-3 py-2",

        // Appearance
        "rounded-sm border border-border bg-card",

        // Typography
        "text-(length:--text-body) leading-(--leading-body) tracking-(--tracking-body) text-foreground",

        // Placeholder
        "placeholder:text-muted-foreground",

        // Focus
        "outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",

        // Invalid
        "aria-invalid:border-error",

        // Disabled
        "disabled:bg-disabled-background disabled:text-disabled-foreground disabled:border-disabled-border",

        // Motion
        "motion-safe:transition-[background-color,color,border-color,box-shadow] motion-safe:duration-(--motion-fast) motion-safe:ease-(--ease-move)",
    );

    return (
        <InputPrimitive
            {...props}
            data-slot="input"
            className={
                typeof className === "function"
                    ? (state) => cn(classes, className(state))
                    : cn(classes, className)
            }
        />
    );
}

export { Input };
