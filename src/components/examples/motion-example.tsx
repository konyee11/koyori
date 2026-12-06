"use client";

import { useState } from "react";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react";

import { Button } from "../ui/button";

export function MotionExample() {
    const [isVisible, setIsVisible] = useState(true);

    const shouldReduceMotion = useReducedMotion();

    return (
        <div className="flex flex-col items-center gap-4">
            <MotionConfig reducedMotion="user">
                <div className="flex h-40 items-center justify-center">
                    <AnimatePresence>
                        {isVisible && (
                            <motion.div
                                className="rounded-lg border bg-card p-6 text-card-foreground shadow-sm"
                                initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: shouldReduceMotion ? 0 : 20 }}
                                transition={{
                                    type: "tween",
                                    duration: 0.35,
                                    ease: "easeOut",
                                }}
                            >
                                Hello, Motion!
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                <Button onClick={() => setIsVisible((prev) => !prev)}>
                    {isVisible ? "非表示にする" : "表示する"}
                </Button>
            </MotionConfig>
        </div>
    );
}
