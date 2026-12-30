import type { Metadata } from "next";
import { AnswerView } from "@/components/answer-view";
import { PageGate } from "@/components/page-gate";

export const metadata: Metadata = {
  title: "Questions about your project",
  description: "Answer one question at a time. Nothing is sent until you send it yourself.",
  // Each link is meant for one client.
  robots: { index: false, follow: false },
};

export default function AnswerPage() {
  return (
    <PageGate>
      <AnswerView />
    </PageGate>
  );
}
