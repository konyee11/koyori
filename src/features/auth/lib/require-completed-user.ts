import "server-only";

import { auth } from "@/lib/auth";
import { db } from "@/db/client";
import { user } from "@/db/auth-schema.ts";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";

import { cache } from "react";

type CompletedUser = {
    id: string;
    name: string;
    image: string | null;
};

export const requireCompletedUser = cache(async (): Promise<CompletedUser> => {
    const session = await auth.api.getSession({
        headers: await headers(),
    });

    if (!session) {
        redirect("/login");
    }

    const [currentUser] = await db
        .select({
            id: user.id,
            name: user.name,
            image: user.image,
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

    return {
        id: currentUser.id,
        name: currentUser.name,
        image: currentUser.image,
    };
});
