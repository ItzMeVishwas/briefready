import { FIGURES, LINKS } from "@/lib/landing/figures";
import { cn } from "@/lib/utils";

const { messages, total, confirmed, wrong, facts, held, skipped } = FIGURES.traps;
const OUTCOMES = [
  { count: wrong, name: "were Confirmed by mistake", detail: "They read as work, or as a limit. You would have to catch these.", bar: "[--tone:var(--missing-tone)]", text: "text-missing" },
  { count: facts, name: "were Confirmed as facts", detail: "The line itself says that they have it, or that somebody else does it.", bar: "[--tone:var(--confirmed-tone)]", text: "text-confirmed" },
  { count: held, name: "were held back as Unclear", detail: "Right. The brief asks about them.", bar: "[--tone:var(--unclear-tone)]", text: "text-unclear" },
  { count: skipped, name: "were never suggested", detail: "The AI passed over them.", bar: "[--tone:var(--try-none)]", text: "text-foreground" },
];

const LIMITS = [
  "Confirmed means your client wrote those words. It can’t tell you whether they still want it.",
  "It finds refusals through lists of common wording. One phrased in a new way can slip through.",
  "The privacy guard finds emails and common phone formats. It can miss a name, and it doesn’t look for addresses.",
  "A client’s answer is checked for its form: a date, an amount, more than a word. A longer answer that misses the point still passes.",
  "Friends have looked at it, and their remarks changed the design. No freelancer or client has used it on a real job yet. Every message on this page is made up.",
];

const FACTS: Array<[string, string]> = [
  [`${FIGURES.tests.toLocaleString("en-US")} automated tests`, `They run on every push. ${FIGURES.adversarialCases} of them are traps: refusals, clashing dates and orders aimed at the AI.`],
  ["No account, no database", "Your session is saved in this browser only, and one click clears it."],
  ["Zero data retention", "Turned on for our Groq account, so the AI provider does not keep what it is sent."],
];

/** What was measured, what it still gets wrong, and what stands behind it. */
export function Limits() {
  return (
    <section id="limits" aria-labelledby="limits-title" className="wide-sheet scroll-mt-15 py-24 lg:py-32">
      <div className="page-grid">
        <h2 data-rise id="limits-title" className="display col-span-12 text-[clamp(2rem,4.4vw,3.75rem)] lg:col-span-8">
          We tried to fool it. <span className="whitespace-nowrap">{confirmed} of {total}</span> came out Confirmed.
        </h2>
        <p className="col-span-12 mt-5 max-w-[64ch] text-base leading-relaxed text-body">
          We hid {total} things a client had refused, not decided or only mentioned in {messages} new messages, and sent each message once through the real AI models on 31 December 2026. An AI wrote the messages.
        </p>
        <dl data-tries className="col-span-12 mt-12 flex gap-3 max-md:flex-col max-md:gap-8 lg:mt-16 lg:gap-4">
          {OUTCOMES.map(({ count, name, detail, bar, text }) => (
            <div key={name} style={{ flexGrow: count }} className="flex basis-0 flex-col-reverse justify-end max-md:basis-auto">
              <dd className="mt-1 max-w-[30ch] pr-4 leading-relaxed text-body">{detail}</dd>
              <dt className={cn("mt-12 pr-4 text-lg max-md:mt-8 leading-snug font-semibold text-balance", text)}><span className="tabular-nums">{count}</span> {name}</dt>
              <span aria-hidden className="flex gap-[3px] perspective-[1100px] max-md:flex-wrap max-md:gap-1 lg:gap-1">
                {Array.from({ length: count }, (_, i) => <span key={i} data-try className={cn("try-pane h-24 flex-1 [--cut:7px] max-md:h-12 max-md:w-3 max-md:flex-none lg:h-40", bar)} />)}
              </span>
            </div>
          ))}
        </dl>

        <div className="col-span-12 mt-20 lg:col-span-7 lg:mt-28">
          <h3 className="text-[1.375rem] leading-snug font-semibold tracking-tight">What it still gets wrong</h3>
          <ul className="mt-5 max-w-[62ch]">
            {LIMITS.map((limit) => <li key={limit} className="border-t py-4 text-lg leading-snug text-foreground">{limit}</li>)}
          </ul>
          <a href={LINKS.limits} className="mt-2 inline-block rounded-sm py-2 text-base font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">All the known limits, with how they were measured</a>
        </div>
        <div className="col-span-12 mt-16 lg:col-span-4 lg:col-start-9 lg:mt-28">
          <h3 className="text-[1.375rem] leading-snug font-semibold tracking-tight">What stands behind it</h3>
          <dl className="mt-5 space-y-5">
            {FACTS.map(([name, detail]) => (
              <div key={name}>
                <dt className="text-base font-semibold text-foreground">{name}</dt>
                <dd className="mt-1 text-base leading-relaxed text-body">{detail}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

const FOOT = "rounded-sm py-1 underline-offset-4 hover:text-foreground hover:underline";

export function Footer() {
  return (
    <footer className="border-t py-10">
      <div className="page-grid gap-y-6 text-body">
        <p className="col-span-12 lg:col-span-6">
          BriefReady, built by Vishwas Cheedalla (Team Vishwas) for CodeOfDuty, with Claude Code.
        </p>
        <nav aria-label="About the project" className="col-span-12 flex flex-wrap gap-x-6 gap-y-1 lg:col-span-6 lg:justify-end">
          <a href={LINKS.code} className={FOOT}>Code</a>
          <a href={LINKS.tests} className={FOOT}>Tests</a>
          <a href={LINKS.limits} className={FOOT}>Known limits</a>
          <a href={LINKS.disclosure} className={FOOT}>How AI was used</a>
        </nav>
      </div>
    </footer>
  );
}
