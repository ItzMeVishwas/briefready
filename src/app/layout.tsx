import type { Metadata, Viewport } from "next";
import { Newsreader, Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

const schibsted = Schibsted_Grotesk({ variable: "--font-schibsted", subsets: ["latin"] });
const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "BriefReady: project brief review",
  description:
    "Paste a client message. See what is confirmed, what is vague and what is missing, then copy a brief and the questions to ask.",
};

export const viewport: Viewport = { themeColor: "#080D1A", colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`dark ${schibsted.variable} ${newsreader.variable}`}>
      <body>{children}</body>
    </html>
  );
}
