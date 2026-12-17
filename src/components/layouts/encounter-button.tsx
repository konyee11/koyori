"use client";

import { CircleAlertIcon } from "lucide-react";

import { BrandSymbol } from "@/components/ui/brand-symbol";
import { useMotionPreference } from "@/components/providers/motion-preference-provider";

import "./encounter-button.css";

type LetterCount = 0 | 1 | 2 | 3;

export type EncounterState =
    | { status: "unconnected" }
    | { status: "loading" }
    | { status: "error" }
    | {
          status: "success";
          remainingCount: LetterCount | null;
          canReceive: boolean | null;
      };

type EncounterButtonProps = {
    state: EncounterState;
};

export function EncounterButton({ state }: EncounterButtonProps) {
    const { effectiveEnabled } = useMotionPreference();

    const count = state.status === "success" ? state.remainingCount : null;

    const canReceive = state.status === "success" ? state.canReceive : null;

    const countLabel = count === null ? "手紙の残数不明" : `残り${count}通`;

    const eligibilityLabel =
        canReceive === null ? "新規受信資格不明" : canReceive ? "新規受信可能" : "新規受信不可";

    const description =
        state.status === "loading"
            ? "受信状態を確認中"
            : state.status === "error"
              ? "受信状態の取得に失敗しました"
              : `${countLabel}、${eligibilityLabel}`;

    const marker =
        state.status === "loading" ? "…" : count === null ? "?" : count === 0 ? null : count;

    return (
        <span className="relative top-[0.5px] block size-[70px] shrink-0" title={description}>
            {canReceive === true && (
                <span aria-hidden="true">
                    <span
                        className="encounter-halo-glow"
                        data-animated={effectiveEnabled}
                        data-empty={count === 0}
                    />

                    <span className="absolute inset-[3px] rounded-full border border-[#b18538]/60 dark:border-[#d6b775]/60" />
                </span>
            )}

            <span className="navigation-icon absolute top-[10.5px] left-[9px]">
                <BrandSymbol
                    remainingCount={count}
                    animated={effectiveEnabled && count !== null && count > 0}
                />
            </span>

            <span
                aria-hidden="true"
                data-loading={state.status === "loading"}
                className="encounter-marker absolute top-[20px] left-[73px] flex h-[17px] items-center text-xs font-bold"
            >
                {state.status === "error" ? <CircleAlertIcon className="size-[14px]" /> : marker}
            </span>

            <span className="sr-only" role="status">
                {description}
            </span>
        </span>
    );
}
