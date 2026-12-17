import type { Metadata } from "next";
import "./globals.css";
import { gildaDisplay, zenKakuGothicNew, zenOldMincho } from "@/app/fonts.ts";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { MotionPreferenceProvider } from "@/components/providers/motion-preference-provider";

export const metadata: Metadata = {
    title: "Koyori",
    description: "あなたの一冊が、誰かの次の一冊に。手紙を通じて、新しい本と出会う読書サービス。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
    return (
        <html
            suppressHydrationWarning
            lang="ja"
            className={`${gildaDisplay.variable} ${zenKakuGothicNew.variable} ${zenOldMincho.variable} h-full antialiased`}
        >
            <body className="min-h-full flex flex-col">
                <ThemeProvider>
                    <MotionPreferenceProvider>{children}</MotionPreferenceProvider>
                </ThemeProvider>
            </body>
        </html>
    );
}
