"use client";

import { Button } from "@/components/ui/button.tsx";
import { InlineNotice } from "@/components/ui/inline-notice.tsx";

type SkipStep1ButtonProps = {
    onSkip: () => void;
    disabled: boolean;
    isSkipping: boolean;
    errorMessage: string | null;
};

export function SkipStep1Button({
    onSkip,
    disabled,
    isSkipping,
    errorMessage,
}: SkipStep1ButtonProps) {
    return (
        <div className="flex flex-col items-center gap-3">
            <Button
                type="button"
                variant="ghost"
                className="font-normal text-muted-foreground"
                aria-label={isSkipping ? undefined : "後で登録する（スキップ）"}
                onClick={onSkip}
                disabled={disabled}
                loading={isSkipping}
                loadingLabel="スキップしています..."
            >
                後で登録する
            </Button>

            {errorMessage && (
                <InlineNotice variant="error" heading={errorMessage} role="alert" compact />
            )}
        </div>
    );
}
