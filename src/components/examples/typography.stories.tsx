import type { Meta, StoryObj } from "@storybook/nextjs-vite";

function Typography() {
    return (
        <div className="mx-auto flex max-w-2xl flex-col gap-8 p-6">
            <section className="space-y-3">
                <p className="text-xs text-muted-foreground">Brand — Gilda Display</p>
                <p className="text-5xl [font-family:var(--font-gilda-display)]">Koyori</p>
            </section>

            <section className="space-y-3 border-t pt-6">
                <p className="text-xs text-muted-foreground">Heading — Zen Old Mincho</p>
                <p className="text-2xl font-medium [font-family:var(--font-zen-old-mincho)]">
                    あなたの一冊が、誰かの次の一冊に。
                </p>
            </section>

            <section className="space-y-3 border-t pt-6">
                <p className="text-xs text-muted-foreground">Body — Zen Kaku Gothic New</p>
                <p className="font-sans text-base">心に残った一冊を、手紙に添えて届けましょう。</p>
            </section>

            <section className="space-y-4 border-t pt-6 font-sans">
                <p className="text-xs text-muted-foreground">Font Weight</p>

                <p className="font-normal">400 — 本を通じて、人とつながる。</p>
                <p className="font-medium">500 — 本を通じて、人とつながる。</p>
                <p className="font-semibold">600 — 本を通じて、人とつながる。</p>
                <p className="font-bold">700 — 本を通じて、人とつながる。</p>
            </section>
        </div>
    );
}

const meta = {
    title: "Foundations/Typography",
    component: Typography,
    parameters: {
        layout: "fullscreen",
    },
} satisfies Meta<typeof Typography>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
