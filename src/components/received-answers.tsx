"use client";

import { Check, CircleCheck, CircleHelp, Link2Off } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { Reply } from "@/lib/answers/link";
import { placeAnswers, type PlacedAnswer } from "@/lib/answers/receive";
import { DIMENSIONS, type DimensionId } from "@/lib/dimensions";
import { cn } from "@/lib/utils";
import type { SavedAnswer, WorkspaceState } from "@/lib/workspace/state";
import { Overlay } from "./overlay";
import { AddTo } from "./add-words";

/** What a link brought back: the answers, or null when the link was damaged. */
export type Received = { reply: Reply | null };

/**
 * The client's answers, each one next to the question it belongs to and already judged. Nothing goes into the brief
 * before the user has seen it here, because a link can come from anyone.
 */
export function ReceivedAnswers({ received, state, matches, onAdd, onClose }: {
  received: Received | null;
  state: WorkspaceState;
  /** The review on screen is the one these answers belong to. */
  matches: boolean;
  onAdd: (answers: Array<Omit<SavedAnswer, "id">>) => void;
  onClose: () => void;
}) {
  const reply = received?.reply ?? null;
  return (
    <Overlay
      open={received !== null}
      onClose={onClose}
      placement="center"
      title={!reply ? "This link is damaged" : matches ? "Your client answered" : "These answers belong to another review"}
      description={
        !reply ? "The answers travel inside the link, and part of it is missing or changed. Ask your client to copy their answers again."
        : matches ? "Check each answer, then add them to the brief. A link cannot prove who typed it, so make sure it came from your client."
        : "The review they were asked from is not saved in this browser. Open this link on the device where you made it. You can still read the answers here."
      }
    >
      {!reply ? <Link2Off aria-hidden className="size-7 text-muted-foreground" /> : <Answers key={reply.ref} reply={reply} state={state} matches={matches} onAdd={onAdd} />}
    </Overlay>
  );
}

function Answers({ reply, state, matches, onAdd }: { reply: Reply; state: WorkspaceState; matches: boolean; onAdd: (answers: Array<Omit<SavedAnswer, "id">>) => void }) {
  const placed = useMemo(() => placeAnswers(matches ? state : { ...state, reviewed: null }, reply), [reply, state, matches]);
  const [left, setLeft] = useState<number[]>(() => placed.flatMap((p, i) => (p.added ? [i] : [])));
  const [parts, setParts] = useState<Record<number, DimensionId>>({});
  const picked = placed.flatMap((p, i) => (left.includes(i) ? [] : [{ ...p.answer, dimension: parts[i] ?? p.answer.dimension }]));
  const open = placed.filter((p, i) => !left.includes(i) && p.verdict.status === "Unclear").length;

  return (
    <>
      <ul className="-mt-2 divide-y">
        {placed.map((p, i) => (
          <Row
            key={i}
            placed={p}
            part={parts[i] ?? p.answer.dimension}
            picked={matches ? !left.includes(i) : null}
            onPick={() => setLeft(left.includes(i) ? left.filter((n) => n !== i) : [...left, i])}
            onPart={(id) => setParts({ ...parts, [i]: id })}
          />
        ))}
      </ul>
      {matches && (
        <div className="sticky -bottom-5 -mx-5 mt-2 -mb-5 flex flex-wrap items-center gap-3 rounded-b-lg border-t bg-card px-5 py-3">
          <Button data-add-answers onClick={() => onAdd(picked)} disabled={picked.length === 0} className="h-10 px-4 max-lg:h-11">
            <Check aria-hidden />
            Add {picked.length} {picked.length === 1 ? "Answer" : "Answers"} to the Brief
          </Button>
          <p className="text-body">{open > 0 ? `${open} still open. ${open === 1 ? "It comes" : "They come"} back as a more exact question.` : picked.length === 0 ? "Tick an answer to add it." : ""}</p>
        </div>
      )}
    </>
  );
}

function Row({ placed: { answer, known, thing, verdict, added }, part, picked, onPick, onPart }: {
  placed: PlacedAnswer;
  part: DimensionId;
  /** Null when there is nothing to add them to. */
  picked: boolean | null;
  onPick: () => void;
  onPart: (id: DimensionId) => void;
}) {
  const clear = verdict.status === "Confirmed";
  const Icon = clear ? CircleCheck : CircleHelp;
  const label = DIMENSIONS.find((d) => d.id === part)!.label;
  return (
    <li data-answer={answer.to} className={cn("flex items-start gap-3 py-3.5 transition-opacity", picked === false && "opacity-65")}>
      {picked !== null && <Checkbox checked={picked} onCheckedChange={onPick} aria-label={`Add this answer: ${answer.text}`} className="mt-1 max-lg:mt-1.5" />}
      <div className="min-w-0 flex-1">
        <p className="text-[0.8125rem] leading-snug text-muted-foreground">{answer.question}</p>
        <p className="mt-1 font-client text-lg leading-snug break-words whitespace-pre-line text-foreground">
          {thing && <>{`\u201c${thing}\u201d`}: </>}{answer.text}
        </p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem]">
          <span className={cn("flex items-center gap-1 font-medium", clear ? "text-confirmed" : "text-unclear")}><Icon aria-hidden className="size-3.5" />{verdict.status}</span>
          {known || picked === null ? <span className="text-body">{label}</span> : (
            <span className="flex items-center gap-2 text-body">
              This review did not ask this. It goes to {label}.
              <AddTo onChoose={onPart}>Change</AddTo>
            </span>
          )}
          {added && <span className="text-body">Already in the brief</span>}
          {verdict.reason && <span className="basis-full leading-snug text-body">{verdict.reason}</span>}
        </p>
      </div>
    </li>
  );
}
