"use client";

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { cn } from "cn";

function DropdownMenu(props: MenuPrimitive.Root.Props) {
    return <MenuPrimitive.Root modal={false} {...props} />;
}

function DropdownMenuTrigger(props: MenuPrimitive.Trigger.Props) {
    return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

function DropdownMenuContent({ className, ...props }: MenuPrimitive.Popup.Props) {
    const classes = cn(
        // Layout
        "w-56 max-w-(--available-width)",
        "max-h-(--available-height) overflow-y-auto p-1",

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
        <MenuPrimitive.Portal data-slot="dropdown-menu-portal">
            <MenuPrimitive.Positioner
                data-slot="dropdown-menu-positioner"
                side="bottom"
                align="end"
                sideOffset={8}
                collisionPadding={16}
                className="z-50"
            >
                <MenuPrimitive.Popup
                    data-slot="dropdown-menu-content"
                    className={
                        typeof className === "function"
                            ? (state) => cn(classes, className(state))
                            : cn(classes, className)
                    }
                    {...props}
                />
            </MenuPrimitive.Positioner>
        </MenuPrimitive.Portal>
    );
}

function DropdownMenuItem({ className, ...props }: MenuPrimitive.Item.Props) {
    const classes = cn(
        "flex min-h-11 items-center gap-2 px-3 py-2",
        "rounded-sm cursor-pointer outline-none select-none",
        "data-highlighted:bg-muted",
        "data-disabled:pointer-events-none",
        "data-disabled:opacity-50",
    );

    return (
        <MenuPrimitive.Item
            data-slot="dropdown-menu-item"
            className={
                typeof className === "function"
                    ? (state) => cn(classes, className(state))
                    : cn(classes, className)
            }
            {...props}
        />
    );
}

function DropdownMenuSeparator({ className, ...props }: MenuPrimitive.Separator.Props) {
    const classes = cn("my-1 h-px bg-border-subtle");

    return (
        <MenuPrimitive.Separator
            data-slot="dropdown-menu-separator"
            className={
                typeof className === "function"
                    ? (state) => cn(classes, className(state))
                    : cn(classes, className)
            }
            {...props}
        />
    );
}

function DropdownMenuCheckboxItem({ className, ...props }: MenuPrimitive.CheckboxItem.Props) {
    const classes = cn(
        "flex min-h-11 items-center gap-2 px-3 py-2",
        "rounded-sm cursor-pointer outline-none select-none",
        "data-highlighted:bg-muted",
        "data-disabled:pointer-events-none",
        "data-disabled:opacity-50",
    );

    return (
        <MenuPrimitive.CheckboxItem
            data-slot="dropdown-menu-checkbox-item"
            className={
                typeof className === "function"
                    ? (state) => cn(classes, className(state))
                    : cn(classes, className)
            }
            {...props}
        />
    );
}

export {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuCheckboxItem,
};
