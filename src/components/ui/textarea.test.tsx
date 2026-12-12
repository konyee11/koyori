import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { Textarea } from "./textarea";

describe("Textarea", () => {
    it("ラベルが入力欄の名前になり、クリックで入力欄にフォーカスが移る", async () => {
        const user = userEvent.setup();
        render(
            <>
                <label htmlFor="content">手紙の本文</label>
                <Textarea id="content" />
            </>,
        );

        const textarea = screen.getByRole("textbox", { name: "手紙の本文" });
        expect(textarea).not.toHaveFocus();

        await user.click(screen.getByText("手紙の本文"));
        expect(textarea).toHaveFocus();
    });

    it("複数行を入力でき、空行と行頭・行末の空白を保持する", async () => {
        const user = userEvent.setup();
        render(<Textarea aria-label="本文" />);

        const textarea = screen.getByRole("textbox", { name: "本文" });
        const content = "  一行目  \n\n 二行目 ";
        await user.type(textarea, content);

        expect(textarea).toHaveValue(content);
    });

    it("無効状態では入力値を変更できない", async () => {
        const user = userEvent.setup();
        render(<Textarea aria-label="本文" defaultValue="下書き" disabled />);

        const textarea = screen.getByRole("textbox", { name: "本文" });
        expect(textarea).toBeDisabled();

        await user.type(textarea, "追記");
        expect(textarea).toHaveValue("下書き");
    });

    it("読み取り専用ではフォーカスでき、入力値を編集できない", async () => {
        const user = userEvent.setup();
        const content = "一行目\n二行目";
        render(<Textarea aria-label="本文" defaultValue={content} readOnly />);

        const textarea = screen.getByRole("textbox", { name: "本文" });
        expect(textarea).toHaveAttribute("readonly");

        await user.click(textarea);
        expect(textarea).toHaveFocus();
        await user.keyboard("{End}{Backspace}{Enter}追記");

        expect(textarea).toHaveValue(content);
    });

    it("入力エラーとアクセシブルな説明文を関連付けられる", () => {
        render(
            <>
                <Textarea aria-label="本文" aria-invalid aria-describedby="content-error" />
                <p id="content-error">本文を入力してください。</p>
            </>,
        );

        const textarea = screen.getByRole("textbox", { name: "本文" });
        expect(textarea).toHaveAttribute("aria-invalid", "true");
        expect(textarea).toHaveAccessibleDescription("本文を入力してください。");
    });

    it("Controlled方式では入力と親の状態変更が入力値に反映される", async () => {
        function ControlledTextarea() {
            const [content, setContent] = useState("下書き");
            return (
                <>
                    <Textarea
                        aria-label="本文"
                        value={content}
                        onChange={(event) => setContent(event.target.value)}
                    />
                    <button type="button" onClick={() => setContent("")}>
                        本文を消去
                    </button>
                </>
            );
        }

        const user = userEvent.setup();
        render(<ControlledTextarea />);
        const textarea = screen.getByRole("textbox", { name: "本文" });
        expect(textarea).toHaveValue("下書き");

        await user.type(textarea, "{Enter}追記");
        expect(textarea).toHaveValue("下書き\n追記");

        await user.click(screen.getByRole("button", { name: "本文を消去" }));
        expect(textarea).toHaveValue("");
    });
});
