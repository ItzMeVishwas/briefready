"use client";

import { SearchX } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { RefObject } from "react";
import { StatusBadge, ToBeConfirmedBadge } from "@/components/status-badge";
import { cn } from "@/lib/utils";
import type { StoryRow } from "@/lib/landing/story";
import { QuotedMessage } from "./quoted-message";
import { Ruler } from "./ruler";

const TITLE = "What a general AI would add to one salon request.";
const HONEST = "The guesses are examples we wrote, not output from another product. The quotes and their positions come from BriefReady’s own rules.";

/** Which guess the reader has scrolled to, and whether the glass has refused it yet. */
export interface Tried {
  index: number;
  refused: boolean;
}

/**
 * What a general AI would assume, against what the message says. Where the opening's glass runs, every guess flies at
 * its bar and breaks as the page scrolls, and this is the text beside it. Everywhere else it is a table.
 */
export function SplitDiff({ track, text, rows, tried, film }: {
  track: RefObject<HTMLElement | null>;
  text: string;
  rows: StoryRow[];
  tried: Tried;
  /** The glass runs here, or will as soon as it is ready. */
  film: boolean;
}) {
  return (
    <section ref={track} aria-label={TITLE} data-diff-film={film || undefined} className={cn("relative", film && "pinned:pointer-events-none pinned:h-[290svh]")}>
      {film && <Beside rows={rows} {...tried} />}
      <Table text={text} rows={rows} className={film ? "pinned:hidden" : undefined} />
    </section>
  );
}

/** One guess at a time, beside the glass it breaks on. */
function Beside({ rows, index, refused }: { rows: StoryRow[] } & Tried) {
  const row = rows[index];
  return (
    <div className="sticky top-0 hidden h-svh items-center pt-15 pinned:flex">
      <div className="page-grid">
        <div data-aside className="col-span-4 max-xl:col-span-5 pinned:pointer-events-auto">
          <h2 className="display text-[clamp(2rem,4.4vw,3.75rem)] short:text-[2.5rem]">{TITLE}</h2>
          <div className="mt-[clamp(1.25rem,5svh,3rem)] min-h-[15rem] max-w-[26rem]">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={row.id}
                initial={{ opacity: 0, y: 26 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18, transition: { duration: 0.14 } }}
                transition={{ type: "spring", stiffness: 260, damping: 30 }}
              >
                <h3 className="text-lg font-semibold tracking-tight">{row.label}</h3>
                <p className="mt-2 text-lg leading-snug">
                  <span className={cn("strike transition-[background-size,color] duration-300 ease-settle", refused ? "text-missing" : "text-foreground")} style={{ backgroundSize: refused ? "100% 1px" : "0% 1px" }}>
                    {row.invented}
                  </span>
                </p>
                <div className={cn("transition-opacity duration-300", !refused && "opacity-0")}>
                  <p className="mt-2 flex items-center gap-1.5 text-body"><SearchX aria-hidden className="size-4 shrink-0" />Not in the message</p>
                  <div className="mt-5 space-y-2 border-t pt-4">
                    <p className="text-body">BriefReady writes</p>
                    <Written row={row} />
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
          <p className="mt-6 max-w-[46ch] text-sm leading-relaxed text-muted-foreground short:mt-3">{HONEST}</p>
        </div>
      </div>
      <dl className="sr-only">
        {rows.map((r) => <div key={r.id}><dt>{r.label}</dt><dd>A general AI would assume: {r.invented}. Not in the message.</dd></div>)}
      </dl>
    </div>
  );
}

function Table({ text, rows, className }: { text: string; rows: StoryRow[]; className?: string }) {
  const quotes = rows.flatMap((r) => [
    ...r.confirmed.map((q) => ({ ...q, tone: "confirmed" as const })),
    ...r.unclear.map((q) => ({ ...q, tone: "unclear" as const })),
  ]);
  return (
    <div className={cn("page-grid border-t py-24 lg:py-32", className)}>
      <h2 data-rise className="display col-span-12 text-[clamp(2rem,4.4vw,3.75rem)] lg:col-span-9">{TITLE}</h2>
        <p className="col-span-12 mt-5 max-w-[60ch] text-base leading-relaxed text-body">{HONEST}</p>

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
            <span aria-hidden className="sheet absolute inset-y-0 right-0 left-1/2 rounded-xl max-md:hidden" />
            <div aria-hidden className="relative grid grid-cols-2 pt-5 pb-3 text-base font-semibold text-foreground max-md:hidden">
              <span>What a general AI would assume</span>
              <span className="pl-7">What BriefReady writes</span>
            </div>
            <dl className="relative">
              {rows.map((row, i) => <DiffRow key={row.id} row={row} extra={i > 3} />)}
            </dl>
          </div>
        </div>
    </div>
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
      <dd className="space-y-2 px-7 py-5 max-md:rounded-xl max-md:sheet max-md:px-5 md:border-t">
        <span aria-hidden className="mb-1.5 block text-muted-foreground max-md:hidden">{row.label}</span>
        <span className="mb-1 block font-medium text-foreground md:sr-only">BriefReady writes</span>
        <Written row={row} />
      </dd>
    </div>
  );
}

/** What the message really says about one part, or that it says nothing. */
function Written({ row }: { row: StoryRow }) {
  return (
    <>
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
    </>
  );
}
