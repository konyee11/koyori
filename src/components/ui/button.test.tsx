import { render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";

import { Button } from "./button";
import { userEvent } from "@testing-library/user-event";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "./dialog";

describe("Button", () => {
    it("指定された名前で描画される", () => {
        render(<Button>ボタン</Button>);

        expect(screen.getByRole("button", { name: "ボタン" })).toBeInTheDocument();
    });

    it("クリックするとonClickが1回呼び出される", async () => {
        // Arrange
        const user = userEvent.setup();
        const fn = vi.fn();
        render(<Button onClick={fn}>ボタン</Button>);

        // Act
        const button = screen.getByRole("button", { name: "ボタン" });
        await user.click(button);

        // Assert
        expect(fn).toHaveBeenCalledTimes(1);
    });

    it("無効状態ではクリックしてもonClickが呼び出されない", async () => {
        // Arrange：準備
        const user = userEvent.setup();
        const fn = vi.fn();

        render(
            <Button disabled onClick={fn}>
                ボタン
            </Button>,
        );

        const button = screen.getByRole("button", { name: "ボタン" });

        // Assert：無効状態の検証
        expect(button).toBeDisabled();

        // Act：操作
        await user.click(button);

        // Assert：結果の検証
        expect(fn).not.toHaveBeenCalled();
    });

    it("Tabキーでフォーカスできる", async () => {
        // Arrange
        const user = userEvent.setup();
        render(<Button>ボタン</Button>);
        const button = screen.getByRole("button", { name: "ボタン" });
        expect(button).not.toHaveFocus();

        // Act
        await user.tab();

        // Assert
        expect(button).toHaveFocus();
    });

    it.each([
        { label: "Enter", key: "{Enter}" },
        { label: "Space", key: " " },
    ])("$labelキーでonClickが1回呼び出される", async ({ key }) => {
        // Arrange
        const user = userEvent.setup();
        const fn = vi.fn();

        render(<Button onClick={fn}>ボタン</Button>);

        const button = screen.getByRole("button", { name: "ボタン" });

        // Act
        await user.tab();
        expect(button).toHaveFocus();
        await user.keyboard(key);

        // Assert
        expect(fn).toHaveBeenCalledTimes(1);
    });

    it("処理中は名前と状態を通知し、フォーカスとVariantを保つ", async () => {
        const user = userEvent.setup();
        const { rerender } = render(
            <Button variant="destructive" loading={false} loadingLabel="削除しています…">
                削除する
            </Button>,
        );
        await user.tab();
        const button = screen.getByRole("button", { name: "削除する" });

        rerender(
            <Button variant="destructive" loading loadingLabel="削除しています…">
                削除する
            </Button>,
        );

        expect(screen.getByRole("button", { name: "削除しています…", busy: true })).toBe(button);
        expect(button).toHaveFocus();
        expect(button).toHaveAttribute("aria-disabled", "true");
        expect(button).toHaveClass("bg-destructive", "text-destructive-foreground");
        expect(button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    });

    it("処理中はクリック・Enter・Spaceで再送信せず、完了後は再操作できる", async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn((event) => event.preventDefault());
        const onClick = vi.fn();
        const form = (loading: boolean) => (
            <form onSubmit={onSubmit}>
                <Button type="submit" loading={loading} onClick={onClick}>
                    送信する
                </Button>
                <input aria-label="件名" />
            </form>
        );
        const { rerender } = render(form(true));
        const button = screen.getByRole("button", { name: "送信する 処理中" });

        await user.tab();
        await user.click(button);
        await user.keyboard("{Enter} ");
        expect(onClick).not.toHaveBeenCalled();
        expect(onSubmit).not.toHaveBeenCalled();
        expect(button).toHaveFocus();

        await user.tab();
        expect(screen.getByRole("textbox", { name: "件名" })).toHaveFocus();
        rerender(form(false));
        await user.tab({ shift: true });
        await user.keyboard("{Enter}");
        expect(onClick).toHaveBeenCalledTimes(1);
        expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it("アイコンボタンの明示的な名前を保ち、処理中の説明を追加する", () => {
        render(
            <>
                <span id="sync-description">蔵書の同期</span>
                <Button
                    size="icon"
                    loading
                    loadingLabel="同期しています…"
                    render={<button aria-label="同期" aria-describedby="sync-description" />}
                >
                    <span aria-hidden="true">↻</span>
                </Button>
            </>,
        );

        const button = screen.getByRole("button", { name: "同期", busy: true });
        expect(button).toHaveAccessibleDescription("蔵書の同期 同期しています…");
    });

    it("render要素の子・refを引き継ぎ、処理中の要素側のクリックを抑止する", async () => {
        const user = userEvent.setup();
        const onClick = vi.fn();
        const ref = createRef<HTMLButtonElement>();
        const button = (loading: boolean) => (
            <Button
                loading={loading}
                loadingLabel="保存中…"
                render={
                    <button ref={ref} onClick={onClick}>
                        保存する
                    </button>
                }
            />
        );
        const { rerender } = render(button(false));
        expect(screen.getByRole("button", { name: "保存する" })).toBe(ref.current);

        rerender(button(true));
        const pending = screen.getByRole("button", { name: "保存中…" });
        expect(pending).toBe(ref.current);
        await user.click(pending);
        expect(onClick).not.toHaveBeenCalled();
    });

    it("render要素のcaptureによる処理中の操作と入力欄からの暗黙の送信を抑止する", async () => {
        const user = userEvent.setup();
        const calls: string[] = [];
        const form = (loading: boolean) => (
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    calls.push("submit");
                }}
            >
                <input aria-label="件名" />
                <Button
                    type="submit"
                    loading={loading}
                    onClickCapture={() => calls.push("button click capture")}
                    onKeyDownCapture={(event) => calls.push(`button keydown ${event.key}`)}
                    onKeyUpCapture={(event) => calls.push(`button keyup ${event.key}`)}
                    render={
                        <button
                            onClickCapture={(event) => {
                                calls.push("render click capture");
                                if (
                                    loading &&
                                    "preventBaseUIHandler" in event &&
                                    typeof event.preventBaseUIHandler === "function"
                                ) {
                                    event.preventBaseUIHandler();
                                }
                            }}
                            onKeyDownCapture={(event) => calls.push(`render keydown ${event.key}`)}
                            onKeyUpCapture={(event) => calls.push(`render keyup ${event.key}`)}
                        />
                    }
                >
                    送信する
                </Button>
            </form>
        );
        const { rerender } = render(form(true));
        const input = screen.getByRole("textbox", { name: "件名" });
        const button = screen.getByRole("button", { name: "送信する 処理中" });

        await user.click(input);
        await user.keyboard("{Enter}");
        expect(calls).toEqual([]);
        await user.tab();
        expect(button).toHaveFocus();
        calls.length = 0;
        await user.click(button);
        await user.keyboard("{Enter} ");
        expect(calls).toEqual([]);

        rerender(form(false));
        await user.keyboard("{Escape}");
        expect(calls.splice(0)).toEqual([
            "render keydown Escape",
            "button keydown Escape",
            "render keyup Escape",
            "button keyup Escape",
        ]);
        await user.click(input);
        await user.keyboard("{Enter}");
        expect(calls).toEqual(["render click capture", "button click capture", "submit"]);
    });

    it("エラー用のリングはfocus-visibleでないときだけ適用する", () => {
        render(<Button aria-invalid>入力内容を確認する</Button>);

        expect(screen.getByRole("button", { name: "入力内容を確認する" })).toHaveClass(
            "focus-visible:ring-ring",
            "aria-invalid:not-focus-visible:ring-3",
            "aria-invalid:not-focus-visible:ring-destructive/20",
            "dark:aria-invalid:not-focus-visible:ring-destructive/40",
        );
    });

    it("Dialogのrender合成では処理中のCloseを抑止し、完了後に閉じてフォーカスを戻す", async () => {
        const user = userEvent.setup();
        const dialog = (loading: boolean) => (
            <Dialog>
                <DialogTrigger render={<Button />}>開く</DialogTrigger>
                <DialogContent showCloseButton={false}>
                    <DialogTitle>確認</DialogTitle>
                    <DialogClose render={<Button loading={loading} loadingLabel="保存中…" />}>
                        閉じる
                    </DialogClose>
                </DialogContent>
            </Dialog>
        );
        const { rerender } = render(dialog(true));
        const trigger = screen.getByRole("button", { name: "開く" });
        await user.click(trigger);

        const popup = screen.getByRole("dialog", { name: "確認" });
        const close = within(popup).getByRole("button", { name: "保存中…" });
        expect(close).toHaveFocus();
        await user.click(close);
        await user.keyboard("{Enter} ");
        expect(popup).toBeInTheDocument();

        rerender(dialog(false));
        expect(within(popup).getByRole("button", { name: "閉じる" })).toBe(close);
        await user.keyboard("{Enter}");
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
    });
});
