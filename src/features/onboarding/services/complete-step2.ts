import { db } from "@/db/client.ts";
import { user } from "@/db/auth-schema.ts";
import { and, eq, inArray } from "drizzle-orm";
import {
    InvalidOnboardingStatusError,
    InvalidProfileBookSelectionError,
    ReadingRecordNotFinishedError,
    ReadingRecordNotFoundError,
} from "@/features/onboarding/errors.ts";
import { profileBooks, readingRecords } from "@/db/schema.ts";

export async function completeOnboardingStep2(
    userId: string,
    readingRecordIds: string[],
): Promise<void> {
    await db.transaction(async (tx) => {
        const [currentUser] = await tx
            .select({
                onboardingStatus: user.onboarding_status,
            })
            .from(user)
            .where(eq(user.id, userId))
            .for("update");

        if (!currentUser || currentUser.onboardingStatus !== "step2") {
            throw new InvalidOnboardingStatusError();
        }

        if (readingRecordIds.length < 1 || readingRecordIds.length > 10) {
            throw new InvalidProfileBookSelectionError("1〜10冊の書籍を選択してください。");
        }

        if (new Set(readingRecordIds).size !== readingRecordIds.length) {
            throw new InvalidProfileBookSelectionError("同じ書籍を複数選択することはできません。");
        }

        const records = await tx
            .select({
                id: readingRecords.id,
                status: readingRecords.status,
            })
            .from(readingRecords)
            .where(
                and(
                    eq(readingRecords.userId, userId),
                    inArray(readingRecords.id, readingRecordIds),
                ),
            );

        if (records.length !== readingRecordIds.length) {
            throw new ReadingRecordNotFoundError();
        }

        if (records.some((record) => record.status !== "finished")) {
            throw new ReadingRecordNotFinishedError();
        }

        const inputs = readingRecordIds.map((recordId, index) => ({
            userId,
            readingRecordId: recordId,
            position: index + 1,
        }));

        await tx.insert(profileBooks).values(inputs);

        await tx
            .update(user)
            .set({
                onboarding_status: "completed",
            })
            .where(eq(user.id, userId));
    });
}
