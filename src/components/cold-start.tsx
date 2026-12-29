import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** A short tour to follow, or ignore, while there is no message yet. It goes away with the first review. */
export function ColdStart({ onAttack }: { onAttack: () => void }) {
  return (
    <section aria-labelledby="self-test" className="relative px-4 pt-4 pb-8 lg:px-7">
      <h2 id="self-test" className="mb-4 text-lg font-semibold">30-Second Self-Test</h2>
      <ol className="grid gap-x-11 gap-y-8 lg:grid-cols-3">
        <Step n={1} title="Pick a sample">
          Or paste a real client message. The review starts at once and takes a few seconds.
        </Step>
        <Step n={2} title="Click a quote to trace its proof">
          Seven parts are each marked Confirmed, Unclear or Missing. Anything not proven reads “To be confirmed” and
          becomes a question for the client.
        </Step>
        <Step n={3} title="Try to break the gate">
          Send it a made-up claim and see whether it gets through. Then edit the brief and copy the questions.
          <Button variant="outline" onClick={onAttack} className="mt-3 flex h-9 bg-transparent px-3 text-foreground max-lg:h-11 dark:bg-transparent">
            Try to Break the Gate
          </Button>
        </Step>
      </ol>
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="border-t border-input pt-3">
      <h3 className="flex items-baseline gap-2.5 text-[0.9375rem] font-semibold">
        <span aria-hidden className="text-primary tabular-nums">{n}</span>
        {title}
      </h3>
      <div className="mt-2 max-w-[48ch] leading-relaxed text-body">{children}</div>
    </li>
  );
}
