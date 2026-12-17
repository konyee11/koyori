import { requireCompletedUser } from "@/features/auth/lib/require-completed-user";

export const instant = false;

export default async function ReceivePage() {
    await requireCompletedUser();

    return (
        <div className="flex flex-col items-center gap-4 px-4 py-8">
            <h1 className="text-xl font-medium">手紙を受け取る</h1>
            <p>※ 受信機能は後続Issueで実装します。</p>
        </div>
    );
}
