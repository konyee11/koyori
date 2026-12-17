"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";

const STORAGE_KEY = "koyori-decorative-motion";
const CHANGE_EVENT = "koyori-decorative-motion-change";

let unsavedPreference: boolean | undefined;

function getEnabledSnapshot(): boolean {
    if (unsavedPreference !== undefined) {
        return unsavedPreference;
    }

    try {
        return localStorage.getItem(STORAGE_KEY) !== "false";
    } catch {
        return true;
    }
}

function getEnabledServerSnapshot(): boolean {
    return true;
}

function setEnabled(enabled: boolean): void {
    try {
        localStorage.setItem(STORAGE_KEY, String(enabled));
        unsavedPreference = undefined;
    } catch {
        unsavedPreference = enabled;
    }

    window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribeEnabled(onStoreChange: () => void) {
    function handleStorage(event: StorageEvent) {
        if (event.key === STORAGE_KEY || event.key === null) {
            onStoreChange();
        }
    }

    window.addEventListener("storage", handleStorage);
    window.addEventListener(CHANGE_EVENT, onStoreChange);

    return () => {
        window.removeEventListener("storage", handleStorage);
        window.removeEventListener(CHANGE_EVENT, onStoreChange);
    };
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function getReducedMotionSnapshot(): boolean {
    return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getReducedMotionServerSnapshot(): boolean {
    return true;
}

function subscribeReducedMotion(onStoreChange: () => void) {
    const media = window.matchMedia(REDUCED_MOTION_QUERY);

    media.addEventListener("change", onStoreChange);

    return () => {
        media.removeEventListener("change", onStoreChange);
    };
}

type MotionPreferenceContextValue = {
    enabled: boolean;
    setEnabled: (enabled: boolean) => void;
    effectiveEnabled: boolean;
};

const MotionPreferenceContext = createContext<MotionPreferenceContextValue | null>(null);

export function useMotionPreference() {
    const context = useContext(MotionPreferenceContext);

    if (context === null) {
        throw new Error("useMotionPreference must be used within MotionPreferenceProvider");
    }

    return context;
}

export function MotionPreferenceProvider({ children }: { children: ReactNode }) {
    const enabled = useSyncExternalStore(
        subscribeEnabled,
        getEnabledSnapshot,
        getEnabledServerSnapshot,
    );

    const reducedMotion = useSyncExternalStore(
        subscribeReducedMotion,
        getReducedMotionSnapshot,
        getReducedMotionServerSnapshot,
    );

    const effectiveEnabled = enabled && !reducedMotion;

    return (
        <MotionPreferenceContext.Provider value={{ enabled, setEnabled, effectiveEnabled }}>
            {children}
        </MotionPreferenceContext.Provider>
    );
}
