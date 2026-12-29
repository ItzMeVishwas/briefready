"use client";

import { CircleAlert, LoaderCircle, ScanSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MAX_INPUT_CHARS } from "@/lib/dimensions";
import { SAMPLES } from "@/lib/samples";
import { cn } from "@/lib/utils";
import { PiiPreview } from "./pii-guard";

interface Props {
  draft: string;
  piiOn: boolean;
  names: string[];
  compact: boolean;
  stale: boolean;
  loading: boolean;
  error: string | null;
  onChange: (text: string) => void;
  onSubmit: () => void;
}

export function InputBar({ draft, piiOn, names, compact, stale, loading, error, onChange, onSubmit }: Props) {
  const excess = draft.length - MAX_INPUT_CHARS;
  const over = excess > 0;
  const blocked = loading || over || !draft.trim();
  return (
    <section aria-label="Client message" className="shrink-0 border-b px-4 py-3 lg:px-5">
      <div className="mb-2 flex items-center gap-2">
        <span id="samples-label" className="shrink-0 text-muted-foreground max-sm:sr-only">Try a sample</span>
        <div role="group" aria-labelledby="samples-label" className="flex gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 max-sm:[scrollbar-width:none]">
          {SAMPLES.map((s) => (
            <button
              key={s.id}
              type="button"
              title={s.description}
              aria-pressed={draft === s.text}
              onClick={() => onChange(s.text)}
              className="h-8 shrink-0 rounded-full border border-input px-3 text-foreground transition-colors hover:bg-recessed aria-pressed:border-select aria-pressed:bg-recessed max-lg:h-10"
            >
              {s.title}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-3 max-md:flex-col">
        <Textarea
          value={draft}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              if (!blocked) onSubmit();
            }
          }}
          aria-label="Client message"
          aria-describedby="char-count"
          aria-invalid={over || undefined}
          placeholder="Paste one client message from WhatsApp, Slack or email"
          className={cn(
            "field-sizing-fixed flex-1 resize-y bg-card px-3 py-2 font-client text-[1.0625rem] leading-relaxed text-foreground md:text-[1.0625rem] dark:bg-card",
            compact ? "h-17 min-h-17" : "h-32 min-h-24",
          )}
        />
        <div className="flex shrink-0 gap-3 max-md:items-center md:w-40 md:flex-col">
          <Button
            onClick={onSubmit}
            disabled={blocked}
            variant={compact && !stale && !loading ? "outline" : "default"}
            className="h-10 px-4 text-[0.9375rem] font-semibold max-md:h-11 max-md:flex-1">
            {loading ? <LoaderCircle aria-hidden className="animate-spin" /> : <ScanSearch aria-hidden />}
            {loading ? "Reviewing" : "Review Brief"}
          </Button>
          <p id="char-count" className={cn("text-center text-xs tabular-nums", over ? "font-medium text-missing" : "text-muted-foreground")}>
            {draft.length.toLocaleString("en-US")} / {MAX_INPUT_CHARS.toLocaleString("en-US")}
            {!compact && <span className="block max-md:hidden">Ctrl+Enter to review</span>}
          </p>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 empty:hidden">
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
        {stale && !loading && <p className="text-muted-foreground">The message has changed since this review.</p>}
      </div>
    </section>
  );
}
