import { z } from "zod";

export const completeOnboardingStep2Schema = z
    .array(z.uuid().toLowerCase())
    .min(1)
    .max(10)
    .refine((ids) => new Set(ids).size === ids.length, { message: "IDが重複しています。" });
