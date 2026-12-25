"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { ToggleButton } from "@/components/ui/toggle-button";
import type { GetReadingRecordsInput } from "@/features/reading/types";
import { getLibraryHref } from "../library-params";

export function LibrarySourceFilter({
    status,
    source,
}: Pick<GetReadingRecordsInput, "status" | "source">) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();

    return (
        <ToggleButton
            type="button"
            pressed={source === "letter"}
            disabled={isPending}
            onPressedChange={(pressed) => {
                // URLを正本とし、絞り込みだけを変更して1ページ目へ戻る。
                // replaceにより絞り込み操作だけの履歴を増やさない。
                startTransition(() => {
                    router.replace(getLibraryHref(status, pressed ? "letter" : "all", 1));
                });
            }}
        >
            手紙からの出会い
        </ToggleButton>
    );
}
