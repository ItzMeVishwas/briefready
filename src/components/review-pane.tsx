"use client";

import { Ban, ChevronDown, Link2Off, ShieldAlert, ShieldX, Undo2, Unplug } from "lucide-react";
import { motion } from "motion/react";
import { useRef, useState, type FormEvent, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { DIMENSIONS, type DimensionId } from "@/lib/dimensions";
import { RULES_ONLY_ENGINE } from "@/lib/fallback/rulesOnly";
import type { Replacement } from "@/lib/pii/masker";
import { STATUSES, type Status } from "@/lib/schema";
import { cn } from "@/lib/utils";
import type { Clarity } from "@/lib/workspace/clarity";
import type { ProofState } from "@/lib/workspace/recheck";
import type { EffectiveItem } from "@/lib/workspace/state";
import { dispatch } from "@/lib/workspace/store";
import { ClarityRing } from "./clarity-ring";
import { Pane } from "./pane";
import { PiiText } from "./pii-value";
import { Segmented } from "./segmented";
import { AddedByYou, badgeClass, statusClass, StatusIcon } from "./status-badge";

export type StatusFilter = "all" | Status;

interface Props {
  text: string;
  items: EffectiveItem[];
  engine: string;
  clarity: Clarity;
  details: Replacement[];
  piiOn: boolean;
  /** What the live proof check found, by item, after the message was edited. */
  proof: Record<string, ProofState>;
  filter: StatusFilter;
  fresh: boolean;
  highlighted: string | null;
  onFilter: (filter: StatusFilter) => void;
  onAttack: () => void;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}

export function ReviewPane({
  text, items, engine, clarity, details, piiOn, proof, filter, fresh, highlighted, onFilter, onAttack, onHover, onSelect,
}: Props) {
  const list = useRef<HTMLDivElement>(null);
  const shown = filter === "all" ? items : items.filter((i) => i.status === filter);
  const filters = [
    { id: "all" as const, content: <>All {items.length}</> },
    ...STATUSES.map((status) => ({
      id: status,
      content: (
        <>
          <StatusIcon status={status} className="max-sm:hidden lg:max-xl:hidden" />
          {status} {items.filter((i) => i.status === status).length}
        </>
      ),
    })),
  ];
  const jump = (id: DimensionId) => {
    onFilter("all");
    requestAnimationFrame(() =>
      list.current?.querySelector(`[data-dimension="${id}"]`)?.scrollIntoView({
        block: "start",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      }),
    );
  };

  return (
    <Pane
      title="Review"
      bodyClassName="py-1"
      actions={
        <>
          <ClarityRing clarity={clarity} onJump={jump} />
          <AttackButton onClick={onAttack} />
        </>
      }
      toolbar={<Segmented name="status-filter" label="Show items by status" options={filters} value={filter} onChange={onFilter} className="w-full lg:max-xl:text-[0.8125rem] lg:max-xl:[&_label>span]:px-1" />}
    >
      {engine === RULES_ONLY_ENGINE && (
        <p role="status" className="my-3 flex gap-2 rounded-lg border border-unclear-border bg-unclear-surface p-3 leading-relaxed text-unclear">
          <Unplug aria-hidden className="mt-0.5 size-4 shrink-0" />
          The AI models could not be reached, so built-in rules made this review. Every quote is still checked, but some
          details may be missed.
        </p>
      )}
      <div ref={list}>
        {shown.length === 0 && <p className="py-4 text-body">No items are marked {filter}.</p>}
        {DIMENSIONS.map((d) => {
          const own = shown.filter((i) => i.dimension === d.id);
          if (own.length === 0) return null;
          return (
            <section key={d.id} data-dimension={d.id} aria-labelledby={`dim-${d.id}`} className="border-b py-3 last:border-b-0">
              <h3 id={`dim-${d.id}`} className="mb-1 font-semibold">{d.label}</h3>
              <ul>
                {own.map((item) => (
                  <ReviewRow
                    key={item.id}
                    item={item}
                    dimension={d.label}
                    text={text}
                    details={details}
                    piiOn={piiOn}
                    proof={proof[item.id] ?? "holds"}
                    order={fresh ? items.indexOf(item) : null}
                    active={highlighted === item.id}
                    onHover={onHover}
                    onSelect={onSelect}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Pane>
  );
}

export function AttackButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      variant="outline"
      onClick={onClick}
      className="h-8 border-missing-border bg-missing-surface/70 hover:border-missing hover:bg-missing-surface max-lg:h-10 dark:border-missing-border dark:bg-missing-surface/70 dark:hover:bg-missing-surface"
    >
      <ShieldAlert aria-hidden className="text-missing" />
      Try to Break the Gate
    </Button>
  );
}

const ACTIVE_RING: Record<Status, string> = {
  Confirmed: "ring-confirmed",
  Unclear: "ring-unclear",
  Missing: "ring-input",
};

function ReviewRow({ item, dimension, text, details, piiOn, proof, order, active, onHover, onSelect }: {
  item: EffectiveItem;
  dimension: string;
  text: string;
  details: Replacement[];
  piiOn: boolean;
  proof: ProofState;
  /** Position in the entrance sequence, or null to show at once. */
  order: number | null;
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
    <motion.li
      data-review-item={item.id}
      initial={order === null ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1], delay: Math.min((order ?? 0) * 0.035, 0.42) }}
      onMouseEnter={() => item.span && onHover(item.id)}
      onMouseLeave={() => onHover(null)}
      className={cn("-mx-2 rounded-lg px-2 py-1.5 transition-colors", active && ["bg-recessed ring-1", item.exclusionFlag ? "ring-missing" : ACTIVE_RING[item.status]])}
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
            “{item.span ? <PiiText text={text} span={item.span} details={details} hidden={piiOn} /> : item.sourceQuote}”
          </button>
        ) : (
          <p className={cn("min-w-0 py-1 break-words", item.label ? "text-foreground" : "text-muted-foreground")}>
            {item.label ?? (item.blockedClaim ? "No proof in the message" : "Not in the message")}
          </p>
        )}
        <StatusMenu item={item} dimension={dimension} onChoose={choose} focusOnClose={detailInput} />
      </div>

      {(proof !== "holds" || item.byUser || item.exclusionFlag || item.blockedClaim || (item.reason && item.span)) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-muted-foreground">
          {proof !== "holds" && (
            <span data-proof={proof} className={cn(badgeClass, statusClass("Missing"), "whitespace-normal")}>
              {proof === "lost" ? <Link2Off aria-hidden className="size-3.5 shrink-0" /> : <Ban aria-hidden className="size-3.5 shrink-0" />}
              {proof === "lost" ? "Proof gone: your edit removed these words" : "Your edit now reads as leaving this out"}
            </span>
          )}
          {item.byUser && <AddedByYou />}
          {item.exclusionFlag && (
            <span className={cn(badgeClass, statusClass("Missing"))}>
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
    </motion.li>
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
