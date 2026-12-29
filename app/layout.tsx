import type { Metadata, Viewport } from "next";
import { Lexend_Exa, Sacramento } from "next/font/google";
import "./globals.css";

const lexend = Lexend_Exa({ subsets: ["latin"], variable: "--font-lexend" });
const sacramento = Sacramento({ subsets: ["latin"], weight: "400", variable: "--font-sacramento" });

export const metadata: Metadata = {
  title: "LOKI Coffee, unofficial concept",
  description: "Unofficial website concept for LOKI Coffee, DHA Phase 5, Lahore.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#01322f" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${lexend.variable} ${sacramento.variable}`}>
      <body>
        {children}
        <p className="fixed bottom-5 right-5 z-20 text-[9px] font-light tracking-[0.02em] text-cream/85 [text-shadow:0_0_6px_rgb(1_30_27/0.9),0_0_2px_rgb(1_30_27/0.8)] md:right-10">Unofficial concept</p>
      </body>
    </html>
  );
}
