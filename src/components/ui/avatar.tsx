"use client";

import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";
import { cn } from "cn";

function Avatar({ className, ...props }: AvatarPrimitive.Root.Props) {
    const classes = cn("inline-flex size-8 shrink-0 overflow-hidden rounded-full");

    return (
        <AvatarPrimitive.Root
            className={
                typeof className === "function"
                    ? (state) => cn(classes, className(state))
                    : cn(classes, className)
            }
            {...props}
        />
    );
}

function AvatarImage({ className, ...props }: AvatarPrimitive.Image.Props) {
    const classes = cn("size-full object-cover");

    return (
        <AvatarPrimitive.Image
            className={
                typeof className === "function"
                    ? (state) => cn(classes, className(state))
                    : cn(classes, className)
            }
            {...props}
        />
    );
}

function AvatarFallback({ className, ...props }: AvatarPrimitive.Fallback.Props) {
    const classes = cn("flex size-full items-center justify-center bg-muted text-muted-foreground");

    return (
        <AvatarPrimitive.Fallback
            className={
                typeof className === "function"
                    ? (state) => cn(classes, className(state))
                    : cn(classes, className)
            }
            {...props}
        />
    );
}

export { Avatar, AvatarImage, AvatarFallback };
