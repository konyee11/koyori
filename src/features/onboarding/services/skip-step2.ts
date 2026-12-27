import { skipOnboardingStep } from "@/features/onboarding/services/skip-onboarding-step";

export async function skipOnboardingStep2(userId: string): Promise<void> {
    return skipOnboardingStep(userId, "step2");
}
