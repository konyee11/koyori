"use client";

import { useLogout } from "@/features/auth/hooks/use-logout";

export function LogoutButton() {
    const { isSubmitting, errorMessage, handleLogout } = useLogout();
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
