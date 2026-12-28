import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { user } from "@/db/auth-schema";
import { InvalidOnboardingStatusError } from "@/features/onboarding/errors";

/** 指定されたステップの本人だけを許可し、読書記録や名刺を変更せず初回設定を完了する。 */
export async function skipOnboardingStep(
    userId: string,
    requiredStatus: "step1" | "step2",
): Promise<void> {
    await db.transaction(async (tx) => {
        // 本人User行を先にロックし、現在の進捗を確認する。
        const [currentUser] = await tx
            .select({
                onboardingStatus: user.onboarding_status,
            })
            .from(user)
            .where(eq(user.id, userId))
            .for("update");

        if (!currentUser || currentUser.onboardingStatus !== requiredStatus) {
            throw new InvalidOnboardingStatusError();
        }

        await tx.update(user).set({ onboarding_status: "completed" }).where(eq(user.id, userId));
    });
}
