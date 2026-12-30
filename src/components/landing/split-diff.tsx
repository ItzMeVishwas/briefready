import { SearchX } from "lucide-react";
import { StatusBadge, ToBeConfirmedBadge } from "@/components/status-badge";
import { cn } from "@/lib/utils";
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
        <h2 data-rise id="diff-title" className="display col-span-12 text-[clamp(2rem,4.4vw,3.75rem)] lg:col-span-9">
          What a general AI would add to one salon request.
        </h2>
        <p className="col-span-12 mt-5 max-w-[60ch] text-base leading-relaxed text-body">
          The guesses are examples we wrote, not output from another product. The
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
          <div className="relative">
            {/* One sheet behind the right-hand column. On a phone each answer gets its own. */}
            <span aria-hidden className="paper sheet absolute inset-y-0 right-0 left-1/2 rounded-[3px] max-md:hidden" />
            <div aria-hidden className="relative grid grid-cols-2 pt-5 pb-3 text-base font-semibold text-foreground max-md:hidden">
              <span>What a general AI would assume</span>
              <span className="paper pl-7 text-foreground!">What BriefReady writes</span>
            </div>
            <dl className="relative">
              {rows.map((row, i) => <DiffRow key={row.id} row={row} extra={i > 3} />)}
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Where the quote sits in the message. The brackets close on it as it locks in. */
function Offsets({ from, to }: { from: number; to: number }) {
  return (
    <span className="measure inline-flex text-muted-foreground">
      <span className="sr-only">characters </span>
      <span aria-hidden data-tick="open" className="text-primary">[</span>
      {from}–{to}
      <span aria-hidden data-tick="close" className="text-primary">]</span>
    </span>
  );
}

/** `extra` rows make the same point again, so a phone leaves them out. */
function DiffRow({ row, extra }: { row: StoryRow; extra: boolean }) {
  return (
    <div data-diff-row={row.id} className={cn("grid md:grid-cols-2 max-md:border-t max-md:py-6", extra && "max-md:hidden")}>
      <dt className="sr-only">{row.label}</dt>
      <dd className="py-5 pr-7 max-md:pt-0 max-md:pr-0 md:border-t">
        <span aria-hidden className="mb-1.5 block text-muted-foreground">{row.label}</span>
        <span className="mb-1 block font-medium text-foreground md:sr-only">A general AI would assume</span>
        {/* The block moves and the text inside it is struck, line by line. */}
        <span data-guess className="block origin-left"><s data-strike className="strike text-base leading-relaxed text-missing">{row.invented}</s></span>
        <span className="mt-1 flex items-center gap-1.5 text-body">
          <SearchX aria-hidden className="size-3.5 shrink-0" />
          Not in the message
        </span>
      </dd>
      <dd className="paper space-y-2 border-border px-7 py-5 max-md:rounded-[3px] max-md:sheet max-md:px-5 md:border-t">
        <span aria-hidden className="mb-1.5 block text-muted-foreground max-md:hidden">{row.label}</span>
        <span className="mb-1 block font-medium text-foreground md:sr-only">BriefReady writes</span>
        {row.confirmed.map((q) => (
          <p key={q.from} data-lock className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-client text-lg leading-snug text-foreground">“{q.text}”</span>
            <StatusBadge status="Confirmed" />
            <Offsets {...q} />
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
  );
}
