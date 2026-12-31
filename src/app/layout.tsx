import type { Metadata, Viewport } from "next";
import { Martian_Mono, Newsreader, Schibsted_Grotesk } from "next/font/google";
import { GateEdge } from "@/components/page-gate";
import { PointerLight } from "@/components/pointer-light";
import { earlyScript } from "@/lib/client/early";
import { BAR, themeScript } from "@/lib/theme/theme";
import "./globals.css";

const schibsted = Schibsted_Grotesk({ variable: "--font-schibsted", subsets: ["latin"] });
// The optical size axis gives large quotes their fine, high-contrast cut.
const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin"], axes: ["opsz"] });
const martian = Martian_Mono({ variable: "--font-martian", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: { default: "BriefReady: client messages into verified briefs", template: "%s | BriefReady" },
  description:
    "Paste a messy client message. BriefReady shows the exact words behind every confirmed detail and writes a question for every gap.",
  openGraph: { type: "website", siteName: "BriefReady" },
  twitter: { card: "summary_large_image" },
  // For Chrome, together with translate="no" below.
  other: { google: "notranslate" },
};

export const viewport: Viewport = { themeColor: BAR.dark };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // A translated page breaks: the browser swaps the text React is keeping, and a client's words are proof only as written.
    <html lang="en" translate="no" data-theme="dark" suppressHydrationWarning className={`${schibsted.variable} ${newsreader.variable} ${martian.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `${themeScript};${earlyScript}` }} />
      </head>
      <body>
        {children}
        <GateEdge />
        <PointerLight />
      </body>
    </html>
  );
}
