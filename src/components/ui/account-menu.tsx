"use client";

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { CircleAlertIcon, UserRoundIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLogout } from "@/features/auth/hooks/use-logout";

export function AccountMenu() {
    const { isSubmitting, errorMessage, handleLogout } = useLogout();

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon" />}
                aria-label="アカウント"
            >
                <UserRoundIcon aria-hidden="true" />
            </DropdownMenuTrigger>

            <DropdownMenuContent>
                <DropdownMenuItem
                    closeOnClick={false}
                    onClick={handleLogout}
                    disabled={isSubmitting}
                >
                    {isSubmitting ? "ログアウト中..." : "ログアウト"}
                </DropdownMenuItem>

                {errorMessage && (
                    <div role="alert" className="flex items-start gap-2 px-3 py-2 text-error">
                        <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                        <p>{errorMessage}</p>
                    </div>
                )}

                <DropdownMenuSeparator />

                <DropdownMenuItem disabled>退会手続きへ進む</DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
