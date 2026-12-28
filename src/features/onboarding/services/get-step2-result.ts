import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db/client.ts";
import { user } from "@/db/auth-schema.ts";
import { profileBooks } from "@/db/schema.ts";
import type { Step2Result } from "@/features/onboarding/types.ts";

export async function getStep2Result(userId: string): Promise<Step2Result | null> {
    return db.transaction(
        async (tx): Promise<Step2Result | null> => {
            // 保存・スキップの確定を待つ時間を制限し、設定をPoolの次の利用者へ持ち越さない。
            await tx.execute(sql`SET LOCAL lock_timeout = '2s'`);
            await tx.execute(sql`SET LOCAL statement_timeout = '4s'`);

            const [currentUser] = await tx
                .select({ onboardingStatus: user.onboarding_status })
                .from(user)
                .where(eq(user.id, userId))
                .for("update");

            if (!currentUser) return null;

            const { onboardingStatus } = currentUser;
            if (onboardingStatus === "step1" || onboardingStatus === "step2") {
                return { onboardingStatus };
            }
            if (onboardingStatus !== "completed") {
                throw new Error("不正なオンボーディングステータスです");
            }

            // User行を保持したまま、同じ同期規約で確定した本人の名刺を読む。
            const records = await tx
                .select({ readingRecordId: profileBooks.readingRecordId })
                .from(profileBooks)
                .where(eq(profileBooks.userId, userId))
                .orderBy(asc(profileBooks.position));

            return {
                onboardingStatus,
                readingRecordIds: records.map(({ readingRecordId }) => readingRecordId),
            };
        },
        { isolationLevel: "read committed" },
    );
}
