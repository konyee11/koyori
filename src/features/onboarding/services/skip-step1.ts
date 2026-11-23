
import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { user } from "@/db/auth-schema";

export async function skipOnboardingStep1(
    userId: string
): Promise<void> {
    await db.transaction(async (tx) => {
        // 本人のUser行をロックして現在状態を確認
        const [currentUser] = await tx
            .select({
                onboardingStatus: user.onboarding_status,
            })
            .from(user)
            .where(eq(user.id, userId))
            .for("update");

        // STEP 1以外からのスキップは禁止
        if (
            !currentUser ||
            currentUser.onboardingStatus !== "step1"
        ) {
            throw new Error("INVALID_ONBOARDING_STATUS");
        }

        // STEP 2を省略して初回設定を完了
        await tx
            .update(user)
            .set({ onboarding_status: "completed" })
            .where(eq(user.id, userId));
    });
}
