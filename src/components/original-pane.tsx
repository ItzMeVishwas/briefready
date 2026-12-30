"use client";

import { Check, PanelLeftClose, PencilLine, ScanEye, X } from "lucide-react";
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { maskPII, type Replacement } from "@/lib/pii/masker";
import { impactOf } from "@/lib/scanner/ambiguity";
import type { Span, VagueTerm } from "@/lib/schema";
import { cn } from "@/lib/utils";
import { characterMatch, citedShare, segmentKind, segmentText, type Segment, type SegmentKind } from "@/lib/workspace/segments";
import type { Clarity } from "@/lib/workspace/clarity";
import type { EffectiveItem } from "@/lib/workspace/state";
import { gateTrace } from "@/lib/workspace/trace";
import type { DimensionId } from "@/lib/dimensions";
import { SelectionBar } from "./add-words";
import { Pane } from "./pane";
import { PiiText, PiiValue } from "./pii-value";
import { Pipeline, type PipelineProgress } from "./pipeline";
import { ScopeStack } from "./scope-stack";
import { badgeClass, statusClass, StatusIcon } from "./status-badge";

export const MESSAGE_TITLE = "Original message";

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
  clarity: Clarity;
  onXray: (on: boolean) => void;
  onEdit: () => void;
  /** Gives the work the whole width. */
  onHide: () => void;
  onHover: (id: string | null) => void;
  /** Select an item. `move` also takes the user to it in the review. */
  onSelect: (id: string, move: boolean) => void;
  /** Files words the user selected in the message. */
  onAdd: (dimension: DimensionId, span: Span) => void;
  /** Takes the user to one part of the review. */
  onJump: (dimension: DimensionId) => void;
}

/** A short message is set large, because it is the evidence everything else points at. */
const messageClass = (text: string) =>
  cn(
    "max-w-[60ch] font-client leading-[1.75] break-words whitespace-pre-wrap text-foreground",
    text.length < 200 ? "text-[1.75rem] leading-[1.6] max-xl:text-[1.375rem] short:text-2xl" : text.length < 400 ? "text-[1.375rem] max-lg:text-xl" : "text-lg",
  );

export const MARK_CLASS: Record<SegmentKind, string> = {
  confirmed: "evidence-confirmed",
  unclear: "evidence-unclear",
  vague: "evidence-vague",
  excluded: "evidence-excluded",
};

export function OriginalPane({ text, items, vagueTerms, details, piiOn, xray, fresh, highlighted, clarity, onXray, onEdit, onHide, onHover, onSelect, onAdd, onJump }: Props) {
  const segments = useMemo(() => segmentText(text, items, vagueTerms, details), [text, items, vagueTerms, details]);
  const active = items.find((i) => i.id === highlighted);
  const match = active ? characterMatch(text, active) : null;
  const trace = active && gateTrace(text, active, vagueTerms);
  const marks = segments.filter(segmentKind);
  const area = useRef<HTMLParagraphElement>(null);

  return (
    <Pane
      title={MESSAGE_TITLE}
      snug
      actions={
        <>
          <Button
            variant="ghost"
            aria-pressed={xray}
            onClick={() => onXray(!xray)}
            title="Dim every word that no review item quotes"
            className="h-8 px-2 text-body aria-pressed:bg-selected aria-pressed:text-foreground max-lg:h-10 dark:aria-pressed:bg-selected"
          >
            <ScanEye aria-hidden className={cn(xray && "text-primary")} />
            X-Ray
          </Button>
          <Button variant="ghost" data-edit onClick={onEdit} aria-label="Change Message" className="h-8 px-2 text-body max-lg:h-10">
            <PencilLine aria-hidden />
            Change
          </Button>
          <Button variant="ghost" size="icon" data-hide onClick={onHide} aria-label="Hide the message" title="Hide the message" className="-mr-2 text-body max-lg:hidden">
            <PanelLeftClose aria-hidden />
          </Button>
        </>
      }
      rule={<EvidenceMap segments={segments} length={text.length} highlighted={highlighted} />}
      footer={
        // Tall enough for three checks, so the message above keeps its height while phrases are pointed at.
        <div className="min-h-[4.75rem] pt-1 text-body">
          {!match ? (
            <p>Click a marked phrase to see its checks. Select any other words to add them to the review.</p>
          ) : trace ? (
            <ul data-readout className="space-y-1.5">
              {trace.checks.map(({ text: words, ok }) => (
                <li key={words} className="flex items-start gap-2 leading-snug text-foreground">
                  {ok ? <Check aria-hidden className="mt-px size-4 shrink-0 text-confirmed" /> : <X aria-hidden className="mt-px size-4 shrink-0 text-missing" />}
                  <span>{words}{" "}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p data-readout className="text-foreground">
              Characters {match.from} to {match.to}: {match.matched} of {match.length} match
            </p>
          )}
        </div>
      }
      after={<ScopeStack clarity={clarity} current={active?.dimension ?? null} fresh={fresh} onJump={onJump} />}
    >
      <SelectionBar text={text} details={details} area={area} onAdd={onAdd} />
      <p ref={area} data-xray={xray || undefined} className={messageClass(text)}>
        {segments.map((segment) => {
          const words = segment.pii ? <PiiValue detail={segment.pii} hidden={piiOn} /> : segment.text;
          const kind = segmentKind(segment);
          return kind === null ? (
            <span key={segment.start} data-at={segment.start} data-whole={segment.pii ? segment.text.length : undefined} className="filler">{words}</span>
          ) : (
            <Mark
              key={segment.start}
              segment={segment}
              kind={kind}
              words={words}
              impact={segment.vague && impactOf(segment.vague, vagueTerms)}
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

/** The line under the heading is the whole message, with every cited phrase at its true position and width. */
function EvidenceMap({ segments, length, highlighted }: { segments: Segment[]; length: number; highlighted: string | null }) {
  const share = citedShare(segments);
  return (
    <div role="img" aria-label={`Evidence map: ${share}% of the message is quoted in the review`} title={`${share}% of the message is quoted in the review`} className="relative mx-4 h-1 shrink-0 max-lg:mx-1 overflow-hidden rounded-full bg-border">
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
  );
}

/** The message while it is being checked, exactly as it was sent. */
export function ScanningPane({ text, names, piiOn, done }: { text: string; names: string[]; piiOn: boolean; done: PipelineProgress }) {
  const details = useMemo(() => maskPII(text, names).replacements, [text, names]);
  return (
    <Pane title={MESSAGE_TITLE} bodyClassName="max-lg:min-h-72">
      <div className="relative overflow-hidden pb-3">
        <p className={cn(messageClass(text), "text-body")}>
          <PiiText text={text} span={[0, text.length]} details={details} hidden={piiOn} />
        </p>
        <div aria-hidden className="scanline" />
      </div>
      <Pipeline done={done} piiOn={piiOn} className="mt-6" />
    </Pane>
  );
}

function Mark({ segment, kind, words, impact, hidden, order, active, onHover, onSelect }: {
  segment: Segment;
  kind: SegmentKind;
  words: ReactNode;
  /** What a vague term costs, in two words. */
  impact: string | null;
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
      data-at={segment.start}
      data-whole={segment.pii ? segment.text.length : undefined}
      data-items={items.map((i) => i.id).join(" ")}
      aria-label={`${spoken}, ${state}${vague ? `. ${impact}. ${vague.risk}` : ""}`}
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
        className="w-80 max-w-[calc(100vw-2rem)] gap-2 border border-unclear-border bg-popover p-3.5"
      >
        <p className="flex flex-wrap items-center gap-1.5 font-semibold text-unclear">
          <StatusIcon status="Unclear" className="size-4" />
          Vagueness Risk
          <span data-impact className={cn(badgeClass, statusClass("Unclear"), "ml-auto")}>{impact}</span>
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
