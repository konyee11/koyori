import { cn } from "cn";
import { LoaderCircleIcon } from "lucide-react";

function Spinner({ className, spinning = true }: { className?: string; spinning?: boolean }) {
    return (
        <LoaderCircleIcon
            aria-hidden="true"
            className={cn("size-4", spinning && "motion-safe:animate-spin", className)}
        />
    );
}

export { Spinner };
