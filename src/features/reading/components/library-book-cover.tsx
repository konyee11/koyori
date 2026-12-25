"use client";

import Image from "next/image";
import { BookOpenIcon, MailIcon } from "lucide-react";
import { useState } from "react";
import { BrandSymbol } from "@/components/ui/brand-symbol";
import type { BookDetail } from "@/features/books/types";

const SLOT_RATIO = 2 / 3;

/** 表紙の実際の比率を保ち、推薦元マークをその右上に配置する。 */
export function LibraryBookCover({
    book,
    hasSourceLetter,
}: {
    book: BookDetail | null;
    hasSourceLetter: boolean;
}) {
    const thumbnailUrl = book?.thumbnailUrl ?? null;
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    const [loadedImage, setLoadedImage] = useState<{ url: string; ratio: number } | null>(null);
    const showImage = thumbnailUrl !== null && failedUrl !== thumbnailUrl;
    const ratio = showImage && loadedImage?.url === thumbnailUrl ? loadedImage.ratio : SLOT_RATIO;

    return (
        <span className="flex aspect-2/3 w-full items-end justify-center">
            <span
                className="relative block"
                style={{ aspectRatio: ratio, width: `${Math.min(1, ratio / SLOT_RATIO) * 100}%` }}
            >
                {showImage ? (
                    <Image
                        src={thumbnailUrl}
                        alt=""
                        width={200}
                        height={300}
                        unoptimized
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 size-full rounded-[2px] object-contain shadow-sm"
                        onLoad={({ currentTarget }) => {
                            if (currentTarget.naturalWidth && currentTarget.naturalHeight) {
                                setLoadedImage({
                                    url: thumbnailUrl,
                                    ratio: currentTarget.naturalWidth / currentTarget.naturalHeight,
                                });
                            }
                        }}
                        onError={() => setFailedUrl(thumbnailUrl)}
                    />
                ) : (
                    // 書誌ありの表紙欠損は装丁風に、書誌自体の欠損は明示的な代替表紙にする。
                    <span className="absolute inset-0 flex flex-col items-center justify-evenly overflow-hidden rounded-[2px] bg-primary px-2 py-3 text-center text-primary-foreground shadow-sm">
                        <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-1.5 border border-brand-accent/80"
                        />
                        <span className="relative flex max-w-full justify-center">
                            {book ? (
                                <BrandSymbol remainingCount={3} />
                            ) : (
                                <BookOpenIcon className="size-7" aria-hidden="true" />
                            )}
                        </span>
                        <span className="relative w-full line-clamp-3 wrap-anywhere font-heading text-xs leading-relaxed sm:text-sm">
                            {book?.title ?? "書誌情報未取得"}
                        </span>
                        {book && (
                            <span className="relative w-full line-clamp-2 wrap-anywhere text-[0.6875rem] leading-snug">
                                {book.authors.length ? book.authors.join("、") : "著者不明"}
                            </span>
                        )}
                    </span>
                )}
                {hasSourceLetter && (
                    <span
                        aria-hidden="true"
                        data-slot="source-letter-mark"
                        className="absolute top-0 right-0 flex size-6 translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border-subtle bg-card text-primary shadow-sm sm:size-7"
                    >
                        <MailIcon className="size-3.5 sm:size-4" />
                    </span>
                )}
            </span>
        </span>
    );
}
