"use client";

import { CircleAlert, FileSearch, Link2, MessagesSquare, ScanSearch } from "lucide-react";
import { useEffectEvent, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MAX_INPUT_CHARS } from "@/lib/dimensions";
import { chatSpeakers } from "@/lib/gate/chat";
import type { Sample } from "@/lib/samples";
import { cn } from "@/lib/utils";
import type { ProofCheck } from "@/lib/workspace/recheck";
import { currentState } from "@/lib/workspace/store";
import { NameSuggestions, PiiPreview } from "./pii-guard";
import { SamplePills } from "./sample-pills";

interface Props {
  draft: string;
  piiOn: boolean;
  names: string[];
  /** The live proof check against the text in the box, or null before a review. */
  proof: ProofCheck | null;
  error: string | null;
  onChange: (text: string) => void;
  onSubmit: () => void;
  /** Fills the box with a sample and reviews it. */
  onSample: (sample: Sample) => void;
  /** Goes back to the reviewed message. Left out before the first review, when there is nothing to go back to. */
  onClose?: () => void;
  /** Opens the check of a brief that another AI wrote. Left out once there is a review, where the menu has it. */
  onAudit?: () => void;
  className?: string;
}

/** The box for the client's message. It opens the workspace, and later takes the place of the message it changes. */
export function MessageEditor({ draft, piiOn, names, proof, error, onChange, onSubmit, onSample, onClose, onAudit, className }: Props) {
  const excess = draft.length - MAX_INPUT_CHARS;
  const over = excess > 0;
  const empty = !draft.trim();
  const speakers = useMemo(() => chatSpeakers(draft), [draft]);
  const box = useRef<HTMLTextAreaElement>(null);
  const submit = () => {
    onSubmit();
    if (empty) box.current?.focus();
  };

  // Text pasted before the page has finished loading is only in the box itself. Keep it.
  const keepEarlyText = useEffectEvent((text: string) => {
    if (text && !currentState().draft) onChange(text);
  });
  useLayoutEffect(() => keepEarlyText(box.current?.value ?? ""), []);

  return (
    <section
      aria-label="Client message"
      data-guide="editor"
      onKeyDown={(e) => {
        // Popovers opened from here send their keys up too, but close themselves.
        if (e.key === "Escape" && e.currentTarget.contains(e.target as Node)) onClose?.();
      }}
      className={cn("flex min-h-0 flex-col gap-3", className)}
    >
      <SamplePills draft={draft} onSample={onSample} className={onClose && "lg:hidden"} />
      <Textarea
        ref={box}
        value={draft}
        autoComplete="off"
        autoFocus={Boolean(onClose)}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            if (!over) submit();
          }
        }}
        aria-label="Client message"
        aria-describedby="char-count"
        aria-invalid={over || (empty && error !== null) || undefined}
        placeholder="Paste one client message from WhatsApp, Slack or email…"
        className={cn(
          "field-sizing-fixed min-h-36 resize-none bg-letter px-4 py-3 font-client leading-relaxed text-foreground dark:bg-letter",
          onClose ? "flex-1 text-lg md:text-lg max-lg:min-h-72" : "text-xl md:text-xl max-lg:h-[clamp(11rem,26.5svh,22rem)] lg:flex-1",
        )}
      />
      <Notices>
        <PiiPreview text={draft} on={piiOn} names={names} />
        {piiOn && <NameSuggestions text={draft} names={names} />}
        {speakers.length > 0 && (
          <p role="status" data-chat className="flex items-start gap-1.5 text-unclear">
            <MessagesSquare aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>This looks like a chat with {speakers.length} people in it. Keep only your client’s lines, because every line here counts as theirs.</span>
          </p>
        )}
        {over && <Problem>Shorten the message by {excess.toLocaleString("en-US")} {excess === 1 ? "character" : "characters"}.</Problem>}
        {error && !over && <Problem>{error}</Problem>}
        {proof && proof.state !== "same" && <ProofLine proof={proof} />}
      </Notices>
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
        <Button data-early="review" onClick={submit} disabled={over} className="h-11 px-5 text-base font-semibold max-sm:flex-1">
          <ScanSearch aria-hidden />
          Review Brief
        </Button>
        <p className="text-muted-foreground max-lg:hidden">or press Ctrl+Enter</p>
        {onAudit && (
          <Button variant="ghost" onClick={onAudit} className="ml-auto h-11 px-2.5 text-body max-sm:ml-0 max-sm:w-full">
            <FileSearch aria-hidden />
            Check another AI’s brief
          </Button>
        )}
        <p id="char-count" className={cn("measure", !onAudit && "ml-auto", over ? "font-medium text-missing" : "text-muted-foreground", draft.length < MAX_INPUT_CHARS * 0.8 && "sr-only")}>
          {draft.length.toLocaleString("en-US")} / {MAX_INPUT_CHARS.toLocaleString("en-US")}
        </p>
      </div>
    </section>
  );
}

const Notices = ({ children }: { children: ReactNode }) => (
  <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 empty:hidden">{children}</div>
);

const Problem = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="flex items-center gap-1.5 text-missing">
    <CircleAlert aria-hidden className="size-4 shrink-0" />
    <span>{children}</span>
  </p>
);

/** How many quotes still stand after the message was edited. It updates while the user types. */
export function ProofLine({ proof: { state, held, total } }: { proof: ProofCheck }) {
  if (state === "different") {
    return <p role="status" className="text-body">This is a different message. Review it to update the results.</p>;
  }
  const intact = held === total;
  return (
    <p role="status" data-held={held} className={cn("flex items-start gap-1.5", intact ? "text-confirmed" : "text-missing")}>
      <Link2 aria-hidden className="mt-0.5 size-4 shrink-0" />
      Live proof check: {held} of {total} quotes still hold in your edited message.
    </p>
  );
}
