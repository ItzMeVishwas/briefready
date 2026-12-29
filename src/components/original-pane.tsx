"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import type { VagueTerm } from "@/lib/schema";
import { cn } from "@/lib/utils";
import { segmentText, type Segment } from "@/lib/workspace/segments";
import type { EffectiveItem } from "@/lib/workspace/state";
import { Pane } from "./pane";
import { StatusIcon } from "./status-badge";

interface Props {
  text: string;
  items: EffectiveItem[];
  vagueTerms: VagueTerm[];
  highlighted: string | null;
  onHover: (id: string | null) => void;
  /** Select an item. `move` also takes the user to it in the review. */
  onSelect: (id: string, move: boolean) => void;
}

export function OriginalPane({ text, items, vagueTerms, highlighted, onHover, onSelect }: Props) {
  const segments = useMemo(() => segmentText(text, items, vagueTerms), [text, items, vagueTerms]);
  const count = (status: string) => items.filter((i) => i.status === status).length;

  return (
    <Pane
      title="Original message"
      footer={
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body">
          <span className="flex items-center gap-1"><StatusIcon status="Confirmed" className="text-confirmed" />{count("Confirmed")} Confirmed</span>
          <span aria-hidden>•</span>
          <span className="flex items-center gap-1"><StatusIcon status="Unclear" className="text-unclear" />{vagueTerms.length} Vague {vagueTerms.length === 1 ? "term" : "terms"}</span>
          <span aria-hidden>•</span>
          <span className="flex items-center gap-1"><StatusIcon status="Missing" className="text-missing" />{count("Missing")} Missing</span>
        </p>
      }
    >
      <p className="max-w-[65ch] font-client text-lg leading-[1.8] break-words whitespace-pre-wrap text-foreground">
        {segments.map((segment) =>
          segment.items.length === 0 && !segment.vague ? (
            <span key={segment.start}>{segment.text}</span>
          ) : (
            <Mark
              key={segment.start}
              segment={segment}
              active={segment.items.some((i) => i.id === highlighted)}
              onHover={onHover}
              onSelect={onSelect}
            />
          ),
        )}
      </p>
    </Pane>
  );
}

function markStyle({ vague, items }: Segment) {
  const [item] = items;
  if (item?.exclusionFlag) return "evidence-excluded";
  if (vague) return "evidence-vague";
  return item?.status === "Confirmed" ? "evidence-confirmed" : "evidence-unclear";
}

function Mark({ segment, active, onHover, onSelect }: {
  segment: Segment;
  active: boolean;
  onHover: Props["onHover"];
  onSelect: Props["onSelect"];
}) {
  const { vague, items } = segment;
  const target = items[0]?.id;
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const goButton = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const enter = () => {
    clearTimeout(closeTimer.current);
    setHovered(true);
    if (target) onHover(target);
  };
  /** The short delay lets the pointer cross the gap into the popover. */
  const leave = () => {
    closeTimer.current = setTimeout(() => setHovered(false), 150);
    onHover(null);
  };
  const activate = (fromKeyboard: boolean) => {
    if (vague) {
      setPinned(true);
      if (target) onSelect(target, false);
      if (fromKeyboard) goButton.current?.focus();
    } else if (target) {
      onSelect(target, true);
    }
  };
  const close = () => {
    setPinned(false);
    setHovered(false);
  };

  const state = items[0]?.exclusionFlag ? "exclusion flag" : vague ? "vague term" : items[0]?.status;
  const mark = (
    <span
      ref={anchor}
      role="button"
      tabIndex={0}
      data-items={items.map((i) => i.id).join(" ")}
      aria-label={`${segment.text}, ${state}${vague ? `. ${vague.risk}` : ""}`}
      aria-haspopup={vague ? "dialog" : undefined}
      aria-expanded={vague ? pinned : undefined}
      onPointerEnter={(e) => e.pointerType === "mouse" && enter()}
      onPointerLeave={(e) => e.pointerType === "mouse" && leave()}
      onFocus={enter}
      onBlur={leave}
      onClick={() => activate(false)}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          activate(true);
        }
      }}
      className={cn("evidence", markStyle(segment), active && "evidence-active")}
    >
      {segment.text}
    </span>
  );
  if (!vague) return mark;

  return (
    <Popover open={hovered || pinned} onOpenChange={(open) => !open && close()}>
      <PopoverAnchor asChild>{mark}</PopoverAnchor>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={8}
        collisionPadding={16}
        aria-label={`Vagueness Risk: ${vague.term}`}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => anchor.current?.contains(e.target as Node) && e.preventDefault()}
        onEscapeKeyDown={() => pinned && anchor.current?.focus()}
        onPointerEnter={() => clearTimeout(closeTimer.current)}
        onPointerLeave={leave}
        className="w-80 max-w-[calc(100vw-2rem)] gap-2 border border-unclear-border p-3.5"
      >
        <p className="flex items-center gap-1.5 font-semibold text-unclear">
          <StatusIcon status="Unclear" className="size-4" />
          Vagueness Risk
        </p>
        <p className="leading-relaxed text-foreground">{vague.risk}</p>
        {target && (
          <Button
            ref={goButton}
            variant="ghost"
            onClick={() => {
              close();
              onSelect(target, true);
            }}
            className="-ml-2 h-8 w-fit px-2 text-primary"
          >
            Show in review
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
