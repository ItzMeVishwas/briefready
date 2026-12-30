import { Compass } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useWide } from "@/lib/client/media";
import { BlankBrief } from "./blank-brief";

/**
 * The first screen. The box on the left, and on the right the sheet it is going to fill, already in the place
 * where the finished brief will be.
 */
export function ColdStart({ editor, draft, names, onAttack, onGuide }: { editor: ReactNode; draft: string; names: string[]; onAttack: () => void; onGuide: () => void }) {
  const wide = useWide() ?? true;
  return (
    <div style={{ "--split": "58%" } as CSSProperties} className="bench flex-1 px-3 pb-3 max-lg:pt-2 lg:pl-5">
      <div className="flex min-h-0 flex-col lg:pr-4 lg:pt-[clamp(0.5rem,3.5svh,2.5rem)] lg:pb-3">
        <h2 className="display mb-[clamp(0.875rem,2.4svh,1.5rem)] text-[clamp(1.75rem,min(3.4vw,6.4svh),3rem)]">
          What did your client send?
        </h2>
        {editor}
        {!wide && draft.trim() && <BlankBrief text={draft} names={names} className="sheet mt-6 shrink-0 rounded-xl" />}
        <section aria-labelledby="self-test" className="mt-[clamp(1rem,3.4svh,2rem)] shrink-0 border-t pt-4 max-lg:mt-8">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-4">
            <h3 id="self-test" className="text-[0.9375rem] font-semibold">30-Second Self-Test</h3>
            <Button variant="ghost" data-guide-start onClick={onGuide} className="-mr-2.5 h-9 px-2.5 text-primary max-lg:-ml-2.5 max-lg:h-11"><Compass aria-hidden />First time here? Show Me Around</Button>
          </div>
          <ol className="grid gap-x-8 gap-y-3 text-body md:grid-cols-3">
            <Step n={1}>Pick a sample above, then click any quote to see its proof.</Step>
            <Step n={2}>
              Make up a claim and{" "}
              <Button variant="link" onClick={onAttack} className="h-auto p-0 align-baseline text-sm font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary max-lg:relative max-lg:after:absolute max-lg:after:-inset-2.5">
                Try to Break the Gate
              </Button>
              .
            </Step>
            <Step n={3}>Open Reply, answer as your client, and watch the brief fill.</Step>
          </ol>
        </section>
      </div>
      <span aria-hidden className="max-lg:hidden" />
      <div className="min-h-0 max-lg:hidden">{wide && <BlankBrief text={draft} names={names} className="h-full" />}</div>
    </div>
  );
}

const Step = ({ n, children }: { n: number; children: ReactNode }) => (
  <li className="flex gap-2.5 leading-relaxed">
    <span aria-hidden className="font-semibold text-primary tabular-nums">{n}</span>
    <span>{children}</span>
  </li>
);
