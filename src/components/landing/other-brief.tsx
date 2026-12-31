"use client";

import { ArrowRight } from "lucide-react";
import { useInView } from "motion/react";
import Link from "next/link";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { AuditBoard, AuditSummary } from "@/components/audit-board";
import { LinkWait } from "@/components/link-wait";
import { TO_WORKSPACE } from "@/components/page-gate";
import { Segmented } from "@/components/segmented";
import { auditBrief } from "@/lib/audit/audit";
import { exampleBrief } from "@/lib/audit/example";
import { SAMPLES } from "@/lib/samples";
import { CHECK_HREF } from "@/lib/workspace/sample-link";

/** On a phone the three names have to fit beside each other. */
const SHORT: Record<string, string> = { "case-2": "Salon", "case-3": "Coaching", "case-4": "Leave out" };
const messages = SAMPLES.filter((s) => s.id !== "case-1");

/** A brief from another AI, held against the client's message. The same code as in the workspace, run here in the browser. */
export function OtherBrief() {
  const [shown, setShown] = useState(messages[messages.length - 1].id);
  const { text } = messages.find((s) => s.id === shown)!;
  const audit = useMemo(() => auditBrief(text, exampleBrief(text)), [text]);
  const place = useRef<HTMLDivElement>(null);
  // The made-up words are struck out while somebody is looking.
  const seen = useInView(place, { once: true, margin: "0px 0px -30% 0px" });

  return (
    <div ref={place} data-other-brief={shown} style={{ "--play": seen ? "running" : "paused", "--step": "190ms" } as CSSProperties} className="sheet rounded-xl px-5 py-5 sm:px-8 sm:py-7">
      <div className="mb-7 flex flex-wrap items-start justify-between gap-x-8 gap-y-5">
        <div role="status" className="max-w-[44rem] text-base"><AuditSummary audit={audit} /></div>
        <Segmented name="other-brief" label="Whose message" value={shown} onChange={setShown} options={messages.map((s) => ({ id: s.id, content: <><span className="max-sm:hidden">{s.title}</span><span className="sm:hidden">{SHORT[s.id]}</span></> }))} className="max-sm:w-full" />
      </div>
      <AuditBoard key={shown} message={text} audit={audit} title="An AI-style brief" className="lg:gap-x-14" />
      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t pt-5">
        <p className="max-w-[56ch] text-sm text-body">We wrote these briefs as examples. They are not output from another product. The check on them is live.</p>
        <Link href={CHECK_HREF} transitionTypes={TO_WORKSPACE} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-input px-4 text-base font-medium text-foreground transition-colors hover:border-primary hover:bg-selected">
          Check One of Yours
          <ArrowRight aria-hidden className="size-4" />
          <LinkWait />
        </Link>
      </div>
    </div>
  );
}
