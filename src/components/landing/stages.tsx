import type { ReactNode } from "react";
import { GATE_SAMPLE, PII_LINE, piiStory, STORY_SAMPLE, topQuestions } from "@/lib/landing/story";
import { PRIORITY_LABEL } from "@/lib/composer/questions";
import { LiveGate } from "./live-gate";
import { Tamper } from "./tamper";
import { StageDiagram, type StageDiagramName } from "./stage-diagram";

export function Stages() {
  return (
    <section aria-labelledby="stages-title" className="border-t py-24 lg:py-32">
      <div className="page-grid">
        <h2 data-rise id="stages-title" className="display col-span-12 text-[clamp(2rem,4.4vw,3.75rem)] lg:col-span-9">
          How a message becomes a brief.
        </h2>
        <Stage diagram="mask" title="PII Guard, in your browser" text="Emails, phone numbers and names you list are swapped for tokens before anything leaves your browser. The map that puts them back never leaves it either.">
          <OffsetMap />
        </Stage>
        <Stage diagram="gate" title="A gate that checks every quote" text="The AI can only suggest. Plain code searches your client’s message for each quote, character by character, and looks nearby for words like “don't”. Try to get something past it.">
          <LiveGate start={GATE_SAMPLE.id} />
        </Stage>
        <Stage diagram="rank" title="Questions, ready to send" text="Every gap becomes one clear question. Scope comes first, then dates, then polish. Copy them as an email or a chat message.">
          <RankedQuestions />
        </Stage>
        <Stage diagram="link" title="A link that proves itself" text="Send the finished brief as a link. The brief travels inside the link, so nothing is stored, and your client’s browser looks up every quote again. Change a line to see what they would see.">
          <Tamper />
        </Stage>
      </div>
    </section>
  );
}

function Stage({ title, text, diagram, children }: { diagram: StageDiagramName; title: string; text: string; children: ReactNode }) {
  return (
    <section className="col-span-12 mt-16 grid grid-cols-subgrid gap-y-8 border-t pt-8 lg:mt-24">
      <div className="col-span-12 lg:col-span-4">
        <h3 className="text-[1.375rem] leading-snug font-semibold tracking-tight text-balance">{title}</h3>
        <p className="mt-3 max-w-[44ch] text-base leading-relaxed text-body">{text}</p>
        <StageDiagram name={diagram} />
      </div>
      <div className="col-span-12 min-w-0 lg:col-span-8 lg:pl-8">{children}</div>
    </section>
  );
}

/** The original line, the masked line, and the map between them. One grid column is one character. */
function OffsetMap() {
  const { masked, replacements } = piiStory();
  const width = Math.max(PII_LINE.length, masked.length);
  const line = "block font-mono font-stretch-75% text-[clamp(1.05rem,4.6vw,2.1rem)] leading-none whitespace-pre";
  const cut = (text: string, spans: Array<readonly [number, number]>, className: string) =>
    spans.flatMap(([from, to], i) => [
      text.slice(spans[i - 1]?.[1] ?? 0, from),
      <span key={from} className={className}>{text.slice(from, to)}</span>,
      i === spans.length - 1 ? text.slice(to) : "",
    ]);
  return (
    <figure className="w-fit max-w-full">
      <p className="mb-3 text-body">In your browser</p>
      <p className={`${line} text-foreground`}>{cut(PII_LINE, replacements.map((r) => [r.start, r.end] as const), "text-primary")}</p>
      <div className={line}>
        <svg aria-hidden data-offset-map viewBox={`0 0 ${width} 10`} preserveAspectRatio="none" className="my-3 h-20 lg:h-28" style={{ width: `${width}ch` }}>
          {replacements.map((r) => (
            <path
              key={r.token}
              d={`M${r.start} 0H${r.end}C${r.end} 5 ${r.maskedEnd} 5 ${r.maskedEnd} 10H${r.maskedStart}C${r.maskedStart} 5 ${r.start} 5 ${r.start} 0Z`}
              fill="var(--primary)"
              fillOpacity={0.14}
              stroke="var(--primary)"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      </div>
      <p className={`${line} text-foreground`}>{cut(masked, replacements.map((r) => [r.maskedStart, r.maskedEnd] as const), "text-primary")}</p>
      <figcaption className="mt-3 text-body">What is sent to the AI</figcaption>
    </figure>
  );
}

const REACH = { P1: 100, P2: 62, P3: 34 };

function RankedQuestions() {
  return (
    <ol className="sheet rounded-xl px-5 py-3 sm:px-8 sm:py-5">
      {topQuestions(STORY_SAMPLE.text).map((q) => (
        <li key={q.id} className="grid grid-cols-8 items-baseline gap-x-6 gap-y-2 border-b py-5 last:border-b-0">
          <div className="col-span-8 md:col-span-2">
            <p className="font-semibold text-foreground">{PRIORITY_LABEL[q.priority]}</p>
            <svg aria-hidden viewBox="0 0 100 4" preserveAspectRatio="none" className="mt-2 h-1 w-full max-w-40">
              <path d="M0 2H100" stroke="var(--border)" strokeWidth={4} />
              <path data-rank d={`M0 2H${REACH[q.priority]}`} stroke="var(--primary)" strokeWidth={4} />
            </svg>
          </div>
          <p className="col-span-8 max-w-[52ch] text-lg leading-snug text-foreground md:col-span-6">{q.text}</p>
        </li>
      ))}
    </ol>
  );
}
