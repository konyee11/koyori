import preview from "../../../.storybook/preview";
import { Button } from "./button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "./dropdown-menu";

const meta = preview.meta({ title: "UI/DropdownMenu", component: DropdownMenu });

export const Default = meta.story({
    render: () => (
        <div className="flex min-h-56 justify-end">
            <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="outline" />}>
                    表示設定
                </DropdownMenuTrigger>
                <DropdownMenuContent aria-label="表示設定">
                    <DropdownMenuItem>新しい順</DropdownMenuItem>
                    <DropdownMenuItem>古い順</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem disabled>タイトル順</DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    ),
});

export const LongLabel = meta.story({
    render: () => (
        <div className="flex min-h-56 justify-end">
            <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="outline" />}>
                    表示設定
                </DropdownMenuTrigger>
                <DropdownMenuContent aria-label="表示設定">
                    <DropdownMenuItem className="wrap-anywhere">
                        {"最近読み終わった本を、読書記録に登録した順に表示する"}
                    </DropdownMenuItem>
                    <DropdownMenuItem disabled>著者名順</DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    ),
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole("button", { name: "表示設定" }));
    },
});
