"use client";

import { ArrowLeft, ArrowRight, Check, CircleCheck, CircleDashed, CircleHelp, MessageCircleQuestion, X } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Replacement } from "@/lib/pii/masker";
import { cn } from "@/lib/utils";
import { dispatch } from "@/lib/workspace/store";
import { choicesFor, neither, type Choice, type OpenPoint } from "@/lib/workspace/walkthrough";
import { MARK_CLASS } from "./original-pane";
import { PiiText } from "./pii-value";
import { OnArrival, SwipeCard } from "./swipe-card";

const KIND = {
  unclear: { word: "Unclear", icon: CircleHelp, className: "text-unclear" },
  exclusion: { word: "Exclusion flag", icon: CircleHelp, className: "text-missing" },
  missing: { word: "Missing", icon: CircleDashed, className: "text-missing" },
};
const DECIDED = { open: "still open", asked: "for the client", settled: "settled" };
const waysFor = (point: OpenPoint) => [...choicesFor(point), ...neither(point)];
/** Long enough to see the choice land before the next point takes its place. */
const NEXT_MS = 260;

/**
 * One open point at a time. The client's words are lit on the left, and each choice says what it will do. Nothing
 * here is a dialog: the steps, the message and undo keep working around it.
 */
export function Walkthrough({ points, asks, text, details, piiOn, at, calm, onAt, onClose, onBrief, onReply }: {
  points: OpenPoint[];
  /** How many questions the reply has. One can ask about several points, and one about none. */
  asks: number;
  /** The message, for showing a quote with its personal details as PII Guard has them. */
  text: string;
  details: Replacement[];
  piiOn: boolean;
  /** The point on screen. One past the last means they are done. */
  at: number;
  calm: boolean;
  onAt: (at: number) => void;
  onClose: () => void;
  onBrief: () => void;
  onReply: () => void;
}) {
  const point = points[at];
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [writing, setWriting] = useState(false);
  const [way, setWay] = useState<1 | -1>(1);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const decided = points.filter((p) => p.decision !== "open").length;

  const go = (next: number) => {
    clearTimeout(timer.current);
    setWriting(false);
    setWay(next < at ? -1 : 1);
    onAt(Math.max(0, Math.min(points.length, next)));
  };
  const advance = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => go(at + 1), calm ? 0 : NEXT_MS);
  };
  const choose = (choice: Choice) => {
    if (!choice.action) return setWriting(true);
    setWriting(false);
    dispatch(choice.action);
    advance();
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    if (target.matches("input:not([type=checkbox]):not([type=radio]), textarea, [role=menuitem], [role=separator]")) return;
    // The step tabs move with the arrows too, and a menu or a dialog has keys of its own.
    if (!root.current?.contains(target) && target !== document.body) return;
    if (event.key === "Escape") onClose();
    else if (event.key === "ArrowRight" && point) go(at + 1);
    else if (event.key === "ArrowLeft" && at > 0) go(at - 1);
    else if (point && waysFor(point)[Number(event.key) - 1]) choose(waysFor(point)[Number(event.key) - 1]);
    else return;
    event.preventDefault();
  });
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div ref={root} data-walkthrough className="mx-auto flex max-w-[44rem] flex-col py-2">
      <div className="flex items-center gap-3">
        <ol aria-label="Open points" className="flex flex-1 gap-1">
          {points.map((p, i) => (
            <li key={p.id} className="flex-1">
              <button
                type="button"
                aria-label={`${p.part}, ${DECIDED[p.decision]}`}
                aria-current={i === at ? "step" : undefined}
                onClick={() => go(i)}
                className="group/bar flex h-8 w-full items-center rounded-sm max-lg:h-11"
              >
                <span className={cn("h-1 w-full rounded-full transition-[height,background-color] duration-300 group-hover/bar:h-2", i === at && "h-2", p.decision === "settled" ? "bg-confirmed" : p.decision === "asked" ? "bg-primary" : i === at ? "bg-edge-lit" : "bg-border")} />
              </button>
            </li>
          ))}
        </ol>
        <p className="measure shrink-0 text-body">{decided} of {points.length} decided</p>
        <Button variant="ghost" size="icon" aria-label="Close and show the whole review" title="Show the whole review" onClick={onClose} className="-mr-2 max-lg:size-11">
          <X aria-hidden />
        </Button>
      </div>

      <SwipeCard id={point?.id ?? "done"} way={way} back={at > 0 && !writing} next={!!point && !writing} onSwipe={(to) => go(at + to)}>
        {point ? (
          <PointCard point={point} quote={point.span ? <PiiText text={text} span={point.span} details={details} hidden={piiOn} /> : point.quote} headingRef={heading} writing={writing} onChoose={choose} onWritten={(label) => {
            dispatch({ type: "override", id: point.id, status: "Confirmed", label });
            advance();
          }} onCancel={() => setWriting(false)} />
        ) : (
          <Done points={points} asks={asks} headingRef={heading} onBack={() => go(points.findIndex((p) => p.decision === "open"))} onBrief={onBrief} onReply={onReply} />
        )}
        {/* Each point is announced by its heading, and the number keys work from there at once. */}
        <OnArrival run={() => heading.current?.focus({ preventScroll: true })} />
      </SwipeCard>

      <div className="mt-5 flex items-center justify-between border-t pt-3">
        <Button variant="ghost" disabled={at === 0} onClick={() => go(at - 1)} className="-ml-2 h-9 px-2 text-body max-lg:h-11"><ArrowLeft aria-hidden />Back</Button>
        <p className="text-sm text-muted-foreground max-lg:hidden">Number keys choose, arrow keys move, Ctrl+Z takes a choice back</p>
        <Button variant="ghost" disabled={!point} onClick={() => go(at + 1)} className="-mr-2 h-9 px-2 text-body max-lg:h-11">{point?.decision === "open" ? "Decide Later" : "Next"}<ArrowRight aria-hidden /></Button>
      </div>
    </div>
  );
}

function PointCard({ point, quote, headingRef, writing, onChoose, onWritten, onCancel }: {
  point: OpenPoint;
  quote: ReactNode;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  writing: boolean;
  onChoose: (choice: Choice) => void;
  onWritten: (label: string) => void;
  onCancel: () => void;
}) {
  const { word, icon: Icon, className } = KIND[point.kind];
  const [text, setText] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim()) onWritten(text);
  };
  return (
    <div data-review-item={point.quote ? point.id : undefined} className="pt-5">
      <p className="flex items-center gap-2 text-muted-foreground">
        {point.part}
        <span className={cn("flex items-center gap-1 text-sm font-medium", className)}><Icon aria-hidden className="size-3.5" />{word}</span>
      </p>
      <h3 ref={headingRef} tabIndex={-1} className="mt-2 rounded-sm text-[clamp(1.375rem,1.1rem+1cqi,1.875rem)] leading-snug font-semibold tracking-tight text-balance outline-none">
        {quote ? (
          <>{point.stays ? "Should" : point.kind === "exclusion" ? "Is" : point.lacking ? "Who will supply" : "What does the client mean by"}{" "}
            <span data-quote className={cn("evidence font-client font-normal tracking-normal", MARK_CLASS[point.kind === "exclusion" ? "excluded" : "unclear"], point.kind === "exclusion" && "no-underline")}>{quote}</span>{point.stays ? " stay as it is" : point.kind === "exclusion" && " in or out"}?</>
        ) : `Nothing about ${point.part.toLowerCase()}`}
      </h3>
      <p className="mt-2.5 max-w-[60ch] leading-relaxed text-body">{point.why}</p>

      <ul className="mt-5 space-y-2">
        {waysFor(point).map((choice, i) => {
          const chosen = choice.id === "ask" ? point.decision === "asked" : false;
          return (
            <li key={choice.id}>
              <button
                type="button"
                data-choice={choice.id}
                aria-expanded={choice.action ? undefined : writing}
                onClick={() => onChoose(choice)}
                className={cn(
                  "flex w-full items-start gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors hover:border-primary hover:bg-selected max-lg:min-h-14",
                  chosen ? "border-primary bg-selected" : "border-border bg-background/50",
                )}
              >
                <kbd aria-hidden className="measure mt-px grid size-5 shrink-0 place-items-center rounded border border-input text-body max-lg:hidden">{i + 1}</kbd>
                <span className="min-w-0">
                  <span className="block font-medium text-foreground">{choice.label}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-body">{choice.means}</span>
                </span>
                {chosen && <Check aria-hidden className="ml-auto size-4 shrink-0 self-center text-primary" />}
              </button>
              {!choice.action && writing && (
                <form onSubmit={submit} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } }} className="mt-2 flex flex-wrap gap-2">
                  <Input autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-label={`Your words for ${point.part}`} placeholder={point.kind === "exclusion" ? "For example: a blog with news" : "For example: live by 5 May"} className="h-10 min-w-48 flex-1 max-lg:h-11" />
                  <Button type="submit" disabled={!text.trim()} className="h-10 px-4 max-lg:h-11">Save</Button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
      {point.decision === "settled" && (
        <p className="mt-3 flex items-center gap-1.5 text-confirmed"><CircleCheck aria-hidden className="size-4" />Settled by you. Choosing again replaces it.</p>
      )}
    </div>
  );
}

function Done({ points, asks, headingRef, onBack, onBrief, onReply }: {
  points: OpenPoint[];
  asks: number;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onBack: () => void;
  onBrief: () => void;
  onReply: () => void;
}) {
  const count = (decision: OpenPoint["decision"]) => points.filter((p) => p.decision === decision).length;
  const [open, asked, settled] = [count("open"), count("asked"), count("settled")];
  return (
    <div className="pt-6">
      <h3 ref={headingRef} tabIndex={-1} className="rounded-sm text-2xl font-semibold tracking-tight outline-none">
        {open === 0 ? "Every open point is decided" : `${open} ${open === 1 ? "point is" : "points are"} still open`}
      </h3>
      <ul className="mt-4 space-y-2 text-body">
        {settled > 0 && <li className="flex items-center gap-2"><CircleCheck aria-hidden className="size-4 text-confirmed" />{settled} settled by you</li>}
        {asked > 0 && <li className="flex items-center gap-2"><MessageCircleQuestion aria-hidden className="size-4 text-primary" />{asked} for the client to answer. The reply asks {asks} {asks === 1 ? "question" : "questions"}{asks > asked && " in all"}</li>}
        {open > 0 && <li className="flex items-center gap-2"><CircleHelp aria-hidden className="size-4 text-unclear" />{open} left for later. {open === 1 ? "It reads" : "They read"} “To be confirmed” in the brief</li>}
      </ul>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button onClick={asked > 0 ? onReply : onBrief} className="h-10 px-4 max-lg:h-11">{asked > 0 ? "Write the Reply" : "Open the Brief"}<ArrowRight aria-hidden /></Button>
        {asked > 0 && <Button variant="outline" onClick={onBrief} className="h-10 px-4 max-lg:h-11">Open the Brief</Button>}
        {open > 0 && <Button variant="ghost" onClick={onBack} className="h-10 px-4 max-lg:h-11">Go to the First Open Point</Button>}
      </div>
    </div>
  );
}
