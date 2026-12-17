"use client";

import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { cn } from "cn";

function Popover(props: PopoverPrimitive.Root.Props) {
    return <PopoverPrimitive.Root modal={false} {...props} />;
}

function PopoverTrigger(props: PopoverPrimitive.Trigger.Props) {
    return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

function PopoverContent({ className, ...props }: PopoverPrimitive.Popup.Props) {
    const classes = cn(
        // Layout
        "flex flex-col overflow-hidden",
        "max-w-(--available-width)",
        "max-h-(--available-height)",

        // Appearance
        "rounded-md bg-popover shadow-floating",
        "ring-1 ring-border-subtle outline-none",

        // Typography
        "text-popover-foreground text-(length:--text-small)",

        // Motion
        "origin-(--transform-origin)",
        "motion-safe:ease-(--ease-move)",
        "motion-safe:data-open:animate-in",
        "motion-safe:data-open:fade-in-0",
        "motion-safe:data-open:zoom-in-97",
        "motion-safe:data-open:duration-(--motion-fast)",
        "motion-safe:data-closed:animate-out",
        "motion-safe:data-closed:fade-out-0",
        "motion-safe:data-closed:zoom-out-97",
        "motion-safe:data-closed:duration-(--motion-fast)",
    );

    return (
        <PopoverPrimitive.Portal data-slot="popover-portal">
            <PopoverPrimitive.Positioner
                data-slot="popover-positioner"
                side="bottom"
                align="end"
                sideOffset={8}
                collisionPadding={16}
                className="z-50"
            >
                <PopoverPrimitive.Popup
                    data-slot="popover-content"
                    className={
                        typeof className === "function"
                            ? (state) => cn(classes, className(state))
                            : cn(classes, className)
                    }
                    {...props}
                />
            </PopoverPrimitive.Positioner>
        </PopoverPrimitive.Portal>
    );
}

const PopoverTitle = PopoverPrimitive.Title;

export { Popover, PopoverTrigger, PopoverContent, PopoverTitle };
