"use client";

import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CircleAlertIcon, SparklesIcon, UserRoundIcon } from "lucide-react";
import { useLogout } from "@/features/auth/hooks/use-logout";

import { useMotionPreference } from "@/components/providers/motion-preference-provider";
import { useConfirmNavigation } from "@/components/providers/navigation-guard-provider.tsx";

type UserMenuProps = {
    name: string;
    image: string | null;
};

export function UserMenu({ name, image }: UserMenuProps) {
    const confirmNavigation = useConfirmNavigation();

    const { isSubmitting, errorMessage, handleLogout } = useLogout();
    const { enabled, setEnabled, effectiveEnabled } = useMotionPreference();

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon" />}
                aria-label="ユーザーメニュー"
            >
                <Avatar>
                    {image && <AvatarImage src={image} alt="" />}
                    <AvatarFallback>
                        <UserRoundIcon className="size-4" aria-hidden="true" />
                    </AvatarFallback>
                </Avatar>
            </DropdownMenuTrigger>

            <DropdownMenuContent>
                <div className="flex items-center gap-3 px-3 py-2">
                    <Avatar className="size-10">
                        {image && <AvatarImage src={image} alt="" />}
                        <AvatarFallback>
                            <UserRoundIcon className="size-5" aria-hidden="true" />
                        </AvatarFallback>
                    </Avatar>

                    <div className="min-w-0 wrap-anywhere font-medium">{name}</div>
                </div>

                <DropdownMenuSeparator />

                <DropdownMenuItem disabled>マイプロフィール</DropdownMenuItem>
                <DropdownMenuItem disabled>アカウント設定</DropdownMenuItem>
                <DropdownMenuItem disabled>ブロックしたユーザー</DropdownMenuItem>

                <DropdownMenuCheckboxItem
                    className="group"
                    checked={enabled}
                    onCheckedChange={setEnabled}
                >
                    <SparklesIcon className="size-4 shrink-0" aria-hidden="true" />

                    <span className="min-w-0">装飾アニメーション</span>

                    <span
                        aria-hidden="true"
                        className="ml-auto inline-flex h-4.5 w-8 shrink-0 items-center rounded-full bg-muted p-[3px] ring-1 ring-inset ring-border group-aria-checked:bg-primary motion-safe:transition-colors motion-safe:duration-(--motion-normal) motion-safe:ease-(--ease-move)"
                    >
                        <span className="block size-3 shrink-0 rounded-full bg-muted-foreground group-aria-checked:translate-x-3.5 group-aria-checked:bg-primary-foreground motion-safe:transition-[translate,background-color] motion-safe:duration-(--motion-normal) motion-safe:ease-(--ease-move)" />
                    </span>
                </DropdownMenuCheckboxItem>

                {enabled && !effectiveEnabled && (
                    <p className="px-3 pb-2 text-(length:--text-small) text-muted-foreground">
                        OSの設定によりアニメーションを抑制しています。
                    </p>
                )}

                <DropdownMenuSeparator />

                <DropdownMenuItem
                    closeOnClick={false}
                    onClick={() => {
                        if (!confirmNavigation()) return;
                        return handleLogout();
                    }}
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
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
