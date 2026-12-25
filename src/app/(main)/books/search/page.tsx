import { BookSearchScreen } from "@/features/books/components/book-search-screen.tsx";
import { requireCompletedUser } from "@/features/auth/lib/require-completed-user.ts";

export const instant = false;

export default async function BookSearchPage() {
    await requireCompletedUser();

    return <BookSearchScreen />;
}
