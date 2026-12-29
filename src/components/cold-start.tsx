import type { ReactNode } from "react";
import { DIMENSIONS } from "@/lib/dimensions";

/** What the three panes will hold, before there is a message to fill them. */
export function ColdStart() {
  return (
    <div className="relative grid gap-x-3 gap-y-8 px-4 pt-4 pb-8 lg:grid-cols-12 lg:px-3">
      <Step n="01" title="Original message">
        The client&apos;s words, untouched. Vague phrases are marked with the risk each one creates for you.
      </Step>
      <Step n="02" title="Verified 7-dimension review" list={DIMENSIONS.map((d) => d.label)}>
        Each part is marked Confirmed, Unclear or Missing. Confirmed always shows the exact quote.
      </Step>
      <Step n="03" title="Draft brief & client reply" list={["Editable brief", "Deliverables checklist", "Ranked questions, as email or chat"]}>
        Only proven facts go in. Everything else reads “To be confirmed” and becomes a question.
      </Step>
    </div>
  );
}

function Step({ n, title, list, children }: { n: string; title: string; list?: string[]; children: ReactNode }) {
  return (
    <section className="lg:col-span-4 lg:px-4">
      <h2 className="flex items-baseline gap-2.5 border-t border-input pt-3 text-[0.9375rem] font-semibold">
        <span className="measure font-normal text-body">{n}</span>
        {title}
      </h2>
      <p className="mt-2 max-w-[48ch] leading-relaxed text-body">{children}</p>
      {list && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-body">
          {list.map((entry) => <li key={entry} className="before:mr-2 before:inline-block before:h-px before:w-2.5 before:bg-muted-foreground before:align-middle">{entry}</li>)}
        </ul>
      )}
    </section>
  );
}
