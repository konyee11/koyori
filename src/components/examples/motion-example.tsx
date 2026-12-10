"use client";

import { useState } from "react";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react";

import { Button } from "../ui/button";

import { motionDuration, motionEasing } from "@/lib/motion.ts";

export function MotionExample() {
    const [isVisible, setIsVisible] = useState(true);

    const shouldReduceMotion = useReducedMotion();

    const duration = (shouldReduceMotion ? motionDuration.instant : motionDuration.slow) / 1000;

    return (
        <div className="flex flex-col items-center gap-4">
            <MotionConfig reducedMotion="user">
                <div className="flex h-40 items-center justify-center">
                    <AnimatePresence>
                        {isVisible && (
                            <motion.div
                                className="rounded-lg border bg-card p-6 text-card-foreground shadow-sm"
                                initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 20 }}
                                animate={{
                                    opacity: 1,
                                    y: 0,
                                    transition: {
                                        type: "tween",
                                        ease: motionEasing.enter,
                                        duration,
                                    },
                                }}
                                exit={{
                                    opacity: 0,
                                    y: shouldReduceMotion ? 0 : 20,
                                    transition: {
                                        type: "tween",
                                        ease: motionEasing.exit,
                                        duration,
                                    },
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
