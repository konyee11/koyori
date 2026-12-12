import preview from "../../../.storybook/preview";
import { Skeleton } from "./skeleton";

const meta = preview.meta({ title: "UI/Skeleton", component: Skeleton });

export const Shapes = meta.story({
    render: () => (
        <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-18 w-12" />
        </div>
    ),
});

const bookRowClass =
    "grid min-w-0 grid-cols-[3rem_minmax(0,1fr)] items-center gap-2 rounded-md p-4";

export const BookRow = meta.story({
    render: () => (
        <div className="grid w-full max-w-90 gap-2">
            <div role="status">
                <span className="sr-only">書籍を読み込み中…</span>
                <div className={bookRowClass} data-example="placeholder">
                    <Skeleton className="h-18 w-12" />
                    <div className="grid gap-2">
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-4 w-1/2" />
                    </div>
                </div>
            </div>
            <div className={bookRowClass} data-example="loaded">
                <div aria-hidden="true" className="h-18 w-12 rounded-sm bg-primary" />
                <div className="grid gap-2 text-(length:--text-small) leading-4">
                    <p className="font-bold">夜の図書室</p>
                    <p className="text-muted-foreground">青木 春</p>
                </div>
            </div>
        </div>
    ),
});
