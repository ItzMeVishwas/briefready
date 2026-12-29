"use client";

import { ChevronDown, CircleAlert, Link2, LoaderCircle, RotateCw, ScanSearch } from "lucide-react";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MAX_INPUT_CHARS } from "@/lib/dimensions";
import { SAMPLES, type Sample } from "@/lib/samples";
import { currentState } from "@/lib/workspace/store";
import { cn } from "@/lib/utils";
import type { ProofCheck } from "@/lib/workspace/recheck";
import { Glass } from "./glass";
import { PiiPreview } from "./pii-guard";
import { ActivePill } from "./segmented";

interface Props {
  draft: string;
  piiOn: boolean;
  names: string[];
  compact: boolean;
  /** The live proof check against the text in the box, or null before a review. */
  proof: ProofCheck | null;
  /** Shown beside the samples while a review runs, when there is room. */
  pipeline: ReactNode;
  /** Where the answer on screen came from, or null when there is none for this text. */
  note: ReactNode;
  onRerun: () => void;
  loading: boolean;
  error: string | null;
  onChange: (text: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  /** Fills the box with a sample and reviews it. */
  onSample: (sample: Sample) => void;
}

export function InputBar({ draft, piiOn, names, compact, proof, pipeline, note, loading, error, onChange, onSubmit, onRerun, onCancel, onSample }: Props) {
  /** The box folds away after a review, so the message is on screen once and the results start near the top. */
  const [open, setOpen] = useState(false);
  const stale = proof !== null && proof.state !== "same";
  const excess = draft.length - MAX_INPUT_CHARS;
  const over = excess > 0;
  const empty = !draft.trim();
  const blocked = loading || over;
  const folded = compact && !open && !error;
  const section = useRef<HTMLElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  /** One fold button is shown on wide screens and another on narrow ones. */
  const focusFold = () =>
    Array.from(section.current?.querySelectorAll<HTMLElement>("[data-fold]") ?? []).find((b) => b.offsetParent)?.focus({ preventScroll: true });
  const submit = () => {
    setOpen(false);
    onSubmit();
    if (empty) box.current?.focus();
    // The box is about to fold away, so its button takes the focus.
    else requestAnimationFrame(focusFold);
  };
  const cancel = () => {
    onCancel();
    // The notice goes with its button. Before a first review the box is open again, and afterwards it is folded.
    requestAnimationFrame(() => {
      focusFold();
      if (document.activeElement === document.body) box.current?.focus();
    });
  };
  const toggle = () => {
    setOpen(folded);
    if (folded) requestAnimationFrame(() => box.current?.focus());
  };
  // "Re-run Live" and "Try the AI Again" disappear while the new review runs, and must not take the focus with them.
  useEffect(() => {
    if (loading && document.activeElement === document.body) focusFold();
  }, [loading]);

  const answer = note && (
    <p className="flex items-center gap-1 whitespace-nowrap text-body">
      <span className="lg:max-xl:sr-only">{note}</span>
      <Button variant="ghost" onClick={onRerun} title="Ask the AI again, without any saved answer" className="h-8 px-2 text-primary max-lg:h-10">
        <RotateCw aria-hidden />
        Re-run Live
      </Button>
    </p>
  );

  // Text pasted before the page has finished loading is only in the box itself. Keep it.
  const keepEarlyText = useEffectEvent((text: string) => {
    if (text && !currentState().draft) onChange(text);
  });
  useLayoutEffect(() => keepEarlyText(box.current?.value ?? ""), []);

  return (
    <section
      ref={section}
      aria-label="Client message"
      onKeyDown={(e) => {
        // Popovers opened from here send their keys up too, but close themselves.
        if (e.key !== "Escape" || !compact || !open || !section.current?.contains(e.target as Node)) return;
        setOpen(false);
        requestAnimationFrame(focusFold);
      }}
      className={cn("lit relative mx-3 mb-3 shrink-0 rounded-lg px-4", compact ? "py-2" : "py-3")}
    >
      <Glass />
      {compact && (
        <button
          data-fold
          type="button"
          aria-expanded={!folded}
          onClick={toggle}
          className={cn("relative flex min-h-10 w-full items-center gap-3 text-left lg:hidden", !folded && "mb-2")}
        >
          <span className="min-w-0 flex-1 truncate font-client text-base text-foreground">{draft || "No message"}</span>
          <span className="flex shrink-0 items-center gap-1 font-medium text-primary">
            {folded ? "Edit" : "Close"}
            <ChevronDown aria-hidden className={cn("size-4 transition-transform", !folded && "rotate-180")} />
          </span>
        </button>
      )}
      {folded && (answer || loading) && (
        <div className="relative flex min-h-10 items-center text-body lg:hidden">{answer ?? "Reviewing the message"}</div>
      )}
      <div>
        {!compact && (
          <p className="relative mb-3 text-[0.9375rem] text-foreground">
            Paste one raw client message, or start with a sample.
          </p>
        )}
        <div className={cn("relative flex items-center gap-2", folded ? "max-lg:hidden" : "mb-2.5")}>
          <span id="samples-label" className={compact ? "shrink-0 text-body max-sm:sr-only" : "sr-only"}>Samples</span>
          <div role="group" aria-labelledby="samples-label" className="flex gap-2 max-sm:grid max-sm:w-full max-sm:grid-cols-2">
            {SAMPLES.map((s) => (
              <button
                key={s.id}
                type="button"
                title={s.description}
                aria-pressed={draft === s.text}
                onClick={() => onSample(s)}
                className="relative h-8 shrink-0 rounded-[7px] border border-input px-3 text-foreground transition-[background-color,scale] duration-200 ease-spring hover:bg-recessed active:scale-[0.98] max-lg:h-10"
              >
                {draft === s.text && <ActivePill id="sample-pill" className="-inset-px" />}
                <span className="relative">{s.title}</span>
              </button>
            ))}
          </div>
          {compact && (
            <div className="ml-auto flex items-center gap-3 max-lg:hidden">
              {loading ? <div className="max-[1599px]:hidden">{pipeline}</div> : answer}
              <Button data-fold variant="outline" aria-expanded={!folded} onClick={toggle} className="h-8 bg-transparent px-3 dark:bg-transparent">
                {folded ? "Change Message" : "Close"}
                <ChevronDown aria-hidden className={cn("transition-transform", !folded && "rotate-180")} />
              </Button>
            </div>
          )}
        </div>

        <div className={cn("relative flex gap-3 max-md:flex-col", folded && "hidden")}>
          <Textarea
            ref={box}
            value={draft}
            autoComplete="off"
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                if (!blocked) submit();
              }
            }}
            aria-label="Client message"
            aria-describedby="char-count"
            aria-invalid={over || (empty && error !== null) || undefined}
            placeholder="Paste one client message from WhatsApp, Slack or email…"
            className={cn(
              "field-sizing-fixed flex-1 resize-y bg-background/70 px-3 py-2 font-client text-[1.0625rem] leading-relaxed text-foreground md:text-[1.0625rem] dark:bg-background/70",
              compact ? "h-28 min-h-17" : "h-44 min-h-24 lg:h-52",
            )}
          />
          <div className="flex shrink-0 gap-3 max-md:items-center md:w-40 md:flex-col">
            <Button
              onClick={submit}
              disabled={blocked}
              variant={!loading && (empty || (compact && !stale)) ? "outline" : "default"}
              className="h-10 px-4 text-[0.9375rem] font-semibold max-md:h-11 max-md:flex-1">
              {loading ? <LoaderCircle aria-hidden className="animate-spin" /> : <ScanSearch aria-hidden />}
              {loading ? "Reviewing…" : "Review Brief"}
            </Button>
            <p id="char-count" className={cn("measure text-center", over ? "font-medium text-missing" : "text-muted-foreground", draft.length < MAX_INPUT_CHARS * 0.8 && "sr-only")}>
              {draft.length.toLocaleString("en-US")} / {MAX_INPUT_CHARS.toLocaleString("en-US")}
            </p>
            {!compact && <p className="text-center text-[0.8125rem] text-muted-foreground max-md:hidden">or press Ctrl+Enter</p>}
          </div>
        </div>

        <div className={cn("relative mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 empty:hidden", folded && "hidden")}>
          {!compact && !draft && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1 text-body">
              No message to hand?
              <Button onClick={() => onSample(SAMPLES[1])} className="h-10 px-4 font-semibold max-lg:h-11">
                <ScanSearch aria-hidden />
                Watch It Review a Salon Request
              </Button>
            </p>
          )}
          <PiiPreview text={draft} on={piiOn} names={names} />
          {over && (
            <p role="alert" className="flex items-center gap-1.5 text-missing">
              <CircleAlert aria-hidden className="size-4 shrink-0" />
              Shorten the message by {excess.toLocaleString("en-US")} {excess === 1 ? "character" : "characters"}.
            </p>
          )}
          {error && !over && (
            <p role="alert" className="flex items-center gap-1.5 text-missing">
              <CircleAlert aria-hidden className="size-4 shrink-0" />
              {error}
            </p>
          )}
        </div>
        {stale && !loading && <div className="relative mt-2"><ProofLine proof={proof} /></div>}
      </div>
      {loading && <SlowNotice onCancel={cancel} />}
    </section>
  );
}

const SLOW_MS = 4000;

/** Appears only when a review takes longer than usual. It floats, so the page does not move under the reader. */
function SlowNotice({ onCancel }: { onCancel: () => void }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return slow && (
    <p role="status" className="fixed inset-x-3 bottom-4 z-30 mx-auto flex w-fit flex-wrap items-center gap-x-2 rounded-lg border border-input bg-popover px-4 py-1.5 text-foreground shadow-xl shadow-black/50">
      The AI is slow right now. A backup takes over within 25 seconds.
      <Button variant="ghost" onClick={onCancel} className="h-8 px-2 text-primary max-lg:h-10">Cancel</Button>
    </p>
  );
}

function ProofLine({ proof: { state, held, total } }: { proof: ProofCheck }) {
  if (state === "different") {
    return <p role="status" className="text-body">This is a different message. Review it to update the results below.</p>;
  }
  const intact = held === total;
  return (
    <p role="status" data-held={held} className={cn("flex items-center gap-1.5", intact ? "text-confirmed" : "text-missing")}>
      <Link2 aria-hidden className="size-4 shrink-0" />
      Live proof check: {held} of {total} quotes still hold in your edited message.
    </p>
  );
}
