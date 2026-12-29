"use client";

import { ScanEye } from "lucide-react";
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { maskPII, type Replacement } from "@/lib/pii/masker";
import type { VagueTerm } from "@/lib/schema";
import { cn } from "@/lib/utils";
import { characterMatch, citedShare, segmentKind, segmentText, type Segment, type SegmentKind } from "@/lib/workspace/segments";
import type { EffectiveItem } from "@/lib/workspace/state";
import { Pane } from "./pane";
import { PiiText, PiiValue } from "./pii-value";
import { Pipeline, type PipelineProgress } from "./pipeline";
import { StatusIcon } from "./status-badge";

interface Props {
  text: string;
  items: EffectiveItem[];
  vagueTerms: VagueTerm[];
  details: Replacement[];
  piiOn: boolean;
  xray: boolean;
  /** Light the marks up one after another. Off when a saved session is restored. */
  fresh: boolean;
  highlighted: string | null;
  onXray: (on: boolean) => void;
  onHover: (id: string | null) => void;
  /** Select an item. `move` also takes the user to it in the review. */
  onSelect: (id: string, move: boolean) => void;
}

const MESSAGE = "max-w-[65ch] font-client text-lg leading-[1.8] break-words whitespace-pre-wrap text-foreground";

const MARK_CLASS: Record<SegmentKind, string> = {
  confirmed: "evidence-confirmed",
  unclear: "evidence-unclear",
  vague: "evidence-vague",
  excluded: "evidence-excluded",
};

export function OriginalPane({ text, items, vagueTerms, details, piiOn, xray, fresh, highlighted, onXray, onHover, onSelect }: Props) {
  const segments = useMemo(() => segmentText(text, items, vagueTerms, details), [text, items, vagueTerms, details]);
  const count = (status: string) => items.filter((i) => i.status === status).length;
  const active = items.find((i) => i.id === highlighted);
  const match = active ? characterMatch(text, active) : null;
  const marks = segments.filter(segmentKind);

  return (
    <Pane
      title="Original message"
      actions={
        <Button
          variant="outline"
          aria-pressed={xray}
          onClick={() => onXray(!xray)}
          className="h-8 bg-background/60 aria-pressed:border-primary aria-pressed:bg-[#0C2A3F] aria-pressed:text-foreground max-lg:h-10 dark:bg-background/60 dark:aria-pressed:bg-[#0C2A3F]"
        >
          <ScanEye aria-hidden className={xray ? "text-primary" : undefined} />
          X-Ray
        </Button>
      }
      toolbar={<EvidenceMap segments={segments} length={text.length} highlighted={highlighted} />}
      footer={
        <div className="grid min-h-6 items-center text-body *:[grid-area:1/1]">
          {/* Both lines share one cell, so the footer never changes height. */}
          <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 transition-opacity", match && "opacity-0")} aria-hidden={match ? true : undefined}>
            <span className="flex items-center gap-1"><StatusIcon status="Confirmed" className="text-confirmed" />{count("Confirmed")} Confirmed</span>
            <span aria-hidden>•</span>
            <span className="flex items-center gap-1"><StatusIcon status="Unclear" className="text-unclear" />{vagueTerms.length} Vague {vagueTerms.length === 1 ? "term" : "terms"}</span>
            <span aria-hidden>•</span>
            <span className="flex items-center gap-1"><StatusIcon status="Missing" className="text-missing" />{count("Missing")} Missing</span>
          </p>
          {match && (
            <p data-readout className="text-foreground">
              Characters {match.from} to {match.to}: {match.matched} of {match.length} match
            </p>
          )}
        </div>
      }
    >
      <p data-xray={xray || undefined} className={MESSAGE}>
        {segments.map((segment) => {
          const words = segment.pii ? <PiiValue detail={segment.pii} hidden={piiOn} /> : segment.text;
          const kind = segmentKind(segment);
          return kind === null ? (
            <span key={segment.start} className="filler">{words}</span>
          ) : (
            <Mark
              key={segment.start}
              segment={segment}
              kind={kind}
              words={words}
              hidden={piiOn}
              order={fresh ? marks.indexOf(segment) : null}
              active={segment.items.some((i) => i.id === highlighted)}
              onHover={onHover}
              onSelect={onSelect}
            />
          );
        })}
      </p>
    </Pane>
  );
}

const BAND_CLASS: Record<SegmentKind, string> = {
  confirmed: "bg-confirmed",
  unclear: "bg-unclear",
  vague: "bg-unclear",
  excluded: "bg-missing",
};

/** The whole message as one strip, with every cited phrase at its true position and width. */
function EvidenceMap({ segments, length, highlighted }: { segments: Segment[]; length: number; highlighted: string | null }) {
  const share = citedShare(segments);
  return (
    <div className="flex items-center gap-3">
      <div role="img" aria-label={`Evidence map: ${share}% of the message is quoted in the review`} className="relative h-3 flex-1 overflow-hidden rounded-sm bg-background">
        {segments.map((segment) => {
          const kind = segmentKind(segment);
          if (!kind) return null;
          const active = segment.items.some((i) => i.id === highlighted);
          return (
            <span
              key={segment.start}
              style={{ left: `${(segment.start / length) * 100}%`, width: `${(segment.text.length / length) * 100}%` }}
              className={cn("absolute inset-y-0 min-w-0.5 border-r border-background transition-opacity", BAND_CLASS[kind], highlighted && !active && "opacity-35")}
            />
          );
        })}
      </div>
      <span aria-hidden className="text-[0.8125rem] whitespace-nowrap text-body tabular-nums">{share}% cited</span>
    </div>
  );
}

/** The message while it is being checked, exactly as it was sent. */
export function ScanningPane({ text, names, piiOn, done }: { text: string; names: string[]; piiOn: boolean; done: PipelineProgress }) {
  const details = useMemo(() => maskPII(text, names).replacements, [text, names]);
  return (
    <Pane title="Original message" bodyClassName="overflow-hidden lg:overflow-hidden max-lg:min-h-72">
      <Pipeline vertical running done={done} piiOn={piiOn} className="mb-5 min-[1400px]:hidden" />
      <p className={cn(MESSAGE, "text-body")}>
        <PiiText text={text} span={[0, text.length]} details={details} hidden={piiOn} />
      </p>
      <div aria-hidden className="absolute inset-px overflow-hidden max-lg:rounded-t-[13px]">
        <div className="scanline" />
      </div>
    </Pane>
  );
}

function Mark({ segment, kind, words, hidden, order, active, onHover, onSelect }: {
  segment: Segment;
  kind: SegmentKind;
  words: ReactNode;
  hidden: boolean;
  /** Position in the lighting sequence, or null to show at once. */
  order: number | null;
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

  const spoken = segment.pii && hidden ? segment.pii.token : segment.text;
  const state = items[0]?.exclusionFlag ? "exclusion flag" : vague ? "vague term" : items[0]?.status;
  const mark = (
    <span
      ref={anchor}
      role="button"
      tabIndex={0}
      data-items={items.map((i) => i.id).join(" ")}
      aria-label={`${spoken}, ${state}${vague ? `. ${vague.risk}` : ""}`}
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
      style={order === null ? undefined : ({ animationDelay: `${Math.min(order * 35, 420)}ms` } as CSSProperties)}
      className={cn("evidence", MARK_CLASS[kind], order !== null && "evidence-lit", active && "evidence-active")}
    >
      {words}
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
        className="w-80 max-w-[calc(100vw-2rem)] gap-2 border border-unclear-border bg-popover/95 p-3.5 backdrop-blur-xl"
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
