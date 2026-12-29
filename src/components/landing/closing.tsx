import { FIGURES } from "@/lib/landing/figures";
import { Actions } from "./cta";

const FACTS: Array<[string, string, string]> = [
  [String(FIGURES.tests), "automated tests", "They cover the gate, the masking, the API route, the workspace and this page."],
  [String(FIGURES.adversarialCases), "adversarial cases", "Negation traps, clashing dates and prompt injection, run against bad model output."],
  ["Zero", "login", "Open the workspace and paste. There is no account to make."],
  ["Zero", "database", "Your session is saved in this browser only, and one click clears it."],
  ["Groq", "zero data retention", "Turned on for our account, so Groq does not keep what is sent."],
];

export function Closing() {
  return (
    <>
      <section aria-labelledby="proof-title" className="border-t py-24 lg:py-32">
        <div className="page-grid">
          <h2 data-rise id="proof-title" className="display col-span-12 text-[clamp(2rem,4.4vw,3.75rem)] lg:col-span-4">
            Built to be checked.
          </h2>
          <dl className="col-span-12 mt-10 lg:col-span-8 lg:mt-2 lg:pl-8">
            {FACTS.map(([figure, name, detail]) => (
              <div key={name} className="grid grid-cols-8 items-baseline gap-x-6 gap-y-1 border-b py-4 first:border-t">
                <dt className="col-span-8 text-lg font-semibold text-foreground md:col-span-3">
                  <span className="tabular-nums">{figure}</span> {name}
                </dt>
                <dd className="col-span-8 text-base leading-relaxed text-body md:col-span-5">{detail}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <section aria-labelledby="start-title" className="border-t py-24 lg:py-32">
        <div className="page-grid items-end gap-y-10">
          <h2 data-rise id="start-title" className="display col-span-12 text-[clamp(2.25rem,5.6vw,5rem)] lg:col-span-8">
            Bring the message you’re not sure how to quote.
          </h2>
          <Actions className="col-span-12 lg:col-span-4 lg:flex-col" />
        </div>
      </section>
      <footer className="border-t py-8">
        <div className="page-grid text-body">
          <p className="col-span-12 md:col-span-6">BriefReady by Team Vishwas</p>
          <p className="col-span-12 md:col-span-6 md:text-right">Extract. Verify. Never invent.</p>
        </div>
      </footer>
    </>
  );
}
