import { SearchX } from "lucide-react";
import { StatusBadge, ToBeConfirmedBadge } from "@/components/status-badge";
import { storyRows, STORY_SAMPLE, type StoryRow } from "@/lib/landing/story";
import { QuotedMessage } from "./quoted-message";
import { Ruler } from "./ruler";

export function SplitDiff() {
  const { text } = STORY_SAMPLE;
  const rows = storyRows(text);
  const quotes = rows.flatMap((r) => [
    ...r.confirmed.map((q) => ({ ...q, tone: "confirmed" as const })),
    ...r.unclear.map((q) => ({ ...q, tone: "unclear" as const })),
  ]);
  return (
    <section aria-labelledby="diff-title" className="border-t py-24 lg:py-32">
      <div className="page-grid">
        <h2 id="diff-title" className="display col-span-12 text-[clamp(2rem,4.4vw,3.75rem)] lg:col-span-9">
          Generic AI fills the gaps. BriefReady shows them.
        </h2>
        <p className="col-span-12 mt-5 max-w-[60ch] text-base leading-relaxed text-body">
          One salon request, read two ways. The guesses are examples we wrote, not output from another product. The
          quotes and their positions come from BriefReady’s own rules.
        </p>

        <div className="col-span-12 mt-14 lg:col-span-4 lg:mt-20">
          <div className="lg:sticky lg:top-24">
            <h3 className="mb-4 text-body">The client wrote</h3>
            <QuotedMessage text={text} rows={rows} className="text-[1.75rem] leading-[1.5]" />
            <Ruler text={text} spans={quotes} className="mt-8 h-7" />
            <p className="measure mt-2 text-body">{text.length} characters, {quotes.length} phrases quoted</p>
          </div>
        </div>

        <div data-diff className="col-span-12 mt-14 lg:col-span-8 lg:mt-20 lg:pl-8">
          <div aria-hidden className="grid grid-cols-8 gap-x-6 pb-3 font-semibold text-foreground max-md:hidden">
            <span className="col-span-4">What generic AI would assume</span>
            <span className="col-span-4">What BriefReady writes</span>
          </div>
          <dl>
            {rows.map((row) => <DiffRow key={row.id} row={row} />)}
          </dl>
        </div>
      </div>
    </section>
  );
}

function DiffRow({ row }: { row: StoryRow }) {
  return (
    <div data-diff-row={row.id} className="border-t py-5">
      <dt className="mb-2 text-muted-foreground">{row.label}</dt>
      <div className="grid grid-cols-8 gap-x-6 gap-y-3">
        <dd className="col-span-8 md:col-span-4">
          <span className="mb-1 block font-medium text-foreground md:sr-only">Generic AI would assume</span>
          <s data-strike className="strike text-base leading-relaxed text-missing">{row.invented}</s>
          <span className="mt-1 flex items-center gap-1.5 text-body">
            <SearchX aria-hidden className="size-3.5 shrink-0" />
            Not in the message
          </span>
        </dd>
        <dd className="col-span-8 space-y-2 md:col-span-4">
          <span className="mb-1 block font-medium text-foreground md:sr-only">BriefReady writes</span>
          {row.confirmed.map((q) => (
            <p key={q.from} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-client text-lg leading-snug text-foreground">“{q.text}”</span>
              <StatusBadge status="Confirmed" />
              <span className="measure text-body">{q.from}–{q.to}</span>
            </p>
          ))}
          {row.confirmed.length === 0 && <p><ToBeConfirmedBadge /></p>}
          {row.unclear.length > 0 && (
            <p className="leading-relaxed text-body">
              Too vague to promise:{" "}
              {row.unclear.map((q, i) => (
                <span key={q.from}>
                  {i > 0 && ", "}
                  <span className="font-client text-base text-foreground">“{q.text}”</span>
                </span>
              ))}
            </p>
          )}
        </dd>
      </div>
    </div>
  );
}
