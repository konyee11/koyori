import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Step2BookCandidate } from "@/features/onboarding/types.ts";
import { Step2BookSelectionScreen } from "./step2-book-selection-screen";

function createCandidate(number: number): Step2BookCandidate {
    const googleVolumeId = `volume-${number}`;
    return {
        readingRecordId: `record-${number}`,
        googleVolumeId,
        book: {
            googleVolumeId,
            title: `本 ${number}`,
            authors: [`著者 ${number}`],
            publisher: null,
            publishedDate: null,
            thumbnailUrl: null,
            isbn10: null,
            isbn13: null,
            descriptionText: null,
        },
    };
}

function selectionPanel() {
    return within(screen.getByRole("region", { name: "選択中の本" }));
}

function removalLabels() {
    return selectionPanel()
        .getAllByRole("listitem")
        .map((row) => within(row).getByRole("button").getAttribute("aria-label"));
}

describe("オンボーディングSTEP 2の選択パネル", () => {
    it("開閉しても選択順を保持し、個別解除した本の再選択は末尾に追加する", async () => {
        const user = userEvent.setup();
        render(<Step2BookSelectionScreen books={[createCandidate(1), createCandidate(2)]} />);

        const first = screen.getByRole("button", { name: "本 1" });
        const second = screen.getByRole("button", { name: "本 2" });
        const panel = selectionPanel();
        expect(panel.getByRole("button", { name: "この0冊を登録してはじめる" })).toBeDisabled();

        second.focus();
        await user.keyboard(" ");
        await user.click(first);
        expect(first).toHaveAttribute("aria-pressed", "true");
        expect(second).toHaveAttribute("aria-pressed", "true");
        expect(panel.getByRole("button", { name: "この2冊を登録してはじめる" })).toBeDisabled();

        const disclosure = panel.getByRole("button", { name: "選択中の本（2冊）" });
        expect(disclosure).toHaveAttribute("aria-expanded", "false");
        await user.click(disclosure);
        expect(removalLabels()).toEqual(["本 2の選択を解除", "本 1の選択を解除"]);
        await user.click(disclosure);
        expect(panel.queryByRole("list")).not.toBeInTheDocument();
        await user.click(disclosure);
        expect(removalLabels()).toEqual(["本 2の選択を解除", "本 1の選択を解除"]);

        await user.click(panel.getByRole("button", { name: "本 2の選択を解除" }));
        expect(second).toHaveAttribute("aria-pressed", "false");
        expect(removalLabels()).toEqual(["本 1の選択を解除"]);
        await user.click(second);
        expect(removalLabels()).toEqual(["本 1の選択を解除", "本 2の選択を解除"]);
    });

    it("10冊では未選択の本だけを無効にし、候補からの解除とパネルでの全解除ができる", async () => {
        const user = userEvent.setup();
        const books = Array.from({ length: 11 }, (_, index) => createCandidate(index + 1));
        render(<Step2BookSelectionScreen books={books} />);

        const first = screen.getByRole("button", { name: "本 1" });
        const eleventh = screen.getByRole("button", { name: "本 11" });
        const panel = selectionPanel();
        for (let number = 1; number <= 10; number++) {
            await user.click(screen.getByRole("button", { name: `本 ${number}` }));
        }

        expect(eleventh).toBeDisabled();
        await user.click(eleventh);
        expect(eleventh).toHaveAttribute("aria-pressed", "false");
        expect(first).toBeEnabled();
        expect(panel.getByText("選択できる本は10冊までです。")).toBeVisible();
        await user.click(first);
        expect(eleventh).toBeEnabled();
        expect(panel.queryByText("選択できる本は10冊までです。")).not.toBeInTheDocument();
        await user.click(eleventh);

        await user.click(panel.getByRole("button", { name: "選択中の本（10冊）" }));
        expect(removalLabels()).toHaveLength(10);
        expect(removalLabels().at(-1)).toBe("本 11の選択を解除");
        await user.click(panel.getByRole("button", { name: "すべて解除" }));

        expect(panel.getByRole("button", { name: "選択中の本（0冊）" })).toHaveAttribute(
            "aria-expanded",
            "true",
        );
        expect(panel.getByText("選択中の本はありません")).toBeVisible();
        expect(panel.getByRole("button", { name: "すべて解除" })).toBeDisabled();
        for (let number = 1; number <= 11; number++) {
            const candidate = screen.getByRole("button", { name: `本 ${number}` });
            expect(candidate).toHaveAttribute("aria-pressed", "false");
            expect(candidate).toBeEnabled();
        }
    });

    it("書誌未取得でも読書記録ごとに選択・解除でき、パネルにも代替表示を出す", async () => {
        const user = userEvent.setup();
        const available = createCandidate(1);
        const missing = { ...available, readingRecordId: "record-2", book: null };
        render(<Step2BookSelectionScreen books={[available, missing]} />);

        const first = screen.getByRole("button", { name: "本 1" });
        const fallback = screen.getByRole("button", { name: "書誌情報未取得の本 2" });
        expect(screen.queryByRole("search")).not.toBeInTheDocument();
        expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
        expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
        expect(within(fallback).getByText("書誌情報未取得")).toBeVisible();
        await user.click(fallback);
        await user.click(first);
        const panel = selectionPanel();
        await user.click(panel.getByRole("button", { name: "選択中の本（2冊）" }));

        expect(panel.getByText("書誌情報未取得の本 2")).toBeVisible();
        expect(panel.getByText("著者不明")).toBeVisible();
        expect(removalLabels()).toEqual(["書誌情報未取得の本 2の選択を解除", "本 1の選択を解除"]);
        await user.click(panel.getByRole("button", { name: "書誌情報未取得の本 2の選択を解除" }));
        expect(fallback).toHaveAttribute("aria-pressed", "false");
        expect(first).toHaveAttribute("aria-pressed", "true");
    });

    it("読了本が0冊のときは空状態を表示し、確定操作を提供しない", () => {
        render(<Step2BookSelectionScreen books={[]} />);

        expect(screen.getByText("読み終わった本はありません")).toBeVisible();
        expect(
            selectionPanel().getByRole("button", { name: "この0冊を登録してはじめる" }),
        ).toBeDisabled();
    });
});
