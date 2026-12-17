import { requireCompletedUser } from "@/features/auth/lib/require-completed-user";

export const instant = false;

export default async function LettersPage() {
    await requireCompletedUser();

    return (
        <div className="flex flex-col items-center gap-4 px-4 py-8">
            <h1 className="text-xl font-medium">手紙管理</h1>
            <p>※ 手紙管理機能は後続Issueで実装します。</p>
        </div>
    );
}
