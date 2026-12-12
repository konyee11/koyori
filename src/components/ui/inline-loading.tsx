import type { ComponentProps } from "react";
import { cn } from "cn";

import { Spinner } from "./spinner";

type InlineLoadingProps = ComponentProps<"div"> & {
    label?: string;
};

function InlineLoading({ className, label = "読み込み中…", ...props }: InlineLoadingProps) {
    return (
        <div
            {...props}
            data-slot="inline-loading"
            className={cn(
                "flex min-w-0 items-center justify-center gap-2 wrap-anywhere text-muted-foreground",
                className,
            )}
        >
            <Spinner className="shrink-0" />
            <div className="text-(length:--text-small) leading-(--leading-label)">{label}</div>
        </div>
    );
}

export { InlineLoading };
