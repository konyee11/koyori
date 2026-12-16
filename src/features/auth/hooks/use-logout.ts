"use client";

import { useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";

export function useLogout() {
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
                setErrorMessage("ログアウトに失敗しました。もう一度お試しください。");
                return;
            }

            window.location.replace("/login");
        } catch {
            setErrorMessage("通信エラーが発生しました。再度お試しください。");
        } finally {
            submittingRef.current = false;
            setIsSubmitting(false);
        }
    }

    return {
        isSubmitting,
        errorMessage,
        handleLogout,
    };
}
