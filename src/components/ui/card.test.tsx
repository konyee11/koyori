import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { Button } from "./button";
import { Card } from "./card";

it("Cardは見出しと操作ボタンを合成でき、カード本体はタブ順に入らない", async () => {
    const user = userEvent.setup();
    const save = vi.fn();
    render(
        <Card role="region" aria-labelledby="reading-notes-heading">
            <h2 id="reading-notes-heading">読書の記録</h2>
            <Button type="button" onClick={save}>
                記録を保存
            </Button>
        </Card>,
    );

    const card = screen.getByRole("region", { name: "読書の記録" });
    const saveButton = screen.getByRole("button", { name: "記録を保存" });
    expect(card).toContainElement(saveButton);
    await user.tab();
    expect(saveButton).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(save).toHaveBeenCalledOnce();
});
