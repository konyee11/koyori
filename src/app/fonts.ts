import { Gilda_Display, Zen_Kaku_Gothic_New, Zen_Old_Mincho } from "next/font/google";

export const gildaDisplay = Gilda_Display({
    weight: ["400"],
    display: "swap",
    variable: "--font-gilda-display",
    preload: false,
    subsets: ["latin"],
});

export const zenKakuGothicNew = Zen_Kaku_Gothic_New({
    weight: ["400", "500", "700"],
    display: "swap",
    variable: "--font-zen-kaku-gothic-new",
    preload: false,
    subsets: ["latin"],
});

export const zenOldMincho = Zen_Old_Mincho({
    weight: ["400", "500", "700"],
    display: "swap",
    variable: "--font-zen-old-mincho",
    preload: false,
    subsets: ["latin"],
});
