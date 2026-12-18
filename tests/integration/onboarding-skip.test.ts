import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";

import { db } from "@/db/client";
import { user } from "@/db/auth-schema";
import { skipOnboardingStep1 } from "@/features/onboarding/services/skip-step1";

import { Client } from "pg";
import { validateLocalDatabaseUrl } from "@/db/connection-guard.mts";

import { InvalidOnboardingStatusError } from "@/features/onboarding/errors";

const databaseUrl = validateLocalDatabaseUrl(process.env.DATABASE_URL, "koyori_test");

describe("skipOnboardingStep1", () => {
    const createdUserIds: string[] = [];

    afterEach(async () => {
        // このテストで作成したユーザーだけを削除
        for (const id of createdUserIds.splice(0)) {
            await db.delete(user).where(eq(user.id, id));
        }
    });

    it("step1のユーザーをcompletedへ更新する", async () => {
        const id = `issue9-${randomUUID()}`;
        createdUserIds.push(id);

        await db.insert(user).values({
            id,
            name: "Issue9テスト",
            email: `${id}@example.invalid`,
            onboarding_status: "step1",
        });

        await skipOnboardingStep1(id);

        const [updatedUser] = await db
            .select({
                status: user.onboarding_status,
            })
            .from(user)
            .where(eq(user.id, id));

        expect(updatedUser?.status).toBe("completed");
    });

    it.each(["step2", "completed"] as const)("%sのユーザーはスキップできない", async (status) => {
        const id = `issue9-${randomUUID()}`;
        createdUserIds.push(id);

        // 指定された状態のユーザーを作成
        await db.insert(user).values({
            id,
            name: "Issue9状態テスト",
            email: `${id}@example.invalid`,
            onboarding_status: status,
        });

        // スキップ処理が拒否されることを確認
        await expect(skipOnboardingStep1(id)).rejects.toThrow(InvalidOnboardingStatusError);

        // DBの状態が変更されていないことを確認
        const [currentUser] = await db
            .select({
                status: user.onboarding_status,
            })
            .from(user)
            .where(eq(user.id, id));

        expect(currentUser?.status).toBe(status);
    });

    it("存在しないユーザーはスキップできない", async () => {
        const nonExistentUserId = `issue9-${randomUUID()}`;

        await expect(skipOnboardingStep1(nonExistentUserId)).rejects.toThrow(
            InvalidOnboardingStatusError,
        );

        const [result] = await db
            .select({ id: user.id })
            .from(user)
            .where(eq(user.id, nonExistentUserId));

        expect(result).toBeUndefined();
    });

    it("同時に2回スキップしても成功するのは1回だけ", async () => {
        const id = `issue9-${randomUUID()}`;
        createdUserIds.push(id);

        await db.insert(user).values({
            id,
            name: "Issue9競合テスト",
            email: `${id}@example.invalid`,
            onboarding_status: "step1",
        });

        // 同じユーザーに対して2つの処理を並行実行
        const results = await Promise.allSettled([
            skipOnboardingStep1(id),
            skipOnboardingStep1(id),
        ]);

        const successes = results.filter((result) => result.status === "fulfilled");

        const failures = results.filter((result) => result.status === "rejected");

        // 片方だけ成功し、もう片方は状態不一致で拒否される
        expect(successes).toHaveLength(1);
        expect(failures).toHaveLength(1);

        expect(failures[0]).toMatchObject({
            status: "rejected",
            reason: expect.any(InvalidOnboardingStatusError),
        });

        // 最終的なDBの状態を確認
        const [currentUser] = await db
            .select({
                status: user.onboarding_status,
            })
            .from(user)
            .where(eq(user.id, id));

        expect(currentUser?.status).toBe("completed");
    });

    it("行ロック中は待機し、解除後に更新される", async () => {
        const id = `issue9-${randomUUID()}`;
        createdUserIds.push(id);

        await db.insert(user).values({
            id,
            name: "Issue9ロックテスト",
            email: `${id}@example.invalid`,
            onboarding_status: "step1",
        });

        const locker = new Client({
            connectionString: databaseUrl,
        });

        await locker.connect();

        let transactionOpen = false;
        let servicePromise: Promise<void> | undefined;

        try {
            await locker.query("BEGIN");
            transactionOpen = true;

            const pidResult = await locker.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
            const lockerPid = pidResult.rows[0].pid;

            // テスト側でUser行のロックを取得
            await locker.query('SELECT id FROM "user" WHERE id = $1 FOR UPDATE', [id]);

            // ロックを保持したまま実際のServiceを実行
            servicePromise = skipOnboardingStep1(id);

            // PostgreSQLがロック待機を検出するまで確認
            let blocked = false;

            for (let attempt = 0; attempt < 100; attempt++) {
                const result = await locker.query<{ blocked: boolean }>(
                    `SELECT EXISTS (SELECT 1
                                    FROM pg_stat_activity
                                    WHERE $1::int = ANY (pg_blocking_pids(pid))) AS blocked`,
                    [lockerPid],
                );

                if (result.rows[0].blocked) {
                    blocked = true;
                    break;
                }

                await new Promise((resolve) => setTimeout(resolve, 25));
            }

            expect(blocked).toBe(true);

            // ロックを解除
            await locker.query("COMMIT");
            transactionOpen = false;

            // 待機していたServiceが正常終了することを確認
            await servicePromise;

            const [currentUser] = await db
                .select({ status: user.onboarding_status })
                .from(user)
                .where(eq(user.id, id));

            expect(currentUser?.status).toBe("completed");
        } finally {
            // テスト失敗時もロックを確実に解除する
            if (transactionOpen) {
                await locker.query("ROLLBACK");
            }

            if (servicePromise) {
                await servicePromise.catch(() => {});
            }

            await locker.end();
        }
    });
});
