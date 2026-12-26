import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { BookSearchScreen } from "@/features/books/components/book-search-screen.tsx";
import { getOnboardingStatus } from "@/features/onboarding/services/get-onboarding-status.ts";

export const instant = false;

export default async function OnboardingPage() {
    const session = await auth.api.getSession({
        headers: await headers(),
    });

    if (!session) {
        redirect("/login");
    }

    const onboardingStatus = await getOnboardingStatus(session.user.id);

    if (onboardingStatus === null) {
        redirect("/login");
    }

    if (onboardingStatus === "completed") {
        redirect("/receive");
    }

    if (onboardingStatus === "step1") {
        return (
            <>
                <h1 className="text-xl font-medium">初回設定 STEP 1</h1>
                <p>読み終わった本を登録しましょう</p>
                <BookSearchScreen mode="onboarding" />
            </>
        );
    }

    // STEP 2の画面実装までは、進捗ゲートの遷移先を仮表示する。
    return (
        <div className="flex flex-col items-center gap-4 px-4 py-8">
            <h1 className="text-xl font-medium">初回設定 STEP 2</h1>

            <p className="text-center text-stone-600 dark:text-stone-400">
                名刺代わりの10冊を選びましょう。
            </p>

            <p className="text-sm text-stone-500">※ 初回設定機能は後続Issueで実装します。</p>
        </div>
    );
}
