import preview from "../../../.storybook/preview";
import { Card } from "./card";

const meta = preview.meta({ title: "UI/Card", component: Card });

export const Default = meta.story({
    render: () => (
        <Card className="w-full max-w-sm">
            <h2 className="text-lg leading-(--leading-heading) font-bold">読書の記録</h2>
            <p className="text-(length:--text-small) leading-(--leading-body) text-muted-foreground">
                読み終わった本と、そのときの感想を振り返れます。
            </p>
        </Card>
    ),
});

export const NarrowWithLongContent = meta.story({
    render: () => (
        <Card className="w-full max-w-64 p-4">
            <h2 className="text-lg leading-(--leading-heading) font-bold">
                読み返したい本と、読書会の記録
            </h2>
            <p className="text-(length:--text-small) leading-(--leading-body) text-muted-foreground">
                読書会で話題に上がった一節や、読み返したい本をまとめておくと、次に本を開くときに見つけやすくなります。
                共有用の記録名 ReadingNotesForOurNextBookClubMeetingWithoutSpaces
            </p>
        </Card>
    ),
});
