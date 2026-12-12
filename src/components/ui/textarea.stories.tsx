import preview from "../../../.storybook/preview";

import { Textarea } from "./textarea";
import { useState } from "react";

const meta = preview.meta({
    title: "UI/Textarea",
    component: Textarea,
    args: {
        placeholder: "この本の魅力を伝えてみましょう。",
    },
});

export const Default = meta.story({});

export const LongContent = meta.story({
    args: {
        defaultValue: `この本を読み終えたとき、しばらく物語の世界から離れることができませんでした。

登場人物たちが悩みながらも自分なりの答えを見つけていく姿が、とても印象に残っています。特に、何気ない日常の描写や、言葉にできない感情を丁寧に表現しているところに魅力を感じました。

普段は当たり前だと思っていることも、少し視点を変えるだけで違った意味を持つのかもしれません。この本は、そんな小さな気づきを与えてくれる一冊でした。

忙しい日々の中で、自分自身や大切な人との関係を見つめ直したくなったときに、ぜひ読んでみてほしいです。

あなたにとっても、心に残る一冊になりますように。`,
    },
});

export const Disabled = meta.story({
    args: {
        disabled: true,
    },
});

export const Invalid = meta.story({
    render: (args) => (
        <div className="flex flex-col gap-2">
            <Textarea
                {...args}
                aria-label="本文"
                defaultValue="無効な文章"
                aria-invalid
                aria-describedby="content-error"
            />
            <p id="content-error" className="text-(length:--text-small) text-error">
                無効な入力です
            </p>
        </div>
    ),
});

export const Controlled = meta.story({
    render: function Render(args) {
        const [content, setContent] = useState("");

        return <Textarea {...args} value={content} onChange={(e) => setContent(e.target.value)} />;
    },
});
