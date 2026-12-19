import type { Metadata, Viewport } from "next";
import { Anek_Latin, JetBrains_Mono, Mukta } from "next/font/google";
import { GlassToaster } from "@/components/liquid-glass/glass-toast";
import "./globals.css";

// Both families are by Ek Type in Mumbai and have matching Devanagari, for when the notice is offered in Hindi.
const anek = Anek_Latin({ subsets: ["latin"], axes: ["wdth"], variable: "--font-anek" });
const mukta = Mukta({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-mukta" });
// Only for the pangolin, which needs every character to be the same width.
const art = JetBrains_Mono({ subsets: ["latin"], weight: "700", variable: "--font-art-mono" });

export const metadata: Metadata = {
  title: { default: "True-up: never start work on half a file", template: "%s | True-up" },
  description: "True-up checks the documents your clients send, tells them what is missing in plain words, and shows your accounting firm which files are ready to start.",
};
export const viewport: Viewport = { themeColor: "#f2b705" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${anek.variable} ${mukta.variable} ${art.variable}`}>
      <body>
        {children}
        <GlassToaster />
      </body>
    </html>
  );
}
