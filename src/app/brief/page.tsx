import type { Metadata } from "next";
import { PageGate } from "@/components/page-gate";
import { SharedBriefView } from "@/components/shared-brief-view";

export const metadata: Metadata = {
  title: "Shared brief",
  description: "A project brief with the client’s own words behind every confirmed line.",
  // Each link is private to whoever was sent it.
  robots: { index: false, follow: false },
};

export default function SharedBriefPage() {
  return (
    <PageGate>
      <SharedBriefView />
    </PageGate>
  );
}
