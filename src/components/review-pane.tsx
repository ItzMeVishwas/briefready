"use client";

import { Ban, ChevronDown, ShieldX, Undo2, Unplug } from "lucide-react";
import { useRef, useState, type FormEvent, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { DIMENSIONS } from "@/lib/dimensions";
import { RULES_ONLY_ENGINE } from "@/lib/fallback/rulesOnly";
import type { Status } from "@/lib/schema";
import { cn } from "@/lib/utils";
import type { EffectiveItem } from "@/lib/workspace/state";
import { dispatch } from "@/lib/workspace/store";
import { Pane } from "./pane";
import { AddedByYou, badgeClass, statusClass, StatusIcon } from "./status-badge";

interface Props {
  items: EffectiveItem[];
  engine: string;
  highlighted: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}

export function ReviewPane({ items, engine, highlighted, onHover, onSelect }: Props) {
  return (
    <Pane title="Review" bodyClassName="py-1">
      {engine === RULES_ONLY_ENGINE && (
        <p role="status" className="my-3 flex gap-2 rounded-lg border border-unclear-border bg-unclear-surface p-3 leading-relaxed text-unclear">
          <Unplug aria-hidden className="mt-0.5 size-4 shrink-0" />
          The AI models could not be reached, so built-in rules made this review. Every quote is still checked, but some
          details may be missed.
        </p>
      )}
      {DIMENSIONS.map((d) => (
        <section key={d.id} aria-labelledby={`dim-${d.id}`} className="border-b py-3 last:border-b-0">
          <h3 id={`dim-${d.id}`} className="mb-1 font-semibold">{d.label}</h3>
          <ul>
            {items.filter((i) => i.dimension === d.id).map((item) => (
              <ReviewRow
                key={item.id}
                item={item}
                dimension={d.label}
                active={highlighted === item.id}
                onHover={onHover}
                onSelect={onSelect}
              />
            ))}
          </ul>
        </section>
      ))}
    </Pane>
  );
}

function ReviewRow({ item, dimension, active, onHover, onSelect }: {
  item: EffectiveItem;
  dimension: string;
  active: boolean;
  onHover: Props["onHover"];
  onSelect: Props["onSelect"];
}) {
  /** Set while the user types what the client confirmed, for items the message never mentioned. */
  const [writing, setWriting] = useState<Status | null>(null);
  const detailInput = useRef<HTMLInputElement>(null);

  const choose = (status: Status, excluded?: boolean) => {
    if (status !== "Missing" && !item.label && !item.sourceQuote) setWriting(status);
    else dispatch({ type: "override", id: item.id, status, excluded });
  };

  return (
    <li
      data-review-item={item.id}
      onMouseEnter={() => item.span && onHover(item.id)}
      onMouseLeave={() => onHover(null)}
      className={cn("-mx-2 rounded-lg px-2 py-1.5 transition-colors", active && "bg-recessed ring-1 ring-select")}
    >
      <div className="flex items-start justify-between gap-3">
        {item.sourceQuote ? (
          <button
            type="button"
            data-quote
            onClick={() => onSelect(item.id)}
            onFocus={() => onHover(item.id)}
            onBlur={() => onHover(null)}
            aria-label={`${item.sourceQuote}. Show in the original message`}
            className="min-w-0 rounded-md border border-input bg-background px-2 py-0.5 text-left font-client text-base leading-snug break-words text-foreground transition-colors hover:border-primary"
          >
            “{item.sourceQuote}”
          </button>
        ) : (
          <p className={cn("min-w-0 py-1 break-words", item.label ? "text-foreground" : "text-muted-foreground")}>
            {item.label ?? (item.blockedClaim ? "No proof in the message" : "Not in the message")}
          </p>
        )}
        <StatusMenu item={item} dimension={dimension} onChoose={choose} focusOnClose={detailInput} />
      </div>

      {(item.byUser || item.exclusionFlag || item.blockedClaim || (item.reason && item.span)) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-muted-foreground">
          {item.byUser && <AddedByYou />}
          {item.exclusionFlag && (
            <span className={cn(badgeClass, statusClass("Unclear"))}>
              <Ban aria-hidden className="size-3.5" />
              Exclusion flag
            </span>
          )}
          {item.blockedClaim && (
            <span className={cn(badgeClass, statusClass("Missing"), "max-w-full whitespace-normal")}>
              <ShieldX aria-hidden className="size-3.5 shrink-0" />
              <span className="min-w-0 break-words">AI claim blocked: {item.blockedClaim}</span>
            </span>
          )}
          {item.reason && <span className="basis-full leading-snug">{item.reason}</span>}
        </div>
      )}

      {writing && (
        <WriteDetail
          inputRef={detailInput}
          dimension={dimension}
          onCancel={() => setWriting(null)}
          onSave={(label) => {
            dispatch({ type: "override", id: item.id, status: writing, label });
            setWriting(null);
          }}
        />
      )}
    </li>
  );
}

function StatusMenu({ item, dimension, onChoose, focusOnClose }: {
  item: EffectiveItem;
  dimension: string;
  onChoose: (status: Status, excluded?: boolean) => void;
  /** Receives focus when the menu closes, if it is on screen. Otherwise the badge does. */
  focusOnClose: RefObject<HTMLInputElement | null>;
}) {
  const flagged = item.exclusionFlag;
  const options: Array<{ status: Status; text: string; excluded?: boolean }> = [
    ...(flagged
      ? ([
          { status: "Confirmed", text: "Confirmed: leave it out", excluded: true },
          { status: "Confirmed", text: "Confirmed: include it", excluded: false },
        ] as const)
      : ([{ status: "Confirmed", text: "Confirmed" }] as const)),
    { status: "Unclear", text: "Unclear" },
    { status: "Missing", text: "Missing" },
  ];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Status of ${item.label ?? dimension}: ${item.status}. Change status`}
        className={cn(badgeClass, statusClass(item.status), "min-h-7 max-lg:min-h-9 max-lg:px-2")}
      >
        <StatusIcon status={item.status} />
        {item.status}
        <ChevronDown aria-hidden className="size-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-auto min-w-44"
        onCloseAutoFocus={(e) => {
          if (!focusOnClose.current) return;
          e.preventDefault();
          focusOnClose.current.focus();
        }}
      >
        {options.map((o) => (
          <DropdownMenuItem key={o.text} onSelect={() => onChoose(o.status, o.excluded)} className="min-h-8 px-2">
            <StatusIcon status={o.status} />
            {o.text}
          </DropdownMenuItem>
        ))}
        {item.byUser && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => dispatch({ type: "undoOverride", id: item.id })} className="min-h-8 px-2">
              <Undo2 aria-hidden />
              Undo your change
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function WriteDetail({ inputRef, dimension, onSave, onCancel }: {
  inputRef: RefObject<HTMLInputElement | null>;
  dimension: string;
  onSave: (label: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim()) onSave(text);
  };
  return (
    <form
      onSubmit={submit}
      onKeyDown={(e) => e.key === "Escape" && onCancel()}
      className="mt-2 flex flex-wrap gap-2"
    >
      <Input
        ref={inputRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={`What did the client say about ${dimension}?`}
        placeholder="What did the client say?"
        className="h-9 min-w-40 flex-1"
      />
      <Button type="submit" className="h-9 px-3" disabled={!text.trim()}>Save</Button>
      <Button type="button" variant="ghost" className="h-9 px-3" onClick={onCancel}>Cancel</Button>
    </form>
  );
}
