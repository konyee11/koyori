import { randomBytes, randomUUID } from "node:crypto";
import { expect, test as base, type Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { Client } from "pg";
import { readE2eDatabaseUrl } from "../../scripts/e2e-database.mts";

type OnboardingStatus = "step1" | "step2" | "completed";
type AuthFixture = {
    email: string;
    password: string;
    clientIp: string;
    bookRequestCount: () => Promise<number>;
    hasSession: () => Promise<boolean>;
    readOnboardingStatus: () => Promise<OnboardingStatus>;
    expireSessions: () => Promise<number | null>;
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
    readProfileBooks: () => Promise<{ recordId: string; position: number }[]>;
};

// 本処理と後片付けの失敗を両方保持し、途中で失敗しても残りの後片付けを実行する。
async function runWithCleanup(
    run: () => Promise<void>,
    ...cleanup: Array<() => Promise<void>>
): Promise<void> {
    const errors: unknown[] = [];
    for (const step of [run, ...cleanup]) {
        try {
            await step();
        } catch (error) {
            errors.push(error);
        }
    }

    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) {
        throw new AggregateError(errors, "E2Eの本処理または後片付けで複数のエラーが発生しました");
    }
}

// 同じ接続でトランザクションを完結させ、ROLLBACK自体の失敗も元の例外とともに通知する。
async function runInTransaction(db: Client, run: () => Promise<void>): Promise<void> {
    await db.query("begin");
    try {
        await run();
        await db.query("commit");
    } catch (error) {
        try {
            await db.query("rollback");
        } catch (rollbackError) {
            throw new AggregateError([error, rollbackError], "E2EのROLLBACKに失敗しました");
        }
        throw error;
    }
}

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
        await runWithCleanup(
            async () => {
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
                if (existingBucket.rowCount)
                    throw new Error("E2E rate-limit fixture already exists");
                ownsFixture = true;

                const passwordHash = await hashPassword(password);
                await runInTransaction(db, async () => {
                    await db.query(
                        'insert into "user" (id, email, name, email_verified, onboarding_status) values ($1, $2, $3, true, $4)',
                        [userId, email, "E2Eユーザー", onboardingStatus],
                    );
                    await db.query(
                        "insert into account (id, account_id, user_id, provider_id, password, updated_at) values ($1, $2, $2, 'credential', $3, now())",
                        [randomUUID(), userId, passwordHash],
                    );
                });

                await page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
                await runFixture({
                    email,
                    password,
                    clientIp: ip,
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
                    readOnboardingStatus: async () => {
                        const {
                            rows: [result],
                        } = await db.query<{ onboarding_status: OnboardingStatus }>(
                            'select onboarding_status from "user" where id = $1',
                            [userId],
                        );
                        return result.onboarding_status;
                    },
                    expireSessions: async () => {
                        // ブラウザにCookieを残したまま、テスト本人のセッションをDB側で失効させる。
                        const { rowCount } = await db.query(
                            "update session set expires_at = now() - interval '1 second' where user_id = $1",
                            [userId],
                        );
                        return rowCount;
                    },
                });
            },
            async () => {
                if (ownsFixture) {
                    // AccountとSessionはUserの外部キーで連鎖削除される。
                    await db.query('delete from "user" where id = $1', [userId]);
                    await db.query("delete from rate_limit where split_part(key, '|', 1) = $1", [
                        ip,
                    ]);
                }
            },
            () => db.end(),
        );
    },
});

const registrationTest = test.extend<{
    registration: RegistrationFixture;
    failFirstBookDetail: boolean;
}>({
    failFirstBookDetail: [false, { option: true }],
    registration: async ({ account, failFirstBookDetail }, runFixture) => {
        const db = new Client({ connectionString: readE2eDatabaseUrl() });
        const fixtureId = randomUUID();
        const fixtureKind = failFirstBookDetail ? "refresh" : "bulk";
        const volumeIds = [
            `e2e_${fixtureKind}_a_${fixtureId}`,
            `e2e_${fixtureKind}_b_${fixtureId}`,
        ];
        await db.connect();
        await runWithCleanup(
            async () => {
                await runFixture({
                    query: `${failFirstBookDetail ? "書誌再取得" : "一括登録"} ${fixtureId}`,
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
                    readProfileBooks: async () => {
                        const { rows } = await db.query<{ recordId: string; position: number }>(
                            `select p.reading_record_id as "recordId", p.position
                               from profile_books p
                               join "user" u on p.user_id = u.id
                              where u.email = $1
                              order by p.position`,
                            [account.email],
                        );
                        return rows;
                    },
                });
            },
            async () => {
                // このテスト固有のVolume IDだけを後処理する。Userと認証行はaccountが片付ける。
                await runInTransaction(db, async () => {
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
                });
            },
            () => db.end(),
        );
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

async function selectMorningBook(page: Page, query: string) {
    const search = page.getByRole("textbox", { name: "書籍の検索語" });
    await search.fill(query);
    await search.press("Enter");

    const morning = page
        .getByRole("list", { name: "検索結果" })
        .getByRole("button", { name: "紙縒りの朝" });
    await morning.click();
    await expect(morning).toHaveAttribute("aria-pressed", "true");
}

function onboardingProgress(page: Page, step: 1 | 2) {
    return page
        .getByRole("progressbar", { name: "初回設定の進捗" })
        .and(page.locator(`[aria-valuenow="${step}"]`));
}

async function registerStep1Books(page: Page, query: string, count: 1 | 2) {
    await selectMorningBook(page, query);
    if (count === 2) {
        await page
            .getByRole("list", { name: "検索結果" })
            .getByRole("button", { name: "紙縒りの夕べ" })
            .click();
    }
    await page.getByRole("button", { name: `${count}冊をまとめて登録する` }).click();
    await expect(page.getByRole("heading", { name: "心に残った本を選ぶ" })).toBeVisible();
    await expect(onboardingProgress(page, 2)).toHaveText("STEP 2 / 2");
}

// ストリーミング中の非表示DOMやActivityで保持された本棚のタブを対象にしない。
// 表示されている本文内の読書状態（段落）だけを、完全一致で特定する。
function finishedRecordStatus(page: Page) {
    return page
        .getByRole("main")
        .getByRole("paragraph")
        .filter({ hasText: /^読み終わった$/ });
}

test("未認証の通常画面アクセスをログイン画面へ戻す", async ({ page }) => {
    await page.goto("/receive");
    await expect(page).toHaveURL("/login");
    await page.goto("/books/search");
    await expect(page).toHaveURL("/login");
    await page.goto(`/library/${randomUUID()}`);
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

    registrationTest(
        "未完了の通常画面アクセスをSTEP 1へ戻し、再読込では選択を破棄し、スキップで通常画面へ進む",
        async ({ page, account, registration }) => {
            await logIn(page, account);
            await expect(page).toHaveURL("/onboarding");
            await expect(onboardingProgress(page, 1)).toHaveText("STEP 1 / 2");
            await page.goto("/receive");
            await expect(page).toHaveURL("/onboarding");
            await page.goto("/books/search");
            await expect(page).toHaveURL("/onboarding");
            await page.goto(`/library/${randomUUID()}`);
            await expect(page).toHaveURL("/onboarding");

            await selectMorningBook(page, registration.query);
            expect(await account.readOnboardingStatus()).toBe("step1");
            expect(await registration.readSavedBooks()).toEqual([]);

            await page.reload();
            await expect(onboardingProgress(page, 1)).toBeVisible();
            await expect(
                page.getByRole("button", { name: "0冊をまとめて登録する" }),
            ).toBeDisabled();
            await expect(page.getByRole("textbox", { name: "書籍の検索語" })).toHaveValue("");

            await selectMorningBook(page, registration.query);
            const footer = page.getByRole("group", { name: "初回設定の操作" });
            const skip = footer.getByRole("button", { name: "後で登録する（スキップ）" });
            await expect(footer).toHaveCSS("position", "sticky");
            await expect(footer.getByRole("region", { name: "選択中の本" })).toBeVisible();
            await expect(skip).toBeInViewport();
            await skip.press("Enter");
            await expect(page).toHaveURL("/receive");
            await expect(page.getByRole("heading", { name: "手紙を受け取る" })).toBeVisible();
            expect(await account.readOnboardingStatus()).toBe("completed");
            expect(await registration.readSavedBooks()).toEqual([]);

            await page.goto("/onboarding");
            await expect(page).toHaveURL("/receive");
            await expect(page.getByRole("heading", { name: "手紙を受け取る" })).toBeVisible();
        },
    );

    registrationTest(
        "STEP 1で登録後、STEP 2を再開し、選択順に名刺を保存して受信画面へ進む",
        async ({ page, browser, baseURL, account, registration }) => {
            await logIn(page, account);
            await expect(page).toHaveURL("/onboarding");
            await expect(onboardingProgress(page, 1)).toBeVisible();

            // 登録前のSTEP 1を履歴に残し、ブラウザの「戻る」でも最新進捗になることを確認する。
            const previousVisit = "/onboarding?visit=previous";
            await page.goto(previousVisit);
            await expect(onboardingProgress(page, 1)).toBeVisible();
            await page.goto("/onboarding");
            await registerStep1Books(page, registration.query, 2);

            await expect(page).toHaveURL("/onboarding");
            await expect(page.getByRole("heading", { name: "心に残った本を選ぶ" })).toBeVisible();

            const morning = page.getByRole("button", { name: "紙縒りの朝", exact: true });
            await expect(morning).toHaveAttribute("aria-pressed", "false");

            const saved = await registration.readSavedBooks();
            expect(saved).toEqual(
                registration.volumeIds.map((volumeId) => ({
                    volumeId,
                    recordId: expect.any(String),
                    status: "finished",
                    hasFinishedAt: true,
                    sourceLetterId: null,
                    onboardingStatus: "step2",
                })),
            );

            await morning.click();
            await expect(morning).toHaveAttribute("aria-pressed", "true");
            await page.reload();
            await expect(page).toHaveURL("/onboarding");
            await expect(page.getByRole("heading", { name: "心に残った本を選ぶ" })).toBeVisible();
            await expect(morning).toHaveAttribute("aria-pressed", "false");
            await page.goBack();
            await expect(page).toHaveURL(previousVisit);
            await expect(page.getByRole("heading", { name: "心に残った本を選ぶ" })).toBeVisible();
            await expect(onboardingProgress(page, 1)).toHaveCount(0);

            await morning.click();
            await expect(morning).toHaveAttribute("aria-pressed", "true");
            const secondDevice = await browser.newContext({
                baseURL,
                viewport: { width: 390, height: 540 },
                colorScheme: "dark",
                reducedMotion: "reduce",
                extraHTTPHeaders: { "x-forwarded-for": account.clientIp },
            });
            try {
                const resumed = await secondDevice.newPage();
                await logIn(resumed, account);
                await expect(resumed).toHaveURL("/onboarding");
                await expect(resumed.locator("html")).toHaveClass(/\bdark\b/);
                await expect(
                    resumed.getByRole("heading", { name: "心に残った本を選ぶ" }),
                ).toBeVisible();
                await expect(onboardingProgress(resumed, 2)).toHaveText("STEP 2 / 2");
                const resumedMorning = resumed.getByRole("button", {
                    name: "紙縒りの朝",
                    exact: true,
                });
                await expect(resumedMorning).toHaveAttribute("aria-pressed", "false");
                await expect(
                    resumed.getByRole("button", { name: "この0冊を登録してはじめる" }),
                ).toBeDisabled();

                const resumedEvening = resumed.getByRole("button", {
                    name: "紙縒りの夕べ",
                    exact: true,
                });
                await resumedEvening.focus();
                await expect(resumedEvening).toBeFocused();
                await resumed.keyboard.press("Space");
                await expect(resumedEvening).toHaveAttribute("aria-pressed", "true");
                await resumedMorning.click();

                const footer = resumed.getByRole("group", { name: "初回設定の操作" });
                const disclosure = footer.getByRole("button", { name: "選択中の本（2冊）" });
                const save = footer.getByRole("button", { name: "この2冊を登録してはじめる" });
                const skip = footer.getByRole("button", { name: "後で設定する", exact: true });
                await disclosure.press("Space");
                await expect(disclosure).toHaveAttribute("aria-expanded", "true");
                await expect(footer).toHaveCSS("position", "sticky");
                expect(
                    await footer.evaluate(
                        (actions) =>
                            actions.getBoundingClientRect().height <= window.innerHeight / 2,
                    ),
                ).toBe(true);
                const selectionList = footer.getByRole("list");
                expect(
                    await selectionList.evaluate((list) => list.scrollHeight > list.clientHeight),
                ).toBe(true);
                await selectionList.hover();
                await resumed.mouse.wheel(0, 160);
                await expect
                    .poll(() => selectionList.evaluate((list) => list.scrollTop))
                    .toBeGreaterThan(0);
                await expect(save).toBeInViewport({ ratio: 1 });
                await expect(skip).toBeInViewport({ ratio: 1 });

                // 展開中に候補へTabで戻っても、フォーカスが固定領域に隠れない。
                await disclosure.focus();
                await resumed.keyboard.press("Shift+Tab");
                const lastCandidate = resumed
                    .getByRole("button", { name: /^紙縒りの(朝|夕べ)$/ })
                    .last();
                await expect(lastCandidate).toBeFocused();
                await expect
                    .poll(() =>
                        lastCandidate.evaluate((button) => {
                            const actions = document.querySelector(".onboarding-bottom-actions");
                            const card = button.getBoundingClientRect();
                            const availableBottom = Math.min(
                                window.innerHeight,
                                actions?.getBoundingClientRect().top ?? window.innerHeight,
                            );
                            return {
                                focusVisible: button.matches(":focus-visible"),
                                topVisible: card.top >= 0,
                                bottomVisible: card.bottom <= availableBottom,
                            };
                        }),
                    )
                    .toEqual({ focusVisible: true, topVisible: true, bottomVisible: true });

                // 低い画面ではSTEP 2の展開時だけ固定を解除し、候補カード全体を表示できる。
                await resumed.setViewportSize({ width: 390, height: 390 });
                const root = resumed.locator("html");
                await expect(footer).toHaveCSS("position", "static");
                await expect(root).toHaveCSS("scroll-padding-bottom", "0px");
                await disclosure.press("Space");
                await expect(disclosure).toHaveAttribute("aria-expanded", "false");
                await expect(footer).toHaveCSS("position", "sticky");
                await expect
                    .poll(() =>
                        root.evaluate((element) =>
                            Number.parseFloat(getComputedStyle(element).scrollPaddingBottom),
                        ),
                    )
                    .toBeGreaterThan(0);
                await disclosure.press("Space");
                await expect(disclosure).toHaveAttribute("aria-expanded", "true");
                await expect(footer).toHaveCSS("position", "static");
                await lastCandidate.scrollIntoViewIfNeeded();
                await expect(lastCandidate).toBeInViewport({ ratio: 1 });

                // 高さが極端に足りない場合は、横向きでも候補・保存・スキップに到達できる。
                for (const width of [390, 568]) {
                    await resumed.setViewportSize({ width, height: 320 });
                    await expect(footer).toHaveCSS("position", "static");
                    await expect(root).toHaveCSS("scroll-padding-bottom", "0px");
                    await lastCandidate.scrollIntoViewIfNeeded();
                    await expect(lastCandidate).toBeInViewport({ ratio: 1 });
                    for (const button of [save, skip]) {
                        await button.scrollIntoViewIfNeeded();
                        await expect(button).toBeInViewport({ ratio: 1 });
                        await expect(button).toBeEnabled();
                    }
                }
                await resumed.setViewportSize({ width: 390, height: 540 });
                await disclosure.press("Space");
                await expect(disclosure).toHaveAttribute("aria-expanded", "false");
                await save.click();
                await expect(resumed).toHaveURL("/receive");
                await expect(
                    resumed.getByRole("heading", { name: "手紙を受け取る" }),
                ).toBeVisible();
                expect(await account.readOnboardingStatus()).toBe("completed");
                expect(await registration.readProfileBooks()).toEqual([
                    { recordId: saved[1].recordId, position: 1 },
                    { recordId: saved[0].recordId, position: 2 },
                ]);
                await resumed.goto("/onboarding");
                await expect(resumed).toHaveURL("/receive");
            } finally {
                await secondDevice.close();
            }
        },
    );

    registrationTest(
        "STEP 2の保存応答が失われた後、明示的な確定照会で再送せず受信画面へ進む",
        async ({ page, account, registration }) => {
            await page.setViewportSize({ width: 390, height: 540 });
            await logIn(page, account);
            await registerStep1Books(page, registration.query, 1);
            await page.getByRole("button", { name: "紙縒りの朝", exact: true }).click();
            const footer = page.getByRole("group", { name: "初回設定の操作" });
            const disclosure = footer.getByRole("button", { name: "選択中の本（1冊）" });
            await disclosure.click();
            await expect(disclosure).toHaveAttribute("aria-expanded", "true");
            const [savedBook] = await registration.readSavedBooks();
            expect(savedBook.onboardingStatus).toBe("step2");

            const actions: string[] = [];
            let saveResponseStatus: number | undefined;
            await page.route(
                (url) => url.pathname === "/onboarding",
                async (route) => {
                    const request = route.request();
                    const action = request.headers()["next-action"];
                    if (request.method() !== "POST" || !action) {
                        await route.continue();
                        return;
                    }

                    actions.push(action);
                    if (actions.length === 1) {
                        // 本物の保存Actionをコミットさせ、ブラウザに届く応答だけを破棄する。
                        const response = await route.fetch({ maxRedirects: 0 });
                        saveResponseStatus = response.status();
                        await response.dispose();
                        await route.abort("connectionreset");
                    } else if (actions.length === 2) {
                        // 通信断が継続している間は自動照会も届かない。
                        await route.abort("internetdisconnected");
                    } else {
                        await route.continue();
                    }
                },
            );

            const save = footer.getByRole("button", { name: "この1冊を登録してはじめる" });
            await save.click();
            const error = footer
                .getByRole("alert")
                .filter({ hasText: "処理結果を確認できませんでした。" });
            const unconfirmed = footer.getByText("初回設定の進捗を確認できませんでした。", {
                exact: true,
            });
            const recheck = footer.getByRole("button", { name: "進捗を再確認する" });
            await expect(footer).toHaveCSS("position", "sticky");
            await expect(error).toBeInViewport({ ratio: 1 });
            await expect(unconfirmed).toBeInViewport({ ratio: 1 });
            await expect(recheck).toBeInViewport({ ratio: 1 });
            await expect(recheck).toBeEnabled();
            await expect(disclosure).toHaveAttribute("aria-expanded", "true");
            await expect(footer.getByRole("list")).toBeInViewport();
            await expect(page).toHaveURL("/onboarding");
            await expect(save).toBeDisabled();
            await expect(
                page.getByRole("button", { name: "後で設定する", exact: true }),
            ).toBeDisabled();
            expect(saveResponseStatus).toBe(200);
            expect(actions).toHaveLength(2);
            expect(await account.readOnboardingStatus()).toBe("completed");
            const expectedProfile = [{ recordId: savedBook.recordId, position: 1 }];
            expect(await registration.readProfileBooks()).toEqual(expectedProfile);

            await recheck.click();
            await expect(page).toHaveURL("/receive");
            await expect(page.getByRole("heading", { name: "心に残った本を選ぶ" })).toHaveCount(0);
            await expect(page.getByRole("heading", { name: "手紙を受け取る" })).toBeVisible();
            expect(actions).toHaveLength(3);
            expect(actions[1]).toBe(actions[2]);
            expect(actions[0]).not.toBe(actions[2]);
            expect(await registration.readProfileBooks()).toEqual(expectedProfile);
        },
    );

    registrationTest.describe("STEP 2の書誌再取得とスキップ", () => {
        registrationTest.use({ failFirstBookDetail: true });

        registrationTest(
            "欠損本だけを再取得して選択順を維持し、スキップしても読了本を残す",
            async ({ page, account, registration }) => {
                await logIn(page, account);
                await registerStep1Books(page, registration.query, 2);
                const readingRecords = await registration.readSavedBooks();
                expect(readingRecords).toHaveLength(2);
                const morning = page.getByRole("button", { name: "紙縒りの朝", exact: true });
                const evening = page.getByRole("button", { name: "紙縒りの夕べ", exact: true });
                const missing = page.getByRole("button", { name: /^書誌情報未取得の本 \d+$/ });
                await expect(
                    page.getByText("一部の書誌情報を取得できませんでした", { exact: true }),
                ).toBeVisible();
                await expect(evening).toHaveCount(0);
                await missing.click();
                await morning.click();

                const panel = page.getByRole("region", { name: "選択中の本" });
                await panel.getByRole("button", { name: "選択中の本（2冊）" }).click();
                const removalButtons = panel.getByRole("button", { name: /の選択を解除$/ });
                await expect(removalButtons.nth(0)).toHaveAccessibleName(
                    /^書誌情報未取得の本 \d+の選択を解除$/,
                );
                await expect(removalButtons.nth(1)).toHaveAccessibleName("紙縒りの朝の選択を解除");

                const quotaBefore = await account.bookRequestCount();
                await page.getByRole("button", { name: "再取得", exact: true }).click();
                await expect(evening).toHaveAttribute("aria-pressed", "true");
                await expect(morning).toHaveAttribute("aria-pressed", "true");
                await expect(missing).toHaveCount(0);
                await expect(removalButtons.nth(0)).toHaveAccessibleName(
                    "紙縒りの夕べの選択を解除",
                );
                await expect(removalButtons.nth(1)).toHaveAccessibleName("紙縒りの朝の選択を解除");
                expect(await account.bookRequestCount()).toBe(quotaBefore + 1);

                const footer = page.getByRole("group", { name: "初回設定の操作" });
                const skip = footer.getByRole("button", { name: "後で設定する", exact: true });
                await expect(skip).toBeInViewport();
                await skip.click();
                await expect(page).toHaveURL("/receive");
                await expect(page.getByRole("heading", { name: "手紙を受け取る" })).toBeVisible();
                expect(await account.readOnboardingStatus()).toBe("completed");
                expect(await registration.readSavedBooks()).toEqual(
                    readingRecords.map((record) => ({ ...record, onboardingStatus: "completed" })),
                );
                expect(await registration.readProfileBooks()).toEqual([]);
            },
        );
    });

    registrationTest(
        "別タブでスキップした後に古いSTEP 1から登録しても、読書記録を作らず通常画面へ進む",
        async ({ page, account, registration }) => {
            await logIn(page, account);
            await expect(page).toHaveURL("/onboarding");
            await selectMorningBook(page, registration.query);

            // 同じBrowserContextを使い、ログインセッションを共有する実際の別タブから進捗を更新する。
            const otherTab = await page.context().newPage();
            await otherTab.goto("/onboarding");
            await otherTab.getByRole("button", { name: "後で登録する（スキップ）" }).click();
            await expect(otherTab).toHaveURL("/receive");
            await otherTab.close();

            await expect(onboardingProgress(page, 1)).toBeVisible();
            await page.getByRole("button", { name: "1冊をまとめて登録する" }).click();
            await expect(page).toHaveURL("/receive");
            await expect(page.getByRole("heading", { name: "手紙を受け取る" })).toBeVisible();
            expect(await account.readOnboardingStatus()).toBe("completed");
            expect(await registration.readSavedBooks()).toEqual([]);
        },
    );

    test("STEP 1の表示中にセッションが失効すると、スキップを拒否してログインへ戻す", async ({
        page,
        account,
    }) => {
        await logIn(page, account);
        await expect(onboardingProgress(page, 1)).toBeVisible();
        expect(await account.expireSessions()).toBe(1);

        await page.getByRole("button", { name: "後で登録する（スキップ）" }).click();
        await expect(page).toHaveURL("/login");
        await expect(page.getByRole("heading", { name: "ログイン", exact: true })).toBeVisible();
        expect(await account.readOnboardingStatus()).toBe("step1");

        await logIn(page, account);
        await expect(page).toHaveURL("/onboarding");
        await expect(onboardingProgress(page, 1)).toBeVisible();
    });

    registrationTest(
        "STEP 1で本を選択せずにスキップすると通常画面へ進む",
        async ({ page, account, registration }) => {
            await page.setViewportSize({ width: 844, height: 390 });
            await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
            await logIn(page, account);
            await expect(page).toHaveURL("/onboarding");
            await expect(page.locator("html")).toHaveClass(/\bdark\b/);
            await expect(onboardingProgress(page, 1)).toBeVisible();

            await page.getByRole("textbox", { name: "書籍の検索語" }).fill(registration.query);
            await page.getByRole("button", { name: "検索", exact: true }).click();
            await expect(page.getByRole("list", { name: "検索結果" })).toBeVisible();
            const footer = page.getByRole("group", { name: "初回設定の操作" });
            const register = footer.getByRole("button", { name: "0冊をまとめて登録する" });
            const skip = footer.getByRole("button", { name: "後で登録する（スキップ）" });
            await expect(footer).toHaveCSS("position", "sticky");
            await expect(register).toBeDisabled();
            await expect(register).toBeInViewport({ ratio: 1 });
            await expect(skip).toBeInViewport({ ratio: 1 });

            const saved = await registration.readSavedBooks();
            expect(saved).toHaveLength(0);

            await skip.click();
            await expect(page).toHaveURL("/receive");

            expect(await account.readOnboardingStatus()).toBe("completed");
            expect(await registration.readSavedBooks()).toHaveLength(0);
            expect(await registration.readProfileBooks()).toEqual([]);
        },
    );
});

const bfcacheTest = registrationTest.extend({
    page: async ({ playwright, baseURL }, runFixture) => {
        // Headless ShellではBFCacheが利用できないため、このテストだけ通常版Chromiumで実行する。
        const browser = await playwright.chromium.launch({
            channel: "chromium",
            ignoreDefaultArgs: ["--disable-back-forward-cache"],
            // 認証画面のno-storeヘッダーを保ったまま、Cookieに変更がなければ復元できる設定を使う。
            args: [
                "--enable-features=CacheControlNoStoreEnterBackForwardCache:level/restore-unless-cookie-change",
            ],
        });
        try {
            await runFixture(await browser.newPage({ baseURL }));
        } finally {
            await browser.close();
        }
    },
});

bfcacheTest.describe("STEP 1のBFCache", () => {
    bfcacheTest.use({ onboardingStatus: "step1" });

    for (const { progress, path, heading } of [
        { progress: "step2", path: "/onboarding?visit=bfcache", heading: "心に残った本を選ぶ" },
        { progress: "completed", path: "/receive", heading: "手紙を受け取る" },
    ] as const) {
        bfcacheTest(
            `復元されたSTEP 1をDBの最新進捗 ${progress} に合わせる`,
            async ({ page, account, registration }, testInfo) => {
                const previousVisit = "/onboarding?visit=bfcache";
                const pageshowKey = "e2e-onboarding-pageshow";
                // 同じタブのsessionStorageに記録しておくと、復元直後に文書を再取得しても実測値が残る。
                await page.addInitScript(
                    ({ pageshowKey, previousVisit }) => {
                        if (location.pathname + location.search !== previousVisit) return;
                        window.addEventListener("pageshow", (event) => {
                            const events = JSON.parse(sessionStorage.getItem(pageshowKey) ?? "[]");
                            sessionStorage.setItem(
                                pageshowKey,
                                JSON.stringify([...events, event.persisted]),
                            );
                        });
                    },
                    { pageshowKey, previousVisit },
                );

                await logIn(page, account);
                await expect(page).toHaveURL("/onboarding");
                await page.goto(previousVisit);
                await expect(onboardingProgress(page, 1)).toBeVisible();
                const selection = page.getByRole("button", { name: "選択中の本（0冊）" });
                await selection.click();
                await expect(selection).toHaveAttribute("aria-expanded", "true");

                await page.goto("/onboarding");
                if (progress === "step2") {
                    await selectMorningBook(page, registration.query);
                    await page.getByRole("button", { name: "1冊をまとめて登録する" }).click();
                } else {
                    await page.getByRole("button", { name: "後で登録する（スキップ）" }).click();
                }
                await expect(page.getByRole("heading", { name: heading })).toBeVisible();
                expect(await account.readOnboardingStatus()).toBe(progress);

                const documentRequests: string[] = [];
                page.on("request", (request) => {
                    const url = new URL(request.url());
                    if (
                        request.isNavigationRequest() &&
                        url.pathname + url.search === previousVisit
                    ) {
                        documentRequests.push(request.method());
                    }
                });
                await page.goBack({ waitUntil: "commit" });

                // 通常の履歴ナビゲーションでは false が続くため、必ず復元時の true を確認する。
                const readPageshowEvents = () =>
                    page.evaluate((key) => sessionStorage.getItem(key), pageshowKey);
                await expect
                    .poll(() => readPageshowEvents().catch(() => null))
                    .toMatch(/^\[false,true[,\]]/);
                await expect.poll(() => documentRequests).toEqual(["GET"]);
                await expect(page).toHaveURL(path);
                await expect(page.getByRole("heading", { name: heading })).toBeVisible();
                await expect(onboardingProgress(page, 1)).toHaveCount(0);

                await testInfo.attach("pageshow.persisted", {
                    body: (await readPageshowEvents()) ?? "[]",
                    contentType: "application/json",
                });
            },
        );
    }
});

test.describe("STEP 2", () => {
    test.use({ onboardingStatus: "step2" });

    test("未完了の通常画面アクセスをSTEP 2へ戻す", async ({ page, account }) => {
        await logIn(page, account);
        await expect(page).toHaveURL("/onboarding");
        await expect(page.getByRole("heading", { name: "心に残った本を選ぶ" })).toBeVisible();
        await page.goto("/receive");
        await expect(page).toHaveURL("/onboarding");
        await page.goto("/books/search");
        await expect(page).toHaveURL("/onboarding");
        await page.goto(`/library/${randomUUID()}`);
        await expect(page).toHaveURL("/onboarding");
        await expect(page.getByRole("heading", { name: "心に残った本を選ぶ" })).toBeVisible();
        await expect(page.getByRole("button", { name: "後で登録する（スキップ）" })).toHaveCount(0);
    });
});

test("本人の読書記録詳細だけを表示し、他人所有・不存在・不正IDを同じ404にする", async ({
    page,
    account,
}) => {
    const db = new Client({ connectionString: readE2eDatabaseUrl() });
    const otherUserId = `e2e-${randomUUID()}`;
    const bookId = randomUUID();
    const ownRecordId = randomUUID();
    const otherRecordId = randomUUID();
    let created = false;
    await db.connect();
    await runWithCleanup(
        async () => {
            const {
                rows: [target],
            } = await db.query<{ database: string; role: string }>(
                "select current_database() as database, current_user as role",
            );
            if (target.database !== "koyori_e2e" || target.role !== "koyori_e2e") {
                throw new Error("Unexpected E2E connection target");
            }
            await runInTransaction(db, async () => {
                const {
                    rows: [owner],
                } = await db.query<{ id: string }>('select id from "user" where email = $1', [
                    account.email,
                ]);
                await db.query(
                    `insert into "user" (id, email, name, email_verified, onboarding_status) values ($1, $2, $3, true, 'completed')`,
                    [otherUserId, `${otherUserId}@example.invalid`, "別のE2Eユーザー"],
                );
                await db.query("insert into books (id, google_volume_id) values ($1, $2)", [
                    bookId,
                    `e2e-detail-${randomUUID()}`,
                ]);
                // 同じBookでも、読書記録IDと所有者の組が異なる。
                await db.query(
                    "insert into reading_records (id, user_id, book_id, status, finished_at) values ($1, $2, $3, 'finished', now()), ($4, $5, $3, 'want_to_read', null)",
                    [ownRecordId, owner.id, bookId, otherRecordId, otherUserId],
                );
            });
            created = true;

            await logIn(page, account);
            await expect(page).toHaveURL("/receive");
            const ownResponse = await page.goto(`/library/${ownRecordId}`);
            expect(ownResponse?.status()).toBe(200);
            await expect(finishedRecordStatus(page)).toBeVisible();

            await expect(page.getByRole("heading", { name: "書誌情報未取得" })).toBeVisible();
            await expect(page.getByRole("button", { name: "再取得" })).toBeVisible();
            // 代替表示に切り替わった後も本人の読書状態が残ることを確認する。
            await expect(finishedRecordStatus(page)).toBeVisible();
            const countAfterOwnRecord = await account.bookRequestCount();
            expect(countAfterOwnRecord).toBe(1);

            const statusCodes = new Set<number>();
            for (const recordId of [otherRecordId, randomUUID(), "invalid-uuid"]) {
                const response = await page.goto(`/library/${recordId}`);
                if (!response) {
                    throw new Error("HTTPレスポンスを取得できませんでした");
                }
                // ストリーミングの開始状況によって200または404が返る。
                expect([200, 404]).toContain(response.status());
                statusCodes.add(response.status());

                await expect(page.getByRole("heading", { name: "404", exact: true })).toBeVisible();

                // 読書記録が表示されていないことを確認する。
                await expect(page.getByText("読んでみる", { exact: true })).toHaveCount(0);
                await expect(page.getByText("読み終わった", { exact: true })).toHaveCount(0);

                // 検索エンジンのインデックス登録を抑止する。
                await expect(
                    page.locator('meta[name="robots"][content*="noindex"]').first(),
                ).toBeAttached();
            }
            // 3ケースすべてでHTTPステータスが一致することを確認する。
            expect(statusCodes.size).toBe(1);
            // 他人所有・不存在・不正IDでは書誌取得も利用枠の消費も行わない。
            expect(await account.bookRequestCount()).toBe(countAfterOwnRecord);
        },
        async () => {
            if (created) {
                // このテストが作成した記録・書籍・他人ユーザーだけを削除する。
                await runInTransaction(db, async () => {
                    await db.query("delete from reading_records where id = any($1::uuid[])", [
                        [ownRecordId, otherRecordId],
                    ]);
                    await db.query("delete from books where id = $1", [bookId]);
                    await db.query('delete from "user" where id = $1', [otherUserId]);
                });
            }
        },
        () => db.end(),
    );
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
            await expect(page.getByRole("progressbar", { name: "初回設定の進捗" })).toHaveCount(0);
            await expect(page.getByRole("group", { name: "初回設定の操作" })).toHaveCount(0);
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

            if (layout.colorScheme === "light") {
                // 登録完了パネルから本棚へ進む。
                await page.getByRole("link", { name: "本棚を見る" }).click();
                await expect(page).toHaveURL("/library?tab=finished");
            } else {
                // 既登録タグから詳細への既存導線も引き続き検証する。
                await page.getByRole("link", { name: /読み終わった.*紙縒りの朝/ }).click();
                await expect(page).toHaveURL(`/library/${saved[0].recordId}`);
                await expect(finishedRecordStatus(page)).toBeVisible();
                await expect(
                    page.getByRole("heading", { name: "紙縒りの朝", level: 1 }),
                ).toBeVisible();
                expect(await account.bookRequestCount()).toBe(5);
                await page
                    .getByRole("navigation", { name: "メインナビゲーション" })
                    .getByRole("link", { name: "本棚" })
                    .click();
                await page.getByRole("link", { name: "読み終わった", exact: true }).click();
            }
            const loading = page.getByRole("status", { name: "書誌情報を読み込み中" });
            await expect(loading).toBeVisible();
            await expect(loading.locator('[data-slot="skeleton"]')).toHaveCount(2);
            await expect(page.getByRole("heading", { name: "本棚" })).toBeVisible();
            for (const [index, title] of ["紙縒りの朝", "紙縒りの夕べ"].entries()) {
                await expect(
                    page.getByRole("link", { name: `${title}の読書記録を見る` }),
                ).toHaveAttribute("href", `/library/${saved[index].recordId}`);
            }
            await expect(loading).toHaveCount(0);
            const shelfQuota = layout.colorScheme === "light" ? 6 : 7;
            expect(await account.bookRequestCount()).toBe(shelfQuota);

            const sourceFilter = page.getByRole("button", { name: "手紙からの出会い" });
            await expect(sourceFilter).toHaveAttribute("aria-pressed", "false");
            await sourceFilter.click();
            await expect(page).toHaveURL("/library?tab=finished&source=letter&page=1");
            await expect(sourceFilter).toHaveAttribute("aria-pressed", "true");
            await expect(page.getByText("手紙からの出会いに該当する本がありません")).toBeVisible();
            expect(await account.bookRequestCount()).toBe(shelfQuota);

            await page.getByRole("link", { name: "読んでみる", exact: true }).click();
            await expect(page.getByText("読んでみたい本はまだありません")).toBeVisible();
            await expect(sourceFilter).toHaveAttribute("aria-pressed", "true");
            await sourceFilter.click();
            await expect(page).toHaveURL("/library?tab=want-to-read&source=all&page=1");
            await expect(sourceFilter).toHaveAttribute("aria-pressed", "false");
            expect(await account.bookRequestCount()).toBe(shelfQuota);

            await page.goto("/library?tab=finished");
            await page.getByRole("link", { name: "紙縒りの朝の読書記録を見る" }).click();
            await expect(page).toHaveURL(`/library/${saved[0].recordId}`);
            await expect(finishedRecordStatus(page)).toBeVisible();
            await expect(loading).toBeVisible();
            await expect(page.getByRole("heading", { name: "紙縒りの朝", level: 1 })).toBeVisible();
            await expect(
                page
                    .getByRole("main")
                    .getByRole("paragraph")
                    .filter({ hasText: /^隔離E2E用の書誌詳細$/ }),
            ).toBeVisible();
            await expect(loading).toHaveCount(0);
            await expect(finishedRecordStatus(page)).toBeVisible();

            // 実際のレイアウトを計測し、PC・一般的なスマートフォン幅の横並びを確認する。
            const cover = page
                .getByRole("main")
                .locator('[data-slot="book-cover"]')
                .filter({ visible: true });
            const title = page.getByRole("heading", { name: "紙縒りの朝", level: 1 });
            await expect
                .poll(async () => {
                    const [coverBox, titleBox] = await Promise.all([
                        cover.boundingBox(),
                        title.boundingBox(),
                    ]);
                    return (
                        coverBox !== null &&
                        titleBox !== null &&
                        titleBox.x >= coverBox.x + coverBox.width &&
                        Math.abs(titleBox.y - coverBox.y) <= 2
                    );
                })
                .toBe(true);

            if (layout.colorScheme === "dark") {
                // 横並びに必要な幅が確保できない環境では、縦並びに戻す。
                await page.setViewportSize({ width: 320, height: 844 });
                await expect
                    .poll(async () => {
                        const [coverBox, titleBox] = await Promise.all([
                            cover.boundingBox(),
                            title.boundingBox(),
                        ]);
                        return (
                            coverBox !== null &&
                            titleBox !== null &&
                            titleBox.y >= coverBox.y + coverBox.height
                        );
                    })
                    .toBe(true);
                await page.setViewportSize(layout.viewport);
            }

            // 本棚2冊と詳細1冊の取得枠を追加で消費する。
            expect(await account.bookRequestCount()).toBe(shelfQuota + 3);
            await page.getByRole("link", { name: "本棚に戻る" }).click();
            // Chromiumでは直前の本棚のURLへ戻り、既定条件への新規遷移と区別する。
            await expect(page).toHaveURL("/library?tab=finished");
            await expect(page.getByRole("heading", { name: "本棚" })).toBeVisible();
        },
    );
}
