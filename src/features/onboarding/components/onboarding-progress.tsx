export function OnboardingProgress({ step }: { step: 1 | 2 }) {
    const label = `STEP ${step} / 2`;
    const status = step === 1 ? "STEP 1が現在、STEP 2は未到達" : "STEP 1は完了、STEP 2が現在";

    return (
        <div
            role="progressbar"
            aria-label="初回設定の進捗"
            aria-valuemin={1}
            aria-valuemax={2}
            aria-valuenow={step}
            aria-valuetext={`${label}。${status}`}
            className="flex items-center gap-2.5 text-(length:--text-small) text-muted-foreground"
        >
            <div aria-hidden="true" className="flex shrink-0 gap-2">
                <span className="h-1 w-9 rounded-full bg-primary" />
                <span
                    className={
                        step === 2
                            ? "h-1 w-9 rounded-full bg-primary"
                            : "h-1 w-9 rounded-full bg-border"
                    }
                />
            </div>
            <span>{label}</span>
        </div>
    );
}
