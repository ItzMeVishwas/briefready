import type { ReactNode } from "react";
import { GATE_SAMPLE, PII_LINE, piiStory, sharedStory } from "@/lib/landing/story";
import { LiveGate } from "./live-gate";
import { OtherBrief } from "./other-brief";
import { Tamper } from "./tamper";

/** The check itself, given the whole width, and the two places where it protects somebody. */
export function Check() {
  return (
    <>
      <section id="check" aria-labelledby="check-title" className="scroll-mt-15 py-24 lg:py-36">
        <div className="page-grid items-end gap-y-5">
          <h2 data-rise id="check-title" className="display col-span-12 text-[clamp(2rem,4.4vw,3.75rem)] lg:col-span-7">
            Try to get a <span className="whitespace-nowrap">made-up</span> claim past it.
          </h2>
          <p className="col-span-12 max-w-[52ch] text-base leading-relaxed text-body lg:col-span-5 lg:pl-8">
            The AI can only suggest. Plain code then looks for each quote in your client’s message, letter by letter, and reads the words around it for a “don’t”. This is that code, running in your browser.
          </p>
          <div className="col-span-12 mt-10 min-w-0 lg:mt-16"><LiveGate start={GATE_SAMPLE.id} /></div>
        </div>
      </section>
      <section id="other-brief" aria-labelledby="other-title" className="scroll-mt-15 border-t py-24 lg:py-36">
        <div className="page-grid items-end gap-y-5">
          <h2 data-rise id="other-title" className="display col-span-12 text-[clamp(2rem,4.4vw,3.75rem)] lg:col-span-7">
            Already have a brief from ChatGPT?
          </h2>
          <p className="col-span-12 max-w-[52ch] text-base leading-relaxed text-body lg:col-span-5 lg:pl-8">
            Hold it against your client’s message. Each line is looked up word for word, what the AI made up is struck out, and you can turn it into a question for your client. No AI is called, and nothing leaves your browser.
          </p>
          <div className="col-span-12 mt-10 min-w-0 lg:mt-14"><OtherBrief /></div>
        </div>
      </section>
      <section aria-label="What stays private, and what your client can check" className="border-t py-24 lg:py-32">
        <div className="page-grid gap-y-20">
          <Side title="The AI gets a token, not a phone number" text="Emails, common phone formats and the names you list are swapped for tokens before the message goes to the AI. You see what was found before you send, and the key that swaps it back stays in your browser." className="lg:col-span-5">
            <OffsetMap />
          </Side>
          <Side title="Your client can check the brief too" text="Send it as a link. The brief travels inside the link, so nothing is stored, and their browser looks up every quote again. Change a line to see what they would see." className="lg:col-span-7 lg:pl-8">
            <Tamper original={sharedStory()} />
          </Side>
        </div>
      </section>
    </>
  );
}

function Side({ title, text, className, children }: { title: string; text: string; className: string; children: ReactNode }) {
  return (
    <div className={`col-span-12 flex min-w-0 flex-col ${className}`}>
      <h2 className="text-[1.625rem] leading-tight font-semibold tracking-tight text-balance">{title}</h2>
      <p className="mt-3 max-w-[54ch] text-base leading-relaxed text-body">{text}</p>
      <div className="mt-8 min-w-0">{children}</div>
    </div>
  );
}

/** The original line, the masked line, and the map between them. One grid column is one character. */
function OffsetMap() {
  const { masked, replacements } = piiStory();
  const width = Math.max(PII_LINE.length, masked.length);
  const line = "block font-mono font-stretch-75% text-[clamp(1.05rem,4.6vw,1.75rem)] leading-none whitespace-pre lg:text-[clamp(1.2rem,2.1vw,1.95rem)]";
  const cut = (text: string, spans: Array<readonly [number, number]>, className: string) =>
    spans.flatMap(([from, to], i) => [
      text.slice(spans[i - 1]?.[1] ?? 0, from),
      <span key={from} className={className}>{text.slice(from, to)}</span>,
      i === spans.length - 1 ? text.slice(to) : "",
    ]);
  return (
    <figure className="w-fit max-w-full perspective-[1300px]">
      <div className="transform-3d motion-safe:lg:[transform:rotateX(10deg)_rotateY(13deg)]">
        <div className="glass-slab relative px-4 py-4 transform-3d lg:px-5">
          <p className="mb-3 text-body">In your browser</p>
          <p className={`${line} text-foreground`}>{cut(PII_LINE, replacements.map((r) => [r.start, r.end] as const), "text-primary")}</p>
        </div>
        <div className={`${line} px-4 lg:px-5`}>
          <svg aria-hidden data-offset-map viewBox={`0 0 ${width} 10`} preserveAspectRatio="none" className="mt-5 mb-1 h-20 lg:h-36" style={{ width: `${width}ch` }}>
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
        <div className="glass-slab relative px-4 py-4 transform-3d lg:px-5">
          <p className={`${line} text-foreground`}>{cut(masked, replacements.map((r) => [r.maskedStart, r.maskedEnd] as const), "text-primary")}</p>
          <figcaption className="mt-3 text-body">What is sent to the AI</figcaption>
        </div>
      </div>
    </figure>
  );
}
