"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/** 現在のURLを維持してサーバー側の取得処理を再実行する。 */
export function LibraryRefreshButton() {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();

    return (
        <Button
            type="button"
            variant="outline"
            size="sm"
            loading={isPending}
            loadingLabel="再取得中"
            onClick={() => startTransition(() => router.refresh())}
        >
            <RefreshCwIcon aria-hidden="true" />
            再取得
        </Button>
    );
}
