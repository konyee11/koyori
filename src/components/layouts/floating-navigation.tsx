"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useMotionPreference } from "@/components/providers/motion-preference-provider";
import { EncounterButton, type EncounterState } from "./encounter-button";

import "./floating-navigation.css";
import { useConfirmNavigation } from "@/components/providers/navigation-guard-provider.tsx";

const entries = [
    { href: "/letters", label: "手紙", icon: "letter" },
    { href: "/receive", label: "出会い", icon: "encounter" },
    { href: "/library", label: "本棚", icon: "books" },
] as const;

export function FloatingNavigation({ state }: { state: EncounterState }) {
    const confirmNavigation = useConfirmNavigation();

    const pathname = usePathname();
    const { effectiveEnabled } = useMotionPreference();
    const current = entries.findIndex(
        ({ href }) => pathname === href || pathname.startsWith(`${href}/`),
    );

    return (
        <nav
            aria-label="メインナビゲーション"
            className="floating-navigation"
            data-animated={effectiveEnabled}
        >
            {entries.map(({ href, label, icon }, index) => {
                const exact = pathname === href;

                return (
                    <Link
                        key={href}
                        href={href}
                        prefetch={href === "/library" ? false : undefined}
                        className={icon === "encounter" ? "navigation-center" : "navigation-side"}
                        aria-current={exact ? "page" : current === index ? "location" : undefined}
                        onNavigate={(event) => {
                            // 同じ画面への再遷移、または離脱確認が拒否された場合は遷移を中止する
                            if (exact || !confirmNavigation()) {
                                event.preventDefault();
                            }
                        }}
                    >
                        <span className="navigation-label">{label}</span>
                        {icon === "encounter" ? (
                            <EncounterButton state={state} />
                        ) : (
                            <span aria-hidden="true" className={`navigation-icon ${icon}`} />
                        )}
                    </Link>
                );
            })}
            <span
                aria-hidden="true"
                className="navigation-indicator"
                hidden={current === -1}
                style={{ transform: `translateX(${Math.max(0, current) * 100}%)` }}
            />
        </nav>
    );
}
