"use client";

import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DialogBody,
} from "@/components/ui/dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useBookDetail } from "@/features/books/hooks/use-book-detail.ts";
import { BookDetailContent } from "@/features/books/components/book-detail-content.tsx";
import { InlineLoading } from "@/components/ui/inline-loading.tsx";
import { ErrorState } from "@/components/ui/error-state.tsx";

type BookDetailDialogProps = {
    volumeId: string;
};

/** 検索結果の書誌詳細を、選択操作とは独立した閲覧専用モーダルで表示する。 */
export function BookDetailDialog({ volumeId }: BookDetailDialogProps) {
    const { detail, status, error, fetchBookDetails, cancel, isRetryBlocked } = useBookDetail();

    function handleOpenChange(open: boolean) {
        // 開く際は対象書籍の取得済みデータを再利用し、不要なAPI通信を避ける。
        const hasDetail = status === "success" && detail?.googleVolumeId === volumeId;
        if (open && !hasDetail) {
            void fetchBookDetails(volumeId);
        } else if (!open) {
            // 閉じた際は進行中の通信を中断する。取得済みデータや待機制限は維持する。
            cancel();
        }
    }

    return (
        <Dialog onOpenChange={handleOpenChange}>
            <DialogTrigger render={<Button variant="outline" size="sm" />}>詳細</DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>書籍詳細</DialogTitle>
                </DialogHeader>

                <DialogBody>
                    {status === "loading" && (
                        <InlineLoading role="status" label="書誌情報を取得しています..." />
                    )}
                    {status === "success" && detail && <BookDetailContent detail={detail} />}
                    {status === "error" && (
                        <ErrorState heading="書誌情報を取得できませんでした" description={error}>
                            <Button
                                onClick={() => fetchBookDetails(volumeId)}
                                disabled={isRetryBlocked}
                            >
                                もう一度試す
                            </Button>
                        </ErrorState>
                    )}
                </DialogBody>
            </DialogContent>
        </Dialog>
    );
}
