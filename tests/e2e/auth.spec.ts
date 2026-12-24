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

type SavedBook = {
    volumeId: string;
    recordId: string;
    status: string;
    hasFinishedAt: boolean;
    sourceLetterId: string | null;
    onboardingStatus: OnboardingStatus;
};

type RegistrationFixture = {
    query: string;
    volumeIds: string[];
    readSavedBooks: () => Promise<SavedBook[]>;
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

const registrationTest = test.extend<{ registration: RegistrationFixture }>({
    registration: async ({ account }, runFixture) => {
        const db = new Client({ connectionString: readE2eDatabaseUrl() });
        const fixtureId = randomUUID();
        const volumeIds = [`e2e_bulk_a_${fixtureId}`, `e2e_bulk_b_${fixtureId}`];
        await db.connect();
        try {
            await runFixture({
                query: `一括登録 ${fixtureId}`,
                volumeIds,
                readSavedBooks: async () => {
                    const { rows } = await db.query<SavedBook>(
                        `select b.google_volume_id as "volumeId", r.id as "recordId", r.status,
                                r.finished_at is not null as "hasFinishedAt",
                                r.source_letter_id as "sourceLetterId",
                                u.onboarding_status as "onboardingStatus"
                           from reading_records r
                           join books b on r.book_id = b.id
                           join "user" u on r.user_id = u.id
                          where u.email = $1
                          order by b.google_volume_id`,
                        [account.email],
                    );
                    return rows;
                },
            });
        } finally {
            try {
                // このテスト固有のVolume IDだけを後処理する。Userと認証行はaccountが片付ける。
                await db.query("begin");
                try {
                    await db.query(
                        `delete from reading_records
                          using books, "user"
                          where reading_records.book_id = books.id
                            and reading_records.user_id = "user".id
                            and "user".email = $1 and books.google_volume_id = any($2)`,
                        [account.email, volumeIds],
                    );
                    await db.query("delete from books where google_volume_id = any($1)", [
                        volumeIds,
                    ]);
                    await db.query("commit");
                } catch (error) {
                    await db.query("rollback");
                    throw error;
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
    await page.goto("/books/search");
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
        await page.goto("/books/search");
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
        await page.goto("/books/search");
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

test("離脱確認のキャンセルで選択を保持し、破棄を確定した後に戻っても選択を復元しない", async ({
    page,
    account,
}) => {
    await logIn(page, account);
    await expect(page).toHaveURL("/receive");
    await page.goto("/books/search");
    const search = page.getByRole("textbox", { name: "書籍の検索語" });
    await search.fill("紙縒りの森");
    await search.press("Enter");
    await page.getByRole("button", { name: /紙縒りの森/ }).click();

    const home = page.getByRole("link", { name: "Koyori" });
    const cancel = page.waitForEvent("dialog").then(async (dialog) => {
        expect(dialog.type()).toBe("confirm");
        await dialog.dismiss();
    });
    await Promise.all([home.click(), cancel]);
    await expect(page).toHaveURL("/books/search");
    await expect(page.getByRole("button", { name: "1冊をまとめて登録する" })).toBeEnabled();

    const discard = page.waitForEvent("dialog").then((dialog) => dialog.accept());
    await Promise.all([home.click(), discard]);
    await expect(page).toHaveURL("/receive");
    await page.goBack();
    await expect(page).toHaveURL("/books/search");
    await expect(page.getByRole("button", { name: "0冊をまとめて登録する" })).toBeDisabled();
});

for (const layout of [
    {
        name: "PC・ライト",
        viewport: { width: 1280, height: 800 },
        colorScheme: "light",
        reducedMotion: "no-preference",
    },
    {
        name: "スマートフォン幅・ダーク",
        viewport: { width: 390, height: 844 },
        colorScheme: "dark",
        reducedMotion: "reduce",
    },
] as const) {
    registrationTest(
        `${layout.name}で検索した2冊を同じ画面で登録し、本人のDB記録を確認する`,
        async ({ page, baseURL, account, registration }) => {
            await page.setViewportSize(layout.viewport);
            await page.emulateMedia({
                colorScheme: layout.colorScheme,
                reducedMotion: layout.reducedMotion,
            });
            await page.route("**/*", (route) =>
                new URL(route.request().url()).origin === baseURL
                    ? route.continue()
                    : route.abort(),
            );
            await logIn(page, account);
            await expect(page).toHaveURL("/receive");
            await page.goto("/books/search");
            await expect(page.locator("html")).toHaveClass(
                new RegExp(`\\b${layout.colorScheme}\\b`),
            );

            const search = page.getByRole("textbox", { name: "書籍の検索語" });
            await search.fill(registration.query);
            await search.press("Enter");

            const morning = page.getByRole("button", { name: /紙縒りの朝/ });
            const evening = page.getByRole("button", { name: /紙縒りの夕べ/ });
            await morning.press("Space");
            await expect(morning).toHaveAttribute("aria-pressed", "true");
            const detail = page
                .getByRole("list", { name: "検索結果" })
                .getByRole("listitem")
                .filter({ has: morning })
                .getByRole("button", { name: "詳細" });
            await detail.press("Enter");
            const dialog = page.getByRole("dialog", { name: "書籍詳細" });
            await expect(dialog.getByText("隔離E2E用の書誌詳細")).toBeVisible();
            await page.keyboard.press("Escape");
            await expect(dialog).toBeHidden();
            await expect(detail).toBeFocused();
            await expect(morning).toHaveAttribute("aria-pressed", "true");
            await evening.press("Space");
            await expect(evening).toHaveAttribute("aria-pressed", "true");
            await expect(page.getByRole("button", { name: "選択中の本（2冊）" })).toHaveAttribute(
                "aria-expanded",
                "false",
            );

            const register = page.getByRole("button", { name: "2冊をまとめて登録する" });
            await expect(register).toBeInViewport();
            await register.press("Enter");
            const success = page.getByRole("region", { name: "登録完了" });
            await expect(success).toContainText("2冊を登録しました。");
            await expect(success).toBeFocused();
            await expect(page).toHaveURL("/books/search");
            await expect(search).toHaveValue(registration.query);
            await expect(page.getByRole("link", { name: "本棚を見る" })).toHaveAttribute(
                "href",
                "/library?tab=finished",
            );

            const saved = await registration.readSavedBooks();
            expect(saved).toEqual(
                registration.volumeIds.map((volumeId) => ({
                    volumeId,
                    recordId: expect.any(String),
                    status: "finished",
                    hasFinishedAt: true,
                    sourceLetterId: null,
                    onboardingStatus: "completed",
                })),
            );
            for (const [index, title] of ["紙縒りの朝", "紙縒りの夕べ"].entries()) {
                await expect(
                    page.getByRole("link", { name: new RegExp(`読み終わった.*${title}`) }),
                ).toHaveAttribute("href", `/library/${saved[index].recordId}`);
            }
            // 検索1枠・モーダル1枠・登録2枠。成功確認のための再取得は発生しない。
            expect(await account.bookRequestCount()).toBe(4);
        },
    );
}
