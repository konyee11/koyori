"use client";

import Image from "next/image";
import { BookOpenIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";

type BookCoverProps = {
    thumbnailUrl: string | null;
    className?: string;
};

/**
 * 書籍の表紙を表示する。
 * 表紙が存在しない場合や取得に失敗した場合は代替アイコンを表示する。
 */
export function BookCover({ thumbnailUrl, className }: BookCoverProps) {
    // 取得に失敗した画像URLを保持する。
    const [failedUrl, setFailedUrl] = useState<string | null>(null);

    const showFallback = !thumbnailUrl || failedUrl === thumbnailUrl;

    return (
        <span
            data-slot="book-cover"
            className={cn(
                "flex aspect-2/3 w-18 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-muted",
                className,
            )}
        >
            {showFallback ? (
                <BookOpenIcon className="size-6 text-muted-foreground" aria-hidden="true" />
            ) : (
                <Image
                    src={thumbnailUrl}
                    alt=""
                    width={72}
                    height={108}
                    unoptimized
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                    onError={() => setFailedUrl(thumbnailUrl)}
                />
            )}
        </span>
    );
}
