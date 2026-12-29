"use client";

import { Ban, ChevronDown, Link2Off, ShieldX, Undo2, Unplug } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { DIMENSIONS } from "@/lib/dimensions";
import { RULES_ONLY_ENGINE } from "@/lib/fallback/rulesOnly";
import type { Replacement } from "@/lib/pii/masker";
import { STATUSES, type Span, type Status, type VagueTerm } from "@/lib/schema";
import { cn } from "@/lib/utils";
import type { ProofState } from "@/lib/workspace/recheck";
import { segmentKind } from "@/lib/workspace/segments";
import type { EffectiveItem } from "@/lib/workspace/state";
import { dispatch } from "@/lib/workspace/store";
import { exclusionTrigger, gateTrace, traceSentence } from "@/lib/workspace/trace";
import { MARK_CLASS } from "./original-pane";
import { AnimatedNumber } from "./animated-number";
import { Pane } from "./pane";
import { PiiText } from "./pii-value";
import { Segmented } from "./segmented";
import { AddedByYou, badgeClass, ExclusionFlag, statusClass, StatusIcon } from "./status-badge";

export type StatusFilter = "all" | Status;

interface Props {
  text: string;
  items: EffectiveItem[];
  vagueTerms: VagueTerm[];
  engine: string;
  details: Replacement[];
  piiOn: boolean;
  /** What the live proof check found, by item, after the message was edited. */
  proof: Record<string, ProofState>;
  filter: StatusFilter;
  fresh: boolean;
  highlighted: string | null;
  onFilter: (filter: StatusFilter) => void;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  /** Asks the AI again after the built-in rules had to answer. */
  onRetry: () => void;
}

export function ReviewPane({
  text, items, vagueTerms, engine, details, piiOn, proof, filter, fresh, highlighted, onFilter, onHover, onSelect, onRetry,
}: Props) {
  const shown = filter === "all" ? items : items.filter((i) => i.status === filter);
  const filters = [
    { id: "all" as const, content: <span>All <AnimatedNumber value={items.length} /></span> },
    ...STATUSES.map((status) => ({
      id: status,
      content: (
        <>
          <StatusIcon status={status} className="max-sm:hidden lg:max-xl:hidden" />
          <span>{status} <AnimatedNumber value={items.filter((i) => i.status === status).length} /></span>
        </>
      ),
    })),
  ];

  return (
    <Pane
      title="Verified 7-dimension review"
      bodyClassName="py-1"
      toolbar={<Segmented name="status-filter" label="Show items by status" options={filters} value={filter} onChange={onFilter} className="w-full lg:max-xl:text-[0.8125rem] lg:max-xl:[&_label>span]:px-1" />}
    >
      {engine === RULES_ONLY_ENGINE && (
        <p role="status" className="my-3 flex gap-2 rounded-lg border border-unclear-border bg-unclear-surface p-3 leading-relaxed text-unclear">
          <Unplug aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            No AI model could be reached, so built-in rules made this review. Every quote is still checked, but a detail
            may be missed or filed under the wrong part.{" "}
            <button type="button" onClick={onRetry} className="font-medium text-foreground underline underline-offset-4 max-lg:py-2">
              Try the AI Again
            </button>
          </span>
        </p>
      )}
      <div onKeyDown={walkQuotes}>
        {shown.length === 0 && <p className="py-4 text-body">No items are marked {filter}.</p>}
        {DIMENSIONS.map((d) => {
          const own = shown.filter((i) => i.dimension === d.id);
          if (own.length === 0) return null;
          return (
            <section key={d.id} data-dimension={d.id} aria-labelledby={`dim-${d.id}`} className="border-b py-3 last:border-b-0 max-lg:scroll-mt-16">
              <h3 id={`dim-${d.id}`} className="mb-1 font-semibold">{d.label}</h3>
              <ul>
                {own.map((item) => (
                  <ReviewRow
                    key={item.id}
                    item={item}
                    dimension={d.label}
                    text={text}
                    vagueTerms={vagueTerms}
                    details={details}
                    piiOn={piiOn}
                    proof={proof[item.id] ?? "holds"}
                    order={fresh ? items.indexOf(item) : null}
                    active={highlighted === item.id}
                    onHover={onHover}
                    onSelect={onSelect}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Pane>
  );
}

/** The up and down arrows go from quote to quote, so each one can be traced without passing every status menu. */
function walkQuotes(event: KeyboardEvent<HTMLElement>) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  const from = event.target as HTMLElement;
  if (!step || !from.matches("[data-quote]")) return;
  const quotes = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-quote]"));
  const next = quotes[quotes.indexOf(from) + step];
  if (!next) return;
  event.preventDefault();
  next.focus();
}

/** The same underline as in the message, without the colour behind it until it is pointed at. */
const UNLIT = { "--mark-bg": "transparent" } as CSSProperties;

const ACTIVE_RING: Record<Status, string> = {
  Confirmed: "ring-confirmed",
  Unclear: "ring-unclear",
  Missing: "ring-input",
};

function ReviewRow({ item, dimension, text, vagueTerms, details, piiOn, proof, order, active, onHover, onSelect }: {
  item: EffectiveItem;
  dimension: string;
  text: string;
  vagueTerms: VagueTerm[];
  details: Replacement[];
  piiOn: boolean;
  proof: ProofState;
  /** Position in the entrance sequence, or null to show at once. */
  order: number | null;
  active: boolean;
  onHover: Props["onHover"];
  onSelect: Props["onSelect"];
}) {
  /** Set while the user types what the client confirmed, for items the message never mentioned. */
  const [writing, setWriting] = useState<Status | null>(null);
  const detailInput = useRef<HTMLInputElement>(null);
  // A quote shows its checks beside the message. A blocked claim has no place there, so its checks stay here.
  const trace = useMemo(() => (item.span ? null : gateTrace(text, item, vagueTerms)), [text, item, vagueTerms]);
  const { span } = item;
  const vague = (span && vagueTerms.find((t) => t.start < span[1] && t.end > span[0])) ?? null;
  const kind = segmentKind({ items: [item], vague });

  const choose = (status: Status, excluded?: boolean) => {
    if (status !== "Missing" && !item.label && !item.sourceQuote) setWriting(status);
    else dispatch({ type: "override", id: item.id, status, excluded });
  };

  return (
    <motion.li
      data-review-item={item.id}
      initial={order === null ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1], delay: Math.min((order ?? 0) * 0.035, 0.42) }}
      onMouseEnter={() => item.span && onHover(item.id)}
      onMouseLeave={() => onHover(null)}
      className={cn("-mx-2 rounded-lg px-2 py-1.5 transition-colors", active && ["bg-recessed ring-1", item.exclusionFlag ? "ring-missing" : ACTIVE_RING[item.status]])}
    >
      <div className="flex items-start justify-between gap-3">
        {item.sourceQuote ? (
          <button
            type="button"
            data-quote
            onClick={() => onSelect(item.id)}
            onFocus={() => onHover(item.id)}
            onBlur={() => onHover(null)}
            aria-label={`${item.sourceQuote}. Show in the original message`}
            className="min-w-0 py-0.5 text-left font-client text-[1.0625rem] leading-relaxed break-words text-foreground"
          >
            <span className={cn("evidence", kind && MARK_CLASS[kind], proof !== "holds" && "opacity-60 [transition-property:opacity,background-color]")} style={active ? undefined : UNLIT}>
              {item.span ? <PiiText text={text} span={item.span} details={details} hidden={piiOn} /> : item.sourceQuote}
            </span>
          </button>
        ) : (
          <p className={cn("min-w-0 py-1 break-words", item.label ? "text-foreground" : "text-muted-foreground")}>
            {item.label ?? (item.blockedClaim ? "No proof in the message" : "Not in the message")}
          </p>
        )}
        <StatusMenu item={item} dimension={dimension} onChoose={choose} focusOnClose={detailInput} />
      </div>

      {(proof !== "holds" || item.byUser || item.exclusionFlag || trace) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-muted-foreground">
          {proof !== "holds" && (
            <motion.span
              key={proof}
              data-proof={proof}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
              className={cn(badgeClass, statusClass("Missing"), "whitespace-normal")}
            >
              {proof === "lost" ? <Link2Off aria-hidden className="size-3.5 shrink-0" /> : <Ban aria-hidden className="size-3.5 shrink-0" />}
              {proof === "lost" ? "Proof gone: your edit removed these words" : "Your edit now reads as leaving this out"}
            </motion.span>
          )}
          {item.byUser && <AddedByYou />}
          {item.exclusionFlag && <ExclusionFlag />}
          {item.blockedClaim && (
            <span className={cn(badgeClass, statusClass("Missing"), "max-w-full whitespace-normal")}>
              <ShieldX aria-hidden className="size-3.5 shrink-0" />
              <span className="min-w-0 break-words">AI claim blocked: {item.blockedClaim}</span>
            </span>
          )}
          {item.exclusionFlag && item.span ? (
            <ExclusionReason text={text} span={item.span} details={details} hidden={piiOn} decided={item.byUser} />
          ) : (
            item.reason && !item.blockedClaim && item.span && <span className="basis-full leading-snug">{item.reason}</span>
          )}
          {trace && <span data-trace className="basis-full leading-snug break-words">{traceSentence(trace)}</span>}
        </div>
      )}

      {writing && (
        <WriteDetail
          inputRef={detailInput}
          dimension={dimension}
          onCancel={() => setWriting(null)}
          onSave={(label) => {
            dispatch({ type: "override", id: item.id, status: writing, label });
            setWriting(null);
          }}
        />
      )}
    </motion.li>
  );
}

/** Names the exact wording that raised the flag, so the user can judge it without hunting for it. */
function ExclusionReason({ text, span, details, hidden, decided }: {
  text: string;
  span: Span;
  details: Replacement[];
  hidden: boolean;
  /** The user has already said whether it is in or out, so there is nothing left to check. */
  decided: boolean;
}) {
  const found = exclusionTrigger(text, span);
  const quote = <>“<PiiText text={text} span={span} details={details} hidden={hidden} />”</>;
  return (
    <span data-trigger className="basis-full leading-snug text-body">
      {!found ? (
        "Sits near wording that leaves something out."
      ) : (
        <>
          Triggered by <strong className="font-semibold text-foreground">“{found.cue}”</strong>
          {found.where === "inside" ? " inside the quote" : <>, {found.distance} {found.distance === 1 ? "character" : "characters"} {found.where} {quote}</>}.
        </>
      )}
      {!decided && " Check whether it is in or out."}
    </span>
  );
}

function StatusMenu({ item, dimension, onChoose, focusOnClose }: {
  item: EffectiveItem;
  dimension: string;
  onChoose: (status: Status, excluded?: boolean) => void;
  /** Receives focus when the menu closes, if it is on screen. Otherwise the badge does. */
  focusOnClose: RefObject<HTMLInputElement | null>;
}) {
  const flagged = item.exclusionFlag;
  const options: Array<{ status: Status; text: string; means: string; excluded?: boolean }> = [
    ...(flagged
      ? ([
          { status: "Confirmed", text: "Confirmed: leave it out", means: "The client does not want it", excluded: true },
          { status: "Confirmed", text: "Confirmed: include it", means: "The client does want it", excluded: false },
        ] as const)
      : ([{ status: "Confirmed", text: "Confirmed", means: "Certain, so it goes in the brief" }] as const)),
    { status: "Unclear", text: "Unclear", means: "Mentioned, but too vague to promise" },
    { status: "Missing", text: "Missing", means: "Nothing in the message proves it" },
  ];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Status of ${item.label ?? dimension}: ${item.status}. Change status`}
        className={cn(badgeClass, statusClass(item.status), "min-h-7 overflow-hidden transition-colors duration-300 max-lg:min-h-9 max-lg:px-2")}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={item.status}
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -12, opacity: 0 }}
            transition={{ type: "spring", stiffness: 520, damping: 36 }}
            className="inline-flex items-center gap-1"
          >
            <StatusIcon status={item.status} />
            {item.status}
          </motion.span>
        </AnimatePresence>
        <ChevronDown aria-hidden className="size-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-auto min-w-44"
        onCloseAutoFocus={(e) => {
          if (!focusOnClose.current) return;
          e.preventDefault();
          focusOnClose.current.focus();
        }}
      >
        {options.map((o) => (
          <DropdownMenuItem key={o.text} onSelect={() => onChoose(o.status, o.excluded)} className="min-h-8 items-start px-2 py-1.5">
            <StatusIcon status={o.status} className="mt-0.5" />
            <span>
              <span className="block text-foreground">{o.text}</span>
              <span className="block text-[0.8125rem] text-body">{o.means}</span>
            </span>
          </DropdownMenuItem>
        ))}
        {item.byUser && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => dispatch({ type: "undoOverride", id: item.id })} className="min-h-8 px-2">
              <Undo2 aria-hidden />
              Undo your change
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function WriteDetail({ inputRef, dimension, onSave, onCancel }: {
  inputRef: RefObject<HTMLInputElement | null>;
  dimension: string;
  onSave: (label: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim()) onSave(text);
  };
  return (
    <form
      onSubmit={submit}
      onKeyDown={(e) => e.key === "Escape" && onCancel()}
      className="mt-2 flex flex-wrap gap-2"
    >
      <Input
        ref={inputRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={`What did the client say about ${dimension}?`}
        placeholder="What did the client say?"
        className="h-9 min-w-40 flex-1"
      />
      <Button type="submit" className="h-9 px-3" disabled={!text.trim()}>Save</Button>
      <Button type="button" variant="ghost" className="h-9 px-3" onClick={onCancel}>Cancel</Button>
    </form>
  );
}
