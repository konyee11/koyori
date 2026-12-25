import type { ComponentProps } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
    NavigationGuardProvider,
    useNavigationGuard,
} from "@/components/providers/navigation-guard-provider";
import type { BookSearchResponse, OwnReadingRecord } from "@/features/books/types";
import { BookSearchResultItem } from "./book-search-result-item";

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));

// Next.jsのonNavigateで遷移が抑止されたかを確認する。
vi.mock("next/link", () => ({
    default: ({
        onNavigate,
        ...props
    }: ComponentProps<"a"> & {
        onNavigate: (event: { preventDefault: () => void }) => void;
    }) => (
        <a
            {...props}
            onClick={(event) => {
                event.preventDefault();
                const preventDefault = vi.fn();
                onNavigate({ preventDefault });
                if (!preventDefault.mock.calls.length) navigate(props.href);
            }}
        />
    ),
}));

const book: BookSearchResponse["items"][number] = {
    googleVolumeId: "volume-id",
    title: "試験用の本",
    authors: ["試験用の著者"],
    publisher: null,
    publishedDate: null,
    thumbnailUrl: null,
    readingRecordId: null,
    readingStatus: null,
    registrationProof: "test-proof",
};

function BlockNavigationButton() {
    const { setIsBlocked } = useNavigationGuard();
    return <button onClick={() => setIsBlocked(true)}>未保存状態にする</button>;
}

function renderItem(record: OwnReadingRecord, selected = false, selectionDisabled = false) {
    const onToggle = vi.fn();
    render(
        <NavigationGuardProvider>
            <BlockNavigationButton />
            <ul>
                <BookSearchResultItem
                    item={{ ...book, ...record }}
                    selected={selected}
                    selectionDisabled={selectionDisabled}
                    onToggle={onToggle}
                />
            </ul>
        </NavigationGuardProvider>,
    );
    return onToggle;
}

afterEach(() => {
    vi.restoreAllMocks();
    navigate.mockClear();
});

describe("BookSearchResultItem", () => {
    it("未登録の書籍は行全体で選択でき、記録リンクを表示しない", async () => {
        const onToggle = renderItem({ readingRecordId: null, readingStatus: null });
        const selection = screen.getByRole("button", { name: /試験用の本/ });
        expect(selection).toHaveAttribute("aria-pressed", "false");
        expect(screen.queryByRole("link")).not.toBeInTheDocument();
        await userEvent.click(selection);
        expect(onToggle).toHaveBeenCalledOnce();
        expect(screen.getByRole("button", { name: "詳細" })).toBeEnabled();
    });

    it.each([
        ["want_to_read", "読んでみる"],
        ["finished", "読み終わった"],
    ] as const)(
        "登録済み（%s）は独立した状態タグから本人の読書記録へ移動する",
        async (readingStatus, label) => {
            const onToggle = renderItem(
                { readingRecordId: "record-id", readingStatus },
                false,
                true,
            );
            const link = screen.getByRole("link", { name: new RegExp(label) });
            expect(link).toHaveAttribute("href", "/library/record-id");
            expect(link).toHaveTextContent(label);
            expect(link.closest("button")).toBeNull();
            expect(screen.queryByRole("button", { name: /試験用の本/ })).toBeNull();
            expect(screen.getByRole("button", { name: "詳細" })).toBeEnabled();
            const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
            await userEvent.click(link);
            expect(confirm).not.toHaveBeenCalled();
            expect(navigate).toHaveBeenCalledWith("/library/record-id");
            expect(onToggle).not.toHaveBeenCalled();
        },
    );

    it("未保存の選択があるときは状態タグでも離脱確認を行う", async () => {
        renderItem({ readingRecordId: "record-id", readingStatus: "finished" }, false, true);
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: "未保存状態にする" }));
        const confirm = vi
            .spyOn(window, "confirm")
            .mockReturnValueOnce(false)
            .mockReturnValue(true);
        const link = screen.getByRole("link", { name: /読書記録を見る/ });
        await user.click(link);
        expect(confirm).toHaveBeenCalledOnce();
        expect(navigate).not.toHaveBeenCalled();
        await user.click(link);
        expect(confirm).toHaveBeenCalledTimes(2);
        expect(navigate).toHaveBeenCalledWith("/library/record-id");
    });

    it("選択上限に達した未登録書籍は選択できない", async () => {
        const onToggle = renderItem({ readingRecordId: null, readingStatus: null }, false, true);
        const button = screen.getByRole("button", { name: /試験用の本/ });
        expect(button).toBeDisabled();
        await userEvent.click(button);
        expect(onToggle).not.toHaveBeenCalled();
    });
});
