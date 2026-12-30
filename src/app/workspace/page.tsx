import type { Metadata } from "next";
import { PageGate } from "@/components/page-gate";
import { Workspace } from "@/components/workspace";

export const metadata: Metadata = {
  title: "Workspace",
  description: "Paste a client message. See what is confirmed, what is vague and what is missing.",
};

export default function WorkspacePage() {
  return (
    <PageGate>
      <Workspace />
    </PageGate>
  );
}
