import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { BookSearchScreen } from "@/features/books/components/book-search-screen.tsx";
import { getOnboardingStatus } from "@/features/onboarding/services/get-onboarding-status.ts";
import { Step2BookSelectionScreen } from "@/features/onboarding/components/step2-book-selection-screen.tsx";
import { getStep2ReadingRecords } from "@/features/onboarding/services/get-step2-reading-records.ts";
import { getBooksForDisplay } from "@/features/books/services/get-books-for-display.ts";
import { Step2BookCandidate } from "@/features/onboarding/types.ts";
import { completeOnboardingStep2Action } from "@/features/onboarding/actions/complete-step2.ts";
import { skipOnboardingStep2Action } from "@/features/onboarding/actions/skip-step2.ts";
import { getStep2ResultAction } from "@/features/onboarding/actions/get-step2-result.ts";
import { refreshStep2BooksAction } from "@/features/onboarding/actions/refresh-step2-books.ts";
import { connection } from "next/server";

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

    const step2ReadingRecords = await getStep2ReadingRecords(session.user.id);
    const volumeIds = step2ReadingRecords.map((record) => record.googleVolumeId);

    await connection();

    const result = await getBooksForDisplay({
        userId: session.user.id,
        googleVolumeIds: volumeIds,
    });

    const step2BookCandidates: Step2BookCandidate[] = step2ReadingRecords.map((record) => ({
        ...record,
        book:
            result.status === "completed"
                ? (result.booksByVolumeId.get(record.googleVolumeId) ?? null)
                : null,
    }));

    return (
        <Step2BookSelectionScreen
            books={step2BookCandidates}
            bookFetchStatus={result.status}
            completeOnboardingStep2Action={completeOnboardingStep2Action}
            skipOnboardingStep2Action={skipOnboardingStep2Action}
            getStep2ResultAction={getStep2ResultAction}
            refreshStep2BooksAction={refreshStep2BooksAction}
        />
    );
}
