import { skipOnboardingStep } from "@/features/onboarding/services/skip-onboarding-step";

export async function skipOnboardingStep1(userId: string): Promise<void> {
    return skipOnboardingStep(userId, "step1");
}
