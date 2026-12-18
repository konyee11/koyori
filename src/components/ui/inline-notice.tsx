import { cva } from "class-variance-authority";
import { cn } from "cn";
import { CheckIcon, CircleAlertIcon, InfoIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

const noticeVariants = cva("flex min-w-0 flex-col gap-2 rounded-md wrap-anywhere", {
    variants: {
        variant: {
            success: "bg-success-background text-success",
            warning: "bg-warning-background text-warning",
            error: "bg-error-background text-error",
            neutral: "bg-info-background text-foreground",
        },
    },
});

const noticeIcons = {
    success: CheckIcon,
    warning: CircleAlertIcon,
    error: CircleAlertIcon,
    neutral: InfoIcon,
};

type InlineNoticeProps = ComponentProps<"div"> & {
    variant?: keyof typeof noticeIcons;
    heading: ReactNode;
    compact?: boolean;
};

function InlineNotice({
    variant = "neutral",
    heading,
    compact = false,
    children,
    className,
    ...props
}: InlineNoticeProps) {
    const Icon = noticeIcons[variant];

    const hasChildren = children != null && typeof children !== "boolean" && children !== "";

    return (
        <div
            {...props}
            data-slot="inline-notice"
            className={cn(noticeVariants({ variant }), compact ? "p-3" : "p-4", className)}
        >
            <div
                className={cn(
                    "flex items-start gap-2 leading-(--leading-label)",
                    compact
                        ? "text-(length:--text-small) font-medium"
                        : "text-(length:--text-body) font-bold",
                )}
            >
                <Icon
                    aria-hidden="true"
                    className={cn(
                        "shrink-0 text-muted-foreground",
                        // 複数行でも先頭行の中央にアイコンを揃える。
                        compact ? "size-4 mt-[calc((1lh-1rem)/2)]" : "mt-0.5 size-5",
                    )}
                />
                <div className="min-w-0">{heading}</div>
            </div>
            {hasChildren && (
                <div className="text-(length:--text-small) leading-(--leading-label)">
                    {children}
                </div>
            )}
        </div>
    );
}

export { InlineNotice };
