import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { PoolClient } from "pg";
import { expect, it, vi } from "vitest";

import { db } from "@/db/client";
import { validateLocalDatabaseUrl } from "@/db/connection-guard.mts";

validateLocalDatabaseUrl(process.env.DATABASE_URL, "koyori_test");

it("共有Poolのアイドル接続が切断されても新規接続でSQLを実行できる", async () => {
    const pool = db.$client;
    const applicationName = `koyori-pool-test-${randomUUID()}`;
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    let target: PoolClient | undefined;
    let controller: PoolClient | undefined;

    try {
        target = await pool.connect();
        controller = await pool.connect();
        const {
            rows: [{ pid: targetPid }],
        } = await target.query<{ pid: number }>(
            "SELECT pg_backend_pid() AS pid, set_config('application_name', $1, false)",
            [applicationName],
        );
        const {
            rows: [{ pid: controllerPid }],
        } = await controller.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
        expect(controllerPid).not.toBe(targetPid);

        target.release();
        target = undefined;
        expect(pool.totalCount).toBe(2);
        expect(pool.idleCount).toBe(1);

        // PIDの再利用があっても、このテストが印を付けた接続だけを対象にする。
        const terminated = await controller.query<{ terminated: boolean }>(
            `SELECT pg_terminate_backend(pid) AS terminated
             FROM pg_stat_activity
             WHERE pid = $1 AND application_name = $2 AND state = 'idle'
               AND datname = 'koyori_test' AND current_database() = datname`,
            [targetPid, applicationName],
        );
        expect(terminated.rows).toEqual([{ terminated: true }]);

        await vi.waitFor(
            () => {
                expect(errorLog.mock.calls).toEqual([
                    ["[DB] Unexpected error on idle database connection"],
                ]);
                expect(pool.totalCount).toBe(1);
                expect(pool.idleCount).toBe(0);
            },
            { timeout: 5000 },
        );

        // 制御用の接続を保持したまま、アプリのDB経路に新しい接続を作らせる。
        const recovered = await db.execute<{ pid: number; ok: number }>(
            sql`SELECT pg_backend_pid() AS pid, 1 AS ok`,
        );
        expect(recovered.rows).toEqual([{ pid: expect.any(Number), ok: 1 }]);
        expect(recovered.rows[0].pid).not.toBe(targetPid);
        expect(recovered.rows[0].pid).not.toBe(controllerPid);
    } finally {
        target?.release();
        controller?.release();
        try {
            await pool.end();
        } finally {
            errorLog.mockRestore();
        }
    }
});
