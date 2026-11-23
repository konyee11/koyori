"use client";

import { useRef, useState } from "react";

import { skipOnboardingStep1Action } from "@/features/onboarding/actions/skip-step1";

export function SkipStep1Button() {
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");
    const submittingRef = useRef(false);

    async function handleClick() {
        if (submittingRef.current) return;

        submittingRef.current = true;
        setIsSubmitting(true);
        setErrorMessage("");

        try {
            const result = await skipOnboardingStep1Action();

            if (!result.success) {
                setErrorMessage(result.message);
                return;
            }

            window.location.replace("/receive");
        } catch {
            setErrorMessage(
                "通信エラーが発生しました。ページを再読み込みしてお試しください。"
            );
        } finally {
            submittingRef.current = false;
            setIsSubmitting(false);
        }
    }

    return (
        <div className="flex flex-col items-center gap-3">
            <button
                type="button"
                onClick={handleClick}
                disabled={isSubmitting}
                className="rounded-lg border border-stone-300 px-6 py-3 text-sm font-medium hover:bg-stone-100 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-stone-800"
            >
                {isSubmitting
                    ? "処理中..."
                    : "後で登録する（スキップ）"}
            </button>

            {errorMessage && (
                <p role="alert" className="text-sm text-red-600">
                    {errorMessage}
                </p>
            )}
        </div>
    );
}