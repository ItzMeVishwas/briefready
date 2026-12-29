import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DIMENSIONS } from "@/lib/dimensions";

/** A short tour to follow, or ignore, while there is no message yet. It goes away with the first review. */
export function ColdStart({ onAttack }: { onAttack: () => void }) {
  return (
    <section aria-labelledby="self-test" className="relative px-4 pt-4 pb-8 lg:px-7">
      <h2 id="self-test" className="mb-4 text-lg font-semibold">30-Second Self-Test</h2>
      <ol className="grid gap-x-11 gap-y-8 lg:grid-cols-3">
        <Step n="01" title="Pick a sample">
          Or paste a real client message. The review starts at once and takes a few seconds.
        </Step>
        <Step n="02" title="Click a quote to trace its proof" list={DIMENSIONS.map((d) => d.label)}>
          Seven parts are each marked Confirmed, Unclear or Missing. Anything not proven reads “To be confirmed” and
          becomes a question for the client.
        </Step>
        <Step n="03" title="Try to break the gate">
          Send it a made-up claim and see whether it gets through. Then edit the brief and copy the questions.
          <Button variant="outline" onClick={onAttack} className="mt-3 flex h-9 bg-transparent px-3 text-foreground max-lg:h-11 dark:bg-transparent">
            Try to Break the Gate
          </Button>
        </Step>
      </ol>
    </section>
  );
}

function Step({ n, title, list, children }: { n: string; title: string; list?: string[]; children: ReactNode }) {
  return (
    <li className="border-t border-input pt-3">
      <h3 className="flex items-baseline gap-2.5 text-[0.9375rem] font-semibold">
        <span aria-hidden className="measure font-normal text-body">{n}</span>
        {title}
      </h3>
      <div className="mt-2 max-w-[48ch] leading-relaxed text-body">{children}</div>
      {list && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-body">
          {list.map((entry) => <li key={entry} className="before:mr-2 before:inline-block before:h-px before:w-2.5 before:bg-muted-foreground before:align-middle">{entry}</li>)}
        </ul>
      )}
    </li>
  );
}
