import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/db/client";
import { user } from "@/db/auth-schema";
import { LogoutButton } from "@/features/auth/components/logout-button";

export const instant = false;

export default async function ReceivePage() {
    const session = await auth.api.getSession({
        headers: await headers(),
    });

    if (!session) {
        redirect("/login");
    }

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

    if (currentUser.onboardingStatus !== "completed") {
        redirect("/onboarding");
    }

    return (
        <div className="flex flex-col items-center gap-4 px-4 py-8">
            <h1 className="text-xl font-medium">手紙を受け取る</h1>
            <p>※ 受信機能は後続Issueで実装します。</p>
            <LogoutButton />
        </div>
    );
}
