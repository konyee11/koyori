import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/db/client";
import { user } from "@/db/auth-schema";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { SkipStep1Button } from "@/features/onboarding/components/skip-step1-button";

export const instant = false;

export default async function OnboardingPage() {
    // 1. サーバー側でログイン状態を確認
    const session = await auth.api.getSession({
        headers: await headers(),
    });

    // 未ログインならログイン画面へ
    if (!session) {
        redirect("/login");
    }

    // 2. データベースから現在の進捗を取得
    const [currentUser] = await db
        .select({
            onboardingStatus: user.onboarding_status,
        })
        .from(user)
        .where(eq(user.id, session.user.id))
        .limit(1);

    if (!currentUser) {
        redirect("/login");
    }

    // 3. 初回設定が完了していればメイン画面へ
    if (currentUser.onboardingStatus === "completed") {
        redirect("/receive");
    }

    if (currentUser.onboardingStatus !== "step1" && currentUser.onboardingStatus !== "step2") {
        throw new Error("オンボーディングの状態が不正です");
    }

    const isStep1 = currentUser.onboardingStatus === "step1";

    // 4. 未完了の場合は現在のステップを表示
    return (
        <div className="flex flex-col items-center gap-4 px-4 py-8">
            <LogoutButton />

            <h1 className="text-xl font-medium">初回設定 STEP {isStep1 ? "1" : "2"}</h1>

            <p className="text-center text-stone-600 dark:text-stone-400">
                {isStep1 ? "読み終わった本を登録しましょう。" : "名刺代わりの10冊を選びましょう。"}
            </p>

            <p className="text-sm text-stone-500">※ 初回設定機能は後続Issueで実装します。</p>
            {isStep1 && <SkipStep1Button />}
        </div>
    );
}
