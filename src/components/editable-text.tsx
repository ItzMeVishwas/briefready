"use client";

import { Pencil } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface Props {
  /** What is being edited, for screen readers: "Timeline", "Question 2". */
  name: string;
  value: string;
  /** Text to start from when the shown value is only a marker such as "To be confirmed". */
  startWith?: string;
  /** Lets Enter add a line. Ctrl+Enter saves. */
  multiline?: boolean;
  /** Puts each line in a row of the grid around it, so whatever stands beside a line stays beside it when it wraps. */
  lines?: string[];
  onSave: (text: string) => void;
  className?: string;
  children?: ReactNode;
}

/** Click or press Enter to edit in place. Leaving the field saves; Escape cancels. */
export function EditableText({ name, value, startWith = value, multiline, lines, onSave, className, children }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);

  const close = (save: boolean, refocus: boolean) => {
    if (save && draft !== null && draft !== startWith) onSave(draft);
    setDraft(null);
    if (refocus) requestAnimationFrame(() => trigger.current?.focus());
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.stopPropagation();
      cancelled.current = true;
      close(false, true);
    } else if (event.key === "Enter" && !event.shiftKey && (!multiline || event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      cancelled.current = true;
      close(true, true);
    }
  };

  if (draft !== null) {
    return (
      <Textarea
        autoFocus
        rows={1}
        aria-label={`Edit ${name}`}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => {
          cancelled.current = false;
          e.currentTarget.select();
        }}
        onBlur={() => !cancelled.current && close(true, false)}
        onKeyDown={onKeyDown}
        style={lines && { gridRow: `1 / span ${lines.length}` }}
        className="min-h-9 flex-1 bg-background px-2 py-1.5 text-sm text-foreground dark:bg-background"
      />
    );
  }

  return (
    <button
      ref={trigger}
      type="button"
      onClick={() => setDraft(startWith)}
      aria-label={`Edit ${name}: ${value}`}
      style={lines && { gridRow: `1 / span ${lines.length}` }}
      className={cn(
        "group/edit flex min-h-8 min-w-0 flex-1 items-start justify-between gap-2 rounded-md px-2 py-1.5 text-left max-lg:min-h-11 max-lg:py-3 leading-snug text-foreground transition-colors hover:bg-recessed",
        lines && "grid grid-cols-[minmax(0,1fr)_auto] grid-rows-subgrid gap-y-0 max-lg:py-0",
        className,
      )}
    >
      {lines ? lines.map((line, i) => <span key={i} className="col-start-1 min-w-0 break-words max-lg:py-[0.5625rem]">{line}{i < lines.length - 1 && "\n"}</span>) : (
        <span className="min-w-0 break-words whitespace-pre-line">{children ?? value}</span>
      )}
      <Pencil
        aria-hidden
        className={cn("col-start-2 row-start-1 mt-0.5 size-3.5 shrink-0 text-muted-foreground transition-[color,opacity] group-hover/edit:text-primary pointer-fine:opacity-0 pointer-fine:group-hover/edit:opacity-100 pointer-fine:group-focus-visible/edit:opacity-100", lines && "max-lg:mt-[0.9375rem]")}
      />
    </button>
  );
}
