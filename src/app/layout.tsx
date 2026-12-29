import type { Metadata, Viewport } from "next";
import { Martian_Mono, Newsreader, Schibsted_Grotesk } from "next/font/google";
import { GateEdge } from "@/components/page-gate";
import { PointerLight } from "@/components/pointer-light";
import "./globals.css";

const schibsted = Schibsted_Grotesk({ variable: "--font-schibsted", subsets: ["latin"] });
// The optical size axis gives large quotes their fine, high-contrast cut.
const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin"], axes: ["opsz"] });
const martian = Martian_Mono({ variable: "--font-martian", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: { default: "BriefReady: client messages into verified briefs", template: "%s | BriefReady" },
  description:
    "Paste a messy client message. BriefReady shows the exact words behind every confirmed detail and writes a question for every gap.",
};

export const viewport: Viewport = { themeColor: "#080D1A", colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`dark ${schibsted.variable} ${newsreader.variable} ${martian.variable}`}>
      <body>
        {children}
        <GateEdge />
        <PointerLight />
      </body>
    </html>
  );
}
