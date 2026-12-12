"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { XIcon } from "lucide-react";

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
    return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
    return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
    return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
    return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({ className, ...props }: DialogPrimitive.Backdrop.Props) {
    return (
        <DialogPrimitive.Backdrop
            data-slot="dialog-overlay"
            className={cn(
                "fixed inset-0 isolate z-50 bg-black/40",
                "motion-safe:data-open:animate-in motion-safe:data-open:fade-in-0 motion-safe:data-open:duration-(--motion-normal)",
                "motion-safe:data-closed:animate-out motion-safe:data-closed:fade-out-0 motion-safe:data-closed:duration-(--motion-fast) motion-safe:ease-(--ease-move)",
                className,
            )}
            {...props}
        />
    );
}

function DialogContent({
    className,
    children,
    showCloseButton = true,
    ...props
}: DialogPrimitive.Popup.Props & {
    showCloseButton?: boolean;
}) {
    return (
        <DialogPortal>
            <DialogOverlay />
            <DialogPrimitive.Popup
                data-slot="dialog-content"
                className={cn(
                    // Layout
                    "fixed top-1/2 left-1/2 z-50 -translate-x-1/2 -translate-y-1/2",
                    "flex flex-col w-[calc(100%-2rem)] max-w-(--container-compact) max-h-[min(45rem,calc(100dvh-2rem))] p-6 gap-4",

                    // Appearance
                    "rounded-xl bg-popover ring-1 ring-foreground/10 outline-none",

                    // Typography
                    "text-(length:--text-small) leading-(--leading-body) tracking-(--tracking-body) text-popover-foreground",

                    // Motion
                    "motion-safe:ease-(--ease-move)",
                    // Open
                    "motion-safe:data-open:animate-in",
                    "motion-safe:data-open:fade-in-0",
                    "motion-safe:data-open:zoom-in-97",
                    "motion-safe:data-open:duration-(--motion-normal)",
                    // Close
                    "motion-safe:data-closed:animate-out",
                    "motion-safe:data-closed:fade-out-0",
                    "motion-safe:data-closed:zoom-out-97",
                    "motion-safe:data-closed:duration-(--motion-fast)",

                    // Close button spacing
                    showCloseButton && "*:data-[slot=dialog-header]:pr-11",

                    className,
                )}
                {...props}
            >
                {children}
                {showCloseButton && (
                    <DialogPrimitive.Close
                        data-slot="dialog-close"
                        render={
                            <Button
                                variant="ghost"
                                className="absolute top-4 right-4"
                                size="icon"
                            />
                        }
                    >
                        <XIcon />
                        <span className="sr-only">閉じる</span>
                    </DialogPrimitive.Close>
                )}
            </DialogPrimitive.Popup>
        </DialogPortal>
    );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
    return (
        <div
            data-slot="dialog-header"
            className={cn("flex flex-col gap-2 shrink-0", className)}
            {...props}
        />
    );
}

function DialogBody({ className, ...props }: React.ComponentProps<"div">) {
    return (
        <div
            data-slot="dialog-body"
            className={cn("min-h-0 overflow-y-auto", className)}
            {...props}
        />
    );
}

function DialogFooter({
    className,
    showCloseButton = false,
    children,
    ...props
}: React.ComponentProps<"div"> & {
    showCloseButton?: boolean;
}) {
    return (
        <div
            data-slot="dialog-footer"
            className={cn(
                "flex flex-col-reverse shrink-0 gap-2 sm:flex-row sm:justify-end",
                className,
            )}
            {...props}
        >
            {children}
            {showCloseButton && (
                <DialogPrimitive.Close render={<Button variant="outline" />}>
                    閉じる
                </DialogPrimitive.Close>
            )}
        </div>
    );
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
    return (
        <DialogPrimitive.Title
            data-slot="dialog-title"
            className={cn(
                "font-heading text-(length:--text-heading) leading-(--leading-heading) tracking-(--tracking-heading) font-normal",
                className,
            )}
            {...props}
        />
    );
}

function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
    return (
        <DialogPrimitive.Description
            data-slot="dialog-description"
            className={cn(
                "text-(length:--text-small) leading-(--leading-body) tracking-(--tracking-body) text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
                className,
            )}
            {...props}
        />
    );
}

export {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogBody,
    DialogOverlay,
    DialogPortal,
    DialogTitle,
    DialogTrigger,
};
