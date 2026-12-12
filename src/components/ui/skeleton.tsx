import type { ComponentProps } from "react";
import { cn } from "cn";

type SkeletonProps = Omit<ComponentProps<"div">, "children" | "dangerouslySetInnerHTML">;

function Skeleton({ className, ...props }: SkeletonProps) {
    return (
        <div
            {...props}
            data-slot="skeleton"
            aria-hidden="true"
            className={cn("rounded-sm bg-muted motion-safe:animate-pulse", className)}
        />
    );
}

export { Skeleton };
