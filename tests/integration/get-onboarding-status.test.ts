import { getOnboardingStatus } from "@/features/onboarding/services/get-onboarding-status.ts";
import { validateLocalDatabaseUrl } from "@/db/connection-guard.mts";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "@/db/client.ts";
import { user } from "@/db/auth-schema.ts";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";

validateLocalDatabaseUrl(process.env.DATABASE_URL, "koyori_test");

describe("getOnboardingStatus", () => {
    const createdUserIds: string[] = [];

    afterEach(async () => {
        for (const id of createdUserIds.splice(0)) {
            await db.delete(user).where(eq(user.id, id));
        }
    });

    it("実際のDBにユーザーを作成し、その進捗を正しく取得できる", async () => {
        const id = randomUUID();
        createdUserIds.push(id);

        await db.insert(user).values({
            id,
            name: "test-user",
            email: `${id}@example.invalid`,
            onboarding_status: "step1",
        });

        const result = await getOnboardingStatus(id);

        expect(result).toEqual("step1");
    });

    it("存在しないユーザーのIDを指定すると、nullが返る", async () => {
        const id = randomUUID();

        const result = await getOnboardingStatus(id);

        expect(result).toEqual(null);
    });

    it("本人の更新後の最新進捗を読み出し、他のユーザーの進捗と混同しない", async () => {
        const ownId = randomUUID();
        const otherId = randomUUID();
        createdUserIds.push(ownId, otherId);
        await db.insert(user).values([
            {
                id: otherId,
                name: "別ユーザー",
                email: `${otherId}@example.invalid`,
                onboarding_status: "completed",
            },
            {
                id: ownId,
                name: "本人",
                email: `${ownId}@example.invalid`,
                onboarding_status: "step1",
            },
        ]);

        await expect(getOnboardingStatus(ownId)).resolves.toBe("step1");
        await db.update(user).set({ onboarding_status: "step2" }).where(eq(user.id, ownId));
        await expect(getOnboardingStatus(ownId)).resolves.toBe("step2");
        await expect(getOnboardingStatus(otherId)).resolves.toBe("completed");
        await db.update(user).set({ onboarding_status: "completed" }).where(eq(user.id, ownId));
        await expect(getOnboardingStatus(ownId)).resolves.toBe("completed");
    });
});
