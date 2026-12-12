import { cva } from "class-variance-authority";
import { cn } from "cn";
import { CheckIcon, CircleAlertIcon, InfoIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

const noticeVariants = cva("flex min-w-0 flex-col gap-2 rounded-md p-4 wrap-anywhere", {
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
};

function InlineNotice({
    variant = "neutral",
    heading,
    children,
    className,
    ...props
}: InlineNoticeProps) {
    const Icon = noticeIcons[variant];

    return (
        <div
            {...props}
            data-slot="inline-notice"
            className={cn(noticeVariants({ variant }), className)}
        >
            <div className="flex items-start gap-2 text-(length:--text-body) leading-(--leading-label) font-bold">
                <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0">{heading}</div>
            </div>
            {children == null ? null : (
                <div className="text-(length:--text-small) leading-(--leading-label)">
                    {children}
                </div>
            )}
        </div>
    );
}

export { InlineNotice };
