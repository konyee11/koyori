import { randomBytes, randomUUID } from "node:crypto";
import { expect, test as base, type Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { Client } from "pg";
import { readE2eDatabaseUrl } from "../../scripts/e2e-database.mts";

type OnboardingStatus = "step1" | "step2" | "completed";
type AuthFixture = {
    email: string;
    password: string;
    bookRequestCount: () => Promise<number>;
    hasSession: () => Promise<boolean>;
};

const test = base.extend<{ onboardingStatus: OnboardingStatus; account: AuthFixture }>({
    onboardingStatus: ["completed", { option: true }],
    account: async ({ onboardingStatus, page }, runFixture) => {
        const db = new Client({ connectionString: readE2eDatabaseUrl() });
        const userId = `e2e-${randomUUID()}`;
        const email = `${userId}@example.invalid`;
        const password = randomBytes(24).toString("base64url");
        const ip = `198.18.${randomBytes(1)[0]}.${randomBytes(1)[0]}`;
        let ownsFixture = false;

        await db.connect();
        try {
            const {
                rows: [target],
            } = await db.query<{ database: string; role: string }>(
                "select current_database() as database, current_user as role",
            );
            if (target.database !== "koyori_e2e" || target.role !== "koyori_e2e") {
                throw new Error("Unexpected E2E connection target");
            }
            const existingBucket = await db.query(
                "select 1 from rate_limit where split_part(key, '|', 1) = $1",
                [ip],
            );
            if (existingBucket.rowCount) throw new Error("E2E rate-limit fixture already exists");
            ownsFixture = true;

            const passwordHash = await hashPassword(password);
            await db.query("begin");
            try {
                await db.query(
                    'insert into "user" (id, email, name, email_verified, onboarding_status) values ($1, $2, $3, true, $4)',
                    [userId, email, "E2Eユーザー", onboardingStatus],
                );
                await db.query(
                    "insert into account (id, account_id, user_id, provider_id, password, updated_at) values ($1, $2, $2, 'credential', $3, now())",
                    [randomUUID(), userId, passwordHash],
                );
                await db.query("commit");
            } catch (error) {
                await db.query("rollback");
                throw error;
            }

            await page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
            await runFixture({
                email,
                password,
                bookRequestCount: async () => {
                    const { rows } = await db.query<{ request_count: number }>(
                        "select request_count from book_api_rate_limits where user_id = $1",
                        [userId],
                    );
                    return rows[0]?.request_count ?? 0;
                },
                hasSession: async () => {
                    const {
                        rows: [result],
                    } = await db.query<{ present: boolean }>(
                        "select exists (select 1 from session where user_id = $1) as present",
                        [userId],
                    );
                    return result.present;
                },
            });
        } finally {
            try {
                if (ownsFixture) {
                    // AccountとSessionはUserの外部キーで連鎖削除される。
                    await db.query('delete from "user" where id = $1', [userId]);
                    await db.query("delete from rate_limit where split_part(key, '|', 1) = $1", [
                        ip,
                    ]);
                }
            } finally {
                await db.end();
            }
        }
    },
});

async function logIn(page: Page, account: AuthFixture) {
    await page.goto("/login");
    await page.getByLabel("メールアドレス", { exact: true }).fill(account.email);
    const passwordInput = page.getByLabel("パスワード", { exact: true });
    await expect(passwordInput).toBeVisible();
    await passwordInput.fill(account.password).catch(() => {
        throw new Error("ログイン画面のパスワード欄に入力できませんでした");
    });
    await page.getByRole("button", { name: "ログイン", exact: true }).click();
}

test("未認証の通常画面アクセスをログイン画面へ戻す", async ({ page }) => {
    await page.goto("/receive");
    await expect(page).toHaveURL("/login");
    await expect(page.getByRole("heading", { name: "ログイン", exact: true })).toBeVisible();
});

test("初回設定完了済みのユーザーがログインして通常画面へ進む", async ({ page, account }) => {
    await logIn(page, account);
    await expect(page).toHaveURL("/receive");
    await expect(page.getByRole("heading", { name: "手紙を受け取る" })).toBeVisible();
    expect(await account.hasSession()).toBe(true);
});

test("ログアウト後はセッションが削除され保護画面を開けない", async ({ page, account }) => {
    await logIn(page, account);
    await expect(page).toHaveURL("/receive");
    expect(await account.hasSession()).toBe(true);

    await page.getByRole("button", { name: "ユーザーメニュー" }).click();
    await page.getByRole("menuitem", { name: "ログアウト", exact: true }).click();
    await expect(page).toHaveURL("/login");
    expect(await account.hasSession()).toBe(false);

    await page.goto("/receive");
    await expect(page).toHaveURL("/login");
});

test.describe("STEP 1", () => {
    test.use({ onboardingStatus: "step1" });

    test("未完了の通常画面アクセスをSTEP 1へ戻しスキップ後は通常画面を開ける", async ({
        page,
        account,
    }) => {
        await logIn(page, account);
        await expect(page).toHaveURL("/onboarding");
        await expect(page.getByRole("heading", { name: "初回設定 STEP 1" })).toBeVisible();
        await page.goto("/receive");
        await expect(page).toHaveURL("/onboarding");

        await page.getByRole("button", { name: "後で登録する（スキップ）" }).click();
        await expect(page).toHaveURL("/receive");
        await expect(page.getByRole("heading", { name: "手紙を受け取る" })).toBeVisible();
    });
});

test.describe("STEP 2", () => {
    test.use({ onboardingStatus: "step2" });

    test("未完了の通常画面アクセスをSTEP 2へ戻す", async ({ page, account }) => {
        await logIn(page, account);
        await expect(page).toHaveURL("/onboarding");
        await expect(page.getByRole("heading", { name: "初回設定 STEP 2" })).toBeVisible();
        await page.goto("/receive");
        await expect(page).toHaveURL("/onboarding");
        await expect(page.getByRole("heading", { name: "初回設定 STEP 2" })).toBeVisible();
        await expect(page.getByRole("button", { name: "後で登録する（スキップ）" })).toHaveCount(0);
    });
});

test("ログイン後の書籍検索で有効な書誌のみを返し、上流制限時も本人の枠を消費する", async ({
    page,
    account,
}) => {
    await logIn(page, account);
    await expect(page).toHaveURL("/receive");

    const search = (query: string) =>
        page.evaluate(async (q) => {
            const response = await fetch(`/api/books/search?${new URLSearchParams({ q })}`);
            return {
                status: response.status,
                cache: response.headers.get("cache-control"),
                body: await response.json(),
            };
        }, query);

    expect(await search("紙縒りの森")).toMatchObject({
        status: 200,
        cache: "private, no-store",
        body: {
            startIndex: 0,
            nextStartIndex: null,
            items: [
                {
                    googleVolumeId: "forest_62",
                    title: "紙縒りの森",
                    authors: [],
                    readingStatus: null,
                    readingRecordId: null,
                    registrationProof: expect.stringMatching(
                        /^v1\.[1-9][0-9]*\.[A-Za-z0-9_-]{43}$/,
                    ),
                },
            ],
        },
    });
    expect(await account.bookRequestCount()).toBe(1);

    expect(await search("上流制限")).toMatchObject({
        status: 503,
        cache: "private, no-store",
        body: { error: { code: "UPSTREAM_UNAVAILABLE" } },
    });
    expect(await account.bookRequestCount()).toBe(2);
});
