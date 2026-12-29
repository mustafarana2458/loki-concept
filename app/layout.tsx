import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LOKI Coffee, unofficial concept",
  description: "Unofficial website concept for LOKI Coffee, DHA Phase 5, Lahore.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#01322f" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        {children}
        <p className="fixed bottom-3 right-4 z-10 text-[11px] opacity-60">Unofficial concept</p>
      </body>
    </html>
  );
}
