"use client";

import { ChevronDown, CircleAlert, Link2, LoaderCircle, ScanSearch } from "lucide-react";
import { motion } from "motion/react";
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
  /** Shown beside the samples when there is room. */
  pipeline: ReactNode;
  loading: boolean;
  error: string | null;
  onChange: (text: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  /** Fills the box with a sample and reviews it. */
  onSample: (sample: Sample) => void;
}

export function InputBar({ draft, piiOn, names, compact, proof, pipeline, loading, error, onChange, onSubmit, onCancel, onSample }: Props) {
  /** On a small screen the box folds away after a review, so the results start near the top. */
  const [open, setOpen] = useState(false);
  const stale = proof !== null && proof.state !== "same";
  const excess = draft.length - MAX_INPUT_CHARS;
  const over = excess > 0;
  const empty = !draft.trim();
  const blocked = loading || over;
  const folded = compact && !open && !error;
  const box = useRef<HTMLTextAreaElement>(null);
  const submit = () => {
    setOpen(false);
    onSubmit();
    if (empty) box.current?.focus();
  };

  // Text pasted before the page has finished loading is only in the box itself. Keep it.
  const keepEarlyText = useEffectEvent((text: string) => {
    if (text && !currentState().draft) onChange(text);
  });
  useLayoutEffect(() => keepEarlyText(box.current?.value ?? ""), []);

  return (
    <section aria-label="Client message" className="relative mx-3 mb-3 shrink-0 rounded-lg px-4 py-3">
      <Glass />
      {compact && (
        <button
          type="button"
          aria-expanded={!folded}
          onClick={() => setOpen(folded)}
          className={cn("relative flex min-h-10 w-full items-center gap-3 text-left lg:hidden", !folded && "mb-2")}
        >
          <span className="min-w-0 flex-1 truncate font-client text-base text-foreground">{draft || "No message"}</span>
          <span className="flex shrink-0 items-center gap-1 font-medium text-primary">
            {folded ? "Edit" : "Close"}
            <ChevronDown aria-hidden className={cn("size-4 transition-transform", !folded && "rotate-180")} />
          </span>
        </button>
      )}
      <div className={cn(folded && "max-lg:hidden")}>
        {!compact && (
          <p className="relative mb-3 text-[0.9375rem] text-foreground">
                        Paste one raw client message, or start with a sample.
          </p>
        )}
        <div className="relative mb-2.5 flex items-center gap-2">
          <span id="samples-label" className={compact ? "shrink-0 text-body max-sm:sr-only" : "sr-only"}>Samples</span>
          <motion.div layoutScroll role="group" aria-labelledby="samples-label" className="flex gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 max-sm:[scrollbar-width:none]">
            {SAMPLES.map((s) => (
              <button
                key={s.id}
                type="button"
                title={s.description}
                aria-pressed={draft === s.text}
                onClick={() => onSample(s)}
                className="relative h-8 shrink-0 rounded-[7px] border border-input px-3 text-foreground transition-[background-color,scale] duration-200 ease-spring hover:bg-recessed active:scale-[0.96] max-lg:h-10"
              >
                {draft === s.text && <ActivePill id="sample-pill" className="-inset-px" />}
                <span className="relative">{s.title}</span>
              </button>
            ))}
          </motion.div>
          {compact && <div className="ml-auto max-[1399px]:hidden">{pipeline}</div>}
        </div>

        <div className="relative flex gap-3 max-md:flex-col">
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
              compact ? "h-17 min-h-17" : "h-44 min-h-24 lg:h-52",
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
            <p id="char-count" className={cn("measure text-center", over ? "font-medium text-missing" : "text-muted-foreground")}>
              {draft.length.toLocaleString("en-US")} / {MAX_INPUT_CHARS.toLocaleString("en-US")}
              {!compact && <span className="mt-1 block max-md:hidden">Ctrl+Enter</span>}
            </p>
          </div>
        </div>

        <div className="relative mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 empty:hidden">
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
          {stale && !loading && <ProofLine proof={proof} />}
        </div>
      </div>
      {loading && <div className="relative"><SlowNotice onCancel={onCancel} /></div>}
    </section>
  );
}

const SLOW_MS = 4000;

/** Appears only when a review takes longer than usual. */
function SlowNotice({ onCancel }: { onCancel: () => void }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return slow && (
    <p role="status" className="mt-2 flex flex-wrap items-center gap-x-2 text-body">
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
