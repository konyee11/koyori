import { cn } from "cn";
import { CircleAlertIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

type ErrorStateProps = ComponentProps<"div"> & {
    heading: ReactNode;
    description: ReactNode;
};

function ErrorState({ heading, description, children, className, ...props }: ErrorStateProps) {
    return (
        <div
            {...props}
            data-slot="error-state"
            className={cn(
                "grid w-full min-w-0 max-w-90 gap-2 rounded-md bg-background p-4 wrap-anywhere text-foreground",
                className,
            )}
        >
            <div className="flex min-w-0 items-start gap-2 justify-self-center text-lg leading-(--leading-heading) font-bold">
                <CircleAlertIcon
                    aria-hidden="true"
                    className="mt-0.5 size-5 shrink-0 text-muted-foreground"
                />
                <div className="min-w-0">{heading}</div>
            </div>
            <div className="text-(length:--text-small) leading-(--leading-label) text-muted-foreground">
                {description}
            </div>
            {children}
        </div>
    );
}

export { ErrorState };
