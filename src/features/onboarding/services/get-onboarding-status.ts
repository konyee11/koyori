import { db } from "@/db/client.ts";
import { user } from "@/db/auth-schema.ts";
import { eq } from "drizzle-orm";

export type OnboardingStatus = "step1" | "step2" | "completed";

export async function getOnboardingStatus(userId: string): Promise<OnboardingStatus | null> {
    const [currentUser] = await db
        .select({
            onboardingStatus: user.onboarding_status,
        })
        .from(user)
        .where(eq(user.id, userId));

    if (!currentUser) {
        return null;
    }

    const { onboardingStatus } = currentUser;
    switch (onboardingStatus) {
        case "completed":
        case "step1":
        case "step2":
            return onboardingStatus;
        default:
            // DBのCHECK制約と食い違う値を受け取った場合、進捗不明として扱えるよう失敗させる。
            throw new Error("不正なオンボーディングステータスです");
    }
}
