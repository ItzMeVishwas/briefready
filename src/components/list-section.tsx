"use client";

import { Undo2, X } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { EditableText } from "./editable-text";
import { AddedByYou, SettledByYou } from "./status-badge";

/** A titled list the user can edit, with a way back after removing something. */
export function ListSection({ title, onUndo, className, children }: {
  title: string;
  /** Brings back the last removed entry. Left out when nothing was removed. */
  onUndo?: () => void;
  className?: string;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <section className={className}>
      <div className="mb-2 flex min-h-8 items-center justify-between gap-3">
        <h3 ref={heading} tabIndex={-1} className="rounded-sm text-base font-semibold">{title}</h3>
        {onUndo && (
          <Button
            data-undo
            variant="ghost"
            onClick={() => {
              onUndo();
              // Undoing the only removal takes this button away.
              requestAnimationFrame(() => document.activeElement === document.body && heading.current?.focus());
            }}
            className="-mr-2 h-8 px-2 text-primary max-lg:h-10"
          >
            <Undo2 aria-hidden />
            Undo Remove<span className="sr-only"> from {title}</span>
          </Button>
        )}
      </div>
      {children}
    </section>
  );
}

export function ListRow({ name, text, tag, struck, onSave, onRemove }: {
  name: string;
  text: string;
  /** What the user did to it. */
  tag: "added" | "settled" | null;
  struck?: boolean;
  onSave: (text: string) => void;
  onRemove: () => void;
}) {
  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col">
        <EditableText name={name} value={text} onSave={onSave} className={cn("w-full", struck && "text-muted-foreground line-through")} />
        {tag && <div className="px-2 pb-1">{tag === "added" ? <AddedByYou /> : <SettledByYou />}</div>}
      </div>
      <Button
        data-remove
        variant="ghost"
        size="icon"
        aria-label={`Remove ${name}`}
        onClick={(event) => {
          // This button goes with its row, so the next row's takes the focus, or Undo Remove after the last one.
          const row = event.currentTarget.closest("li");
          const section = event.currentTarget.closest("section");
          const neighbour = row?.nextElementSibling ?? row?.previousElementSibling;
          onRemove();
          requestAnimationFrame(() => (neighbour ?? section)?.querySelector<HTMLElement>(neighbour ? "[data-remove]" : "[data-undo]")?.focus());
        }}
        className="text-muted-foreground transition-opacity max-lg:size-11 pointer-fine:opacity-0 pointer-fine:group-hover/row:opacity-100 pointer-fine:focus-visible:opacity-100"
      >
        <X aria-hidden />
      </Button>
    </>
  );
}
