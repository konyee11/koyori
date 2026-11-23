
"use client";

import { useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";

export function LogoutButton() {
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");
    const submittingRef = useRef(false);

    async function handleLogout() {
        if (submittingRef.current) return;

        submittingRef.current = true;
        setIsSubmitting(true);
        setErrorMessage("");

        try {
            const { error } = await authClient.signOut();

            if (error) {
                setErrorMessage(
                    "ログアウトに失敗しました。もう一度お試しください。"
                );
                return;
            }

            window.location.replace("/login");
        } catch {
            setErrorMessage(
                "通信エラーが発生しました。もう一度お試しください。"
            );
        } finally {
            submittingRef.current = false;
            setIsSubmitting(false);
        }
    }

    return (
        <div>
            <button
                type="button"
                onClick={handleLogout}
                disabled={isSubmitting}
                className="rounded-lg border border-stone-300 px-4 py-2 text-sm hover:bg-stone-100 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-stone-800"
            >
                {isSubmitting ? "ログアウト中..." : "ログアウト"}
            </button>

            {errorMessage && (
                <p role="alert" className="mt-2 text-sm text-red-600">
                    {errorMessage}
                </p>
            )}
        </div>
    );
}
