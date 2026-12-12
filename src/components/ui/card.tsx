import { cn } from "cn";
import type { ComponentProps } from "react";

function Card({ className, ...props }: ComponentProps<"div">) {
    return (
        <div
            {...props}
            data-slot="card"
            className={cn(
                "flex min-w-0 flex-col gap-3 rounded-md border border-border-subtle bg-card p-6 wrap-anywhere text-card-foreground shadow-soft",
                className,
            )}
        />
    );
}

export { Card };
