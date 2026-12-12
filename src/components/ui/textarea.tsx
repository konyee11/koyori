import type { ComponentProps } from "react";
import { cn } from "cn";

function Textarea({ className, ...props }: ComponentProps<"textarea">) {
    return (
        <textarea
            {...props}
            data-slot="textarea"
            className={cn(
                // Layout
                "min-h-28 min-w-0 w-full px-3 py-2 field-sizing-content resize-y supports-[field-sizing:content]:resize-none",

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
                className,
            )}
        />
    );
}

export { Textarea };
