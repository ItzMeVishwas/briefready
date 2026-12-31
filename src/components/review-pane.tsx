"use client";

import { ArrowRight, Ban, ChevronDown, ListChecks, Link2Off, RotateCw, ShieldX, Trash2, Undo2, Unplug } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { saysNo } from "@/lib/composer/questions";
import { DIMENSIONS, type DimensionId } from "@/lib/dimensions";
import { RULES_ONLY_ENGINE } from "@/lib/fallback/rulesOnly";
import type { Replacement } from "@/lib/pii/masker";
import { impactOf } from "@/lib/scanner/ambiguity";
import { LEFT_ALONE, LEFT_OUT, MOVED_FROM } from "@/lib/gate/verifier";
import { STATUSES, type Span, type Status, type Telemetry, type VagueTerm } from "@/lib/schema";
import { cn } from "@/lib/utils";
import type { ProofState } from "@/lib/workspace/recheck";
import { segmentKind } from "@/lib/workspace/segments";
import { unusedParts } from "@/lib/workspace/pick";
import { foundNothing, nothingFound } from "@/lib/workspace/readiness";
import { fromUser, isAdded, type EffectiveItem } from "@/lib/workspace/state";
import { dispatch } from "@/lib/workspace/store";
import { exclusionTrigger, gateTrace, traceSentence } from "@/lib/workspace/trace";
import { AddTo } from "./add-words";
import { MARK_CLASS } from "./original-pane";
import { AnimatedNumber } from "./animated-number";
import { GatePill } from "./gate-pill";
import { Pane } from "./pane";
import { PiiText } from "./pii-value";
import { Segmented } from "./segmented";
import { AddedByYou, badgeClass, ClientsAnswer, ExclusionFlag, LeftOffByYou, SettledByYou, statusClass, StatusIcon, statusTone } from "./status-badge";

export type StatusFilter = "all" | Status;

export const REVIEW_TITLE = "Seven-part review";

interface Props {
  text: string;
  items: EffectiveItem[];
  vagueTerms: VagueTerm[];
  telemetry: Telemetry;
  /** Attacks the user launched and the gate stopped. Never mixed into the review's own counts. */
  attacksStopped: number;
  /** Where the answer came from, or how the proof stands after the message was edited. */
  note: ReactNode;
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
  onNext: () => void;
  /** Points nobody has decided yet. */
  open: number;
  onWalk: () => void;
  /** Back to the box, when the message holds no request. */
  onChangeMessage: () => void;
  /** The open points one at a time. Takes the place of the list while it runs. */
  walkthrough: ReactNode;
  onAdd: (dimension: DimensionId, span: Span) => void;
  /** Places in the message that an answer has taken over. */
  replaced: Span[];
  /** What the reply asks about each open item, by item. */
  asks: Record<string, string>;
}

export function ReviewPane({
  text, items, replaced, asks, vagueTerms, telemetry, attacksStopped, note, details, piiOn, proof, filter, fresh, highlighted, onFilter, onHover, onSelect, onRetry, onNext, open, onWalk, onChangeMessage, walkthrough, onAdd,
}: Props) {
  const shown = filter === "all" ? items : items.filter((i) => i.status === filter);
  const filters = [
    { id: "all" as const, content: <span>All <AnimatedNumber value={items.length} /></span> },
    ...STATUSES.map((status) => ({
      id: status,
      content: (
        <>
          <StatusIcon status={status} className={cn("max-sm:hidden", statusTone(status))} />
          <span>{status} <AnimatedNumber value={items.filter((i) => i.status === status).length} /></span>
        </>
      ),
    })),
  ];

  return (
    <Pane
      work
      fresh={fresh}
      title={REVIEW_TITLE}
      bodyClassName="@container py-1"
      toolbar={
        <>
          {walkthrough ? <p className="mr-auto font-medium text-foreground">Open points</p> : (
            <Segmented quiet name="status-filter" label="Show items by status" options={filters} value={filter} onChange={onFilter} className="-mx-2 mr-auto" />
          )}
          <GatePill telemetry={telemetry} attacksStopped={attacksStopped} />
        </>
      }
      footer={
        <div className={cn("flex min-h-9 flex-wrap items-center gap-x-1 gap-y-1 text-body", walkthrough && "max-lg:hidden")}>
          <div className="min-w-0 max-sm:mr-auto">{note}</div>
          <Button variant="ghost" onClick={onRetry} title="Ask the AI again, without any saved answer" className="h-9 px-2 text-primary max-lg:h-11 max-sm:-mr-2">
            <RotateCw aria-hidden />
            Re-run Live
          </Button>
          <div className="ml-auto flex items-center gap-1 max-sm:w-full">
            {open > 0 && !walkthrough && (
              <Button data-walk onClick={onWalk} className="h-9 px-3 max-lg:h-11 max-sm:flex-1">
                <ListChecks aria-hidden />
                Decide {open} Open {open === 1 ? "Point" : "Points"}
              </Button>
            )}
            <Button variant={open > 0 || walkthrough ? "ghost" : "default"} onClick={onNext} aria-label="Open the Brief" className={cn("h-9 px-3 max-lg:h-11", (open > 0 || walkthrough) && "text-primary")}>
              Brief
              <ArrowRight aria-hidden />
            </Button>
          </div>
        </div>
      }
    >
      {telemetry.engine === RULES_ONLY_ENGINE && (
        <p role="status" className="mt-3 mb-1 flex gap-2 rounded-md bg-unclear-surface px-3 py-2.5 leading-snug text-unclear">
          <Unplug aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            No AI model could be reached, so built-in rules made this review. They may miss a detail.{" "}
            <button type="button" onClick={onRetry} className="font-medium text-foreground underline underline-offset-4 max-lg:py-2">
              Try the AI Again
            </button>
          </span>
        </p>
      )}
      {!walkthrough && foundNothing(items) && (
        <div role="status" data-nothing className="mt-3 mb-2 rounded-lg bg-recessed/60 px-3.5 py-3">
          <p className="font-medium text-foreground">{nothingFound(telemetry.engine).title}</p>
          <p className="mt-0.5 leading-snug text-body">{nothingFound(telemetry.engine).body}</p>
          <Button variant="outline" onClick={onChangeMessage} className="mt-2.5 h-9 px-3 max-lg:h-11">Change the Message</Button>
        </div>
      )}
      {walkthrough || <div onKeyDown={walkQuotes}>
        {shown.length === 0 && <p className="py-4 text-body">No items are marked {filter}.</p>}
        {DIMENSIONS.map((d) => {
          const own = shown.filter((i) => i.dimension === d.id);
          if (own.length === 0) return null;
          return (
            <section key={d.id} data-dimension={d.id} aria-labelledby={`dim-${d.id}`} className="relative border-b py-1 last:border-b-0 max-lg:scroll-mt-16 @max-lg:pt-2">
              <h3 id={`dim-${d.id}`} className="pointer-events-none z-1 flex items-center font-normal text-muted-foreground @lg:absolute @lg:top-1 @lg:left-0 @lg:h-9 max-lg:@lg:h-11">{d.label}</h3>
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
                    ask={asks[item.id] ?? null}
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
        {filter === "all" && <Unused text={text} items={items} replaced={replaced} details={details} hidden={piiOn} onAdd={onAdd} />}
      </div>}
    </Pane>
  );
}

/** What the client wrote that no item quotes, so nothing is dropped without the user knowing. */
function Unused({ text, items, replaced, details, hidden, onAdd }: { text: string; items: EffectiveItem[]; replaced: Span[]; details: Replacement[]; hidden: boolean; onAdd: Props["onAdd"] }) {
  const unused = useMemo(() => unusedParts(text, [...items, ...replaced.map((span) => ({ span }))], details), [text, items, replaced, details]);
  if (unused.length === 0) return null;
  return (
    <section data-unused aria-labelledby="unused" className="mt-6 mb-3 rounded-lg bg-recessed/60 px-3.5 py-3">
      <h3 id="unused" className="font-medium text-foreground">Not used in the review</h3>
      <p className="mt-0.5 text-sm text-body">The client wrote this, and no item quotes it. Add it if it matters.</p>
      <ul className="mt-2 space-y-1.5">
        {unused.map((span) => (
          <li key={span[0]} className="flex items-center justify-between gap-3">
            <p className="min-w-0 font-client text-base leading-snug break-words text-foreground"><PiiText text={text} span={span} details={details} hidden={hidden} /></p>
            <AddTo onChoose={(dimension) => onAdd(dimension, span)} className="shrink-0">Add<span className="sr-only"> to the review</span></AddTo>
          </li>
        ))}
      </ul>
    </section>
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

function ReviewRow({ item, dimension, text, vagueTerms, details, piiOn, proof, ask, order, active, onHover, onSelect }: {
  item: EffectiveItem;
  dimension: string;
  text: string;
  vagueTerms: VagueTerm[];
  details: Replacement[];
  piiOn: boolean;
  proof: ProofState;
  /** The question the reply has for this item. */
  ask: string | null;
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
    // "No blog" cannot be included as it stands, so the user says what to do instead.
    if ((status !== "Missing" && !item.label && !item.sourceQuote) || (excluded === false && saysNo(item.sourceQuote ?? ""))) setWriting(status);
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
      className={cn("-mx-2 rounded-lg px-2 py-1 transition-colors @lg:pl-[10.5rem]", active && ["bg-recessed ring-1", item.exclusionFlag ? "ring-missing" : ACTIVE_RING[item.status]])}
    >
      <div className="flex min-h-7 items-start justify-between gap-3">
        {item.sourceQuote ? (
          <button
            type="button"
            data-quote
            onClick={() => onSelect(item.id)}
            onFocus={() => onHover(item.id)}
            onBlur={() => onHover(null)}
            aria-label={`${item.sourceQuote}. Show in the original message`}
            className="min-w-0 py-0.5 text-left font-client text-[1.0625rem] leading-normal break-words text-foreground"
          >
            <span className={cn("evidence", kind && MARK_CLASS[kind], proof !== "holds" && "opacity-60 [transition-property:opacity,background-color]")} style={active ? undefined : UNLIT}>
              {item.span ? <PiiText text={text} span={item.span} details={details} hidden={piiOn} /> : item.sourceQuote}
            </span>
          </button>
        ) : (
          <p className={cn("min-w-0 py-1 break-words", item.label ? "text-foreground" : "text-muted-foreground")}>
            {item.label ?? (item.blockedClaim ? "No proof in the message" : !item.leftOff && <span className="sr-only">Not in the message</span>)}
            {ask && !item.label && !item.blockedClaim && <Ask>{ask}</Ask>}
          </p>
        )}
        {vague && item.status === "Unclear" && (
          <span data-impact className="ml-auto hidden shrink-0 py-1.5 text-sm leading-none text-body @xl:block">{impactOf(vague, vagueTerms)}</span>
        )}
        <StatusMenu item={item} dimension={dimension} onChoose={choose} focusOnClose={detailInput} />
      </div>

      {ask && (item.sourceQuote || item.label || item.blockedClaim) && <p className="mt-0.5 max-w-[64ch]"><Ask>{ask}</Ask></p>}

      {(proof !== "holds" || fromUser(item) || item.exclusionFlag || item.answer || trace) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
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
          {item.answer && <ClientsAnswer />}
          {item.leftOff ? <LeftOffByYou /> : fromUser(item) && (isAdded(item) ? <AddedByYou /> : <SettledByYou />)}
          {item.exclusionFlag && <ExclusionFlag />}
          {item.blockedClaim && (
            <span className={cn(badgeClass, statusClass("Missing"), "max-w-full whitespace-normal")}>
              <ShieldX aria-hidden className="size-3.5 shrink-0" />
              <span className="min-w-0 break-words">AI claim blocked: {item.blockedClaim}</span>
            </span>
          )}
          {item.answer && (
            <span data-asked className="basis-full leading-snug break-words">
              Asked: {item.answer.question}
              {item.span && <span className="block text-body">Answered: {`\u201c${item.answer.text}\u201d`}</span>}
              {!item.span && item.reason && <span className="block text-body">{item.reason}</span>}
            </span>
          )}
          {item.answer?.choice && !item.byUser ? item.reason && <span className="basis-full leading-snug text-body">{item.reason}</span> : item.exclusionFlag && item.span ? (
            <ExclusionReason text={text} span={item.span} details={details} hidden={piiOn} decided={item.byUser} listed={item.reason && [LEFT_OUT, LEFT_ALONE, MOVED_FROM].includes(item.reason) ? item.reason : null} />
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

/** The question that would settle an open item, already in the reply. */
const Ask = ({ children }: { children: string }) => (
  <span data-ask className="leading-snug text-muted-foreground max-lg:text-sm short:text-sm"><span className="sr-only">. The reply asks: </span>{children}</span>
);

/** Names the exact wording that raised the flag, so the user can judge it without hunting for it. */
function ExclusionReason({ text, span, details, hidden, decided, listed }: {
  text: string;
  span: Span;
  details: Replacement[];
  hidden: boolean;
  /** The user has already said whether it is in or out, so there is nothing left to check. */
  decided: boolean;
  /** The words stand on the client's own list of things to leave out. */
  listed: string | null;
}) {
  const found = exclusionTrigger(text, span);
  const quote = <>“<PiiText text={text} span={span} details={details} hidden={hidden} />”</>;
  if (listed && !decided) return <span data-trigger className="basis-full leading-snug text-body">{listed}</span>;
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
    ...(item.stays
      ? ([
          { status: "Confirmed", text: "Confirmed: keep it as it is", means: "The client wants nobody to change it", excluded: true },
          { status: "Confirmed", text: "Confirmed: work on it", means: "The client does want it changed", excluded: false },
        ] as const)
      : flagged
      ? ([
          { status: "Confirmed", text: "Confirmed: leave it out", means: "The client does not want it", excluded: true },
          { status: "Confirmed", text: "Confirmed: include it", means: "The client does want it", excluded: false },
        ] as const)
      : ([{ status: "Confirmed", text: "Confirmed", means: "The client wrote this. Check that they want it" }] as const)),
    { status: "Unclear", text: "Unclear", means: "Mentioned, but too vague to promise" },
    { status: "Missing", text: "Missing", means: "Nothing in the message proves it" },
  ];
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`Status of ${item.label ?? dimension}: ${item.status}. Change status`}
        className={cn(badgeClass, statusTone(item.status), "-mr-1.5 min-h-7 overflow-hidden border-transparent text-sm transition-colors duration-200 hover:bg-recessed aria-expanded:bg-recessed max-lg:min-h-9 max-lg:px-2")}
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
        <ChevronDown aria-hidden className="size-3 text-muted-foreground" />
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
              <span className="block text-sm text-body">{o.means}</span>
            </span>
          </DropdownMenuItem>
        ))}
        {item.picked && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => dispatch({ type: "uncite", id: item.id })} className="min-h-8 px-2">
              <Trash2 aria-hidden />
              Remove from the review
            </DropdownMenuItem>
          </>
        )}
        {item.answer && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => dispatch({ type: "removeAnswer", id: item.answer!.id })} className="min-h-8 px-2">
              <Trash2 aria-hidden />
              Remove the client’s answer
            </DropdownMenuItem>
          </>
        )}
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
