"use client";

import { Braces, FileCheck2, FileText, GitCompareArrows, Quote, Undo2, X } from "lucide-react";
import { useMemo, useRef, type ComponentProps, type ReactNode, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { formatBrief } from "@/lib/composer/brief";
import { briefMarkdown, jsonReceipt } from "@/lib/composer/exports";
import { lengthNote } from "@/lib/composer/length";
import { fingerprint } from "@/lib/composer/proof-report";
import { formatQuestions, PRIORITIES, PRIORITY_LABEL, type QuestionFormat, type QuestionTone } from "@/lib/composer/questions";
import type { DimensionId } from "@/lib/dimensions";
import { cn } from "@/lib/utils";
import { scopeClarity } from "@/lib/workspace/clarity";
import { briefDocument, briefRows, checklistRows, questionRows, type WorkspaceState } from "@/lib/workspace/state";
import { briefCitations, readiness, type Citation } from "@/lib/workspace/readiness";
import { dispatch } from "@/lib/workspace/store";
import { AddRow } from "./add-row";
import { ClarityRing } from "./clarity-ring";
import { CopyButton } from "./copy-button";
import { EditableText } from "./editable-text";
import { MessagePreview } from "./message-preview";
import { Pane } from "./pane";
import { Segmented } from "./segmented";
import { AddedByYou, ToBeConfirmedBadge } from "./status-badge";

const FORMATS: ReadonlyArray<{ id: QuestionFormat; content: string }> = [
  { id: "email", content: "Email" },
  { id: "chat", content: "Chat" },
];
const TONE_OPTIONS: ReadonlyArray<{ id: QuestionTone; content: string }> = [
  { id: "concise", content: "Concise" },
  { id: "warm", content: "Warm" },
  { id: "direct", content: "Direct Agency" },
];

export function BriefPane({ state, fresh, highlighted, getReport, onCompare, onJump, onHover, onSelect }: {
  state: WorkspaceState;
  fresh: boolean;
  highlighted: string | null;
  getReport: () => Promise<string>;
  onCompare: () => void;
  onJump: (id: DimensionId) => void;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  const brief = useMemo(() => briefRows(state), [state]);
  const checklist = useMemo(() => checklistRows(state), [state]);
  const questions = useMemo(() => questionRows(state), [state]);
  const picked = useMemo(() => questions.filter((q) => q.included), [questions]);
  const message = formatQuestions(picked, state.format, state.tone);
  const preview = useRef<HTMLDivElement>(null);
  const questionList = useRef<HTMLElement>(null);
  const cited = useMemo(() => briefCitations(state), [state]);
  const verdict = useMemo(() => readiness(state), [state]);
  const clarity = useMemo(() => scopeClarity(state), [state]);

  const changeFormat = (format: QuestionFormat) => {
    dispatch({ type: "format", format });
    // The switch sits in the fixed footer, so bring what it changes into view.
    requestAnimationFrame(() => bring(preview, "nearest"));
  };

  return (
    <Pane
      paper
      fresh={fresh}
      title="Draft brief & client reply"
      actions={
        <Button variant="outline" onClick={onCompare} aria-label="Generic AI Diff: see what generic AI would invent" className="h-8 bg-background/60 max-lg:h-10 dark:bg-background/60">
          <GitCompareArrows aria-hidden />
          Generic AI Diff
        </Button>
      }
      toolbar={
        <div data-ready={verdict.ready} className="flex min-h-8 flex-wrap items-center gap-x-1">
          <ClarityRing clarity={clarity} onJump={onJump} />
          {/* The count beside it already says what is open, so only the good news needs words. */}
          <p role="status" className="text-body">{verdict.ready && "Ready to price"}</p>
          {verdict.questions > 0 && (
            <Button variant="ghost" onClick={() => bring(questionList, "start")} className="-mr-2 ml-auto h-8 px-2 text-primary max-lg:h-10">
              See the questions
            </Button>
          )}
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 max-sm:gap-1">
          <CopyButton label="Copy Brief" variant="outline" getText={() => formatBrief(briefDocument(state))} />
          <div className="flex items-center gap-2 max-sm:gap-1">
            <Segmented name="question-format" label="Question format" options={FORMATS} value={state.format} onChange={changeFormat} />
            <CopyButton label="Copy Questions" getText={() => message} disabled={!message} />
          </div>
        </div>
      }
    >
      <p className="mb-3 leading-relaxed text-muted-foreground">
        Only what the message proves. A quote mark shows the words behind a line. Select any line to edit it.
      </p>
      <dl>
        {brief.map((row) => (
          <div key={row.id} className="grid grid-cols-[8.5rem_minmax(0,1fr)_auto] items-start gap-x-1 border-b py-1 last:border-b-0 max-sm:grid-cols-[minmax(0,1fr)_auto] lg:max-xl:grid-cols-[minmax(0,1fr)_auto]">
            <dt className="py-1.5 text-muted-foreground max-sm:col-span-2 max-sm:pb-0 lg:max-xl:col-span-2 lg:max-xl:pb-0">{row.label}</dt>
            <dd className="flex min-w-0 flex-col max-sm:-ml-2 lg:max-xl:-ml-2">
              <EditableText
                name={row.label}
                value={row.text}
                startWith={row.unresolved ? "" : row.text}
                multiline
                onSave={(text) => dispatch({ type: "editBrief", id: row.id, text })}
                className="w-full"
              >
                {row.unresolved ? <ToBeConfirmedBadge /> : row.text}
              </EditableText>
              {row.byUser && <div className="px-2 pb-1"><AddedByYou /></div>}
            </dd>
            {cited[row.id].length > 0 && (
              <dd className="flex flex-wrap justify-end">
                {cited[row.id].map((c) => (
                  <CitationLink key={c.itemId} citation={c} active={highlighted === c.itemId} onHover={onHover} onSelect={onSelect} />
                ))}
              </dd>
            )}
          </div>
        ))}
      </dl>

      <Section title="Deliverables checklist" onUndo={state.checklist.removed.length > 0 ? () => dispatch({ type: "undoRemoveCheck" }) : undefined}>
        {checklist.length === 0 && <div className="py-1.5"><ToBeConfirmedBadge /></div>}
        <ul>
          {checklist.map((row) => (
            <li key={row.id} className="flex items-start gap-2 py-0.5">
              <Checkbox
                checked={row.done}
                onCheckedChange={() => dispatch({ type: "toggleCheck", id: row.id })}
                aria-label={`Done: ${row.text}`}
                className="mt-2 max-lg:mt-3.5"
              />
              <ListRow
                name={`checklist item: ${row.text}`}
                text={row.text}
                byUser={row.byUser}
                struck={row.done}
                onSave={(text) => dispatch({ type: "editCheck", id: row.id, text })}
                onRemove={() => dispatch({ type: "removeCheck", id: row.id })}
              />
            </li>
          ))}
        </ul>
        <AddRow label="Add a deliverable" onAdd={(text) => dispatch({ type: "addCheck", text })} />
      </Section>

      <Section title="Questions for the client" sectionRef={questionList} onUndo={state.questions.removed.length > 0 ? () => dispatch({ type: "undoRemoveQuestion" }) : undefined}>
        {PRIORITIES.map((priority) => (
          <div key={priority} className="mb-4 last:mb-0">
            <h4 className="font-medium text-primary">{PRIORITY_LABEL[priority]}</h4>
            <ul>
              {questions.filter((q) => q.priority === priority).map((q) => (
                <li key={q.id} className={cn("flex items-start gap-1 py-0.5 transition-opacity", !q.included && "opacity-65")}>
                  <Checkbox
                    checked={q.included}
                    onCheckedChange={() => dispatch({ type: "toggleQuestion", id: q.id })}
                    aria-label={`Include in the message: ${q.text}`}
                    className="mt-2 mr-1 max-lg:mt-3.5"
                  />
                  <ListRow
                    name={`question: ${q.text}`}
                    text={q.text}
                    byUser={q.byUser}
                    onSave={(text) => dispatch({ type: "editQuestion", id: q.id, text })}
                    onRemove={() => dispatch({ type: "removeQuestion", id: q.id })}
                  />
                </li>
              ))}
            </ul>
            <AddRow label={`Add a ${PRIORITY_LABEL[priority].split(" ").pop()!.toLowerCase()} question`} onAdd={(text) => dispatch({ type: "addQuestion", priority, text })} />
          </div>
        ))}
        <div ref={preview} className="mt-5 scroll-my-4">
          <h4 className="mb-2 font-medium text-foreground">
            What the client will get
            {picked.length < questions.length && (
              <span className="font-normal text-body tabular-nums"> ({picked.length} of {questions.length} questions)</span>
            )}
          </h4>
          <Segmented name="question-tone" label="Tone of the message" options={TONE_OPTIONS} value={state.tone} onChange={(tone) => dispatch({ type: "tone", tone })} className="mb-3" />
          <MessagePreview questions={picked} format={state.format} tone={state.tone} />
          {message && <p data-length className="mt-2 text-[0.8125rem] text-body">{lengthNote(message)}</p>}
        </div>
      </Section>

      <section className="mt-8 border-t pt-4">
        <h3 className="mb-3 text-base font-semibold">Export</h3>
        <div className="space-y-3">
          <Export label="Copy as Markdown" icon={FileText} getText={() => briefMarkdown(state)}>
            The brief, its open points, quotes and questions, for a document or a ticket.
          </Export>
          <Export label="Copy JSON Receipt" icon={Braces} getText={async () => jsonReceipt(state, await fingerprint(state))}>
            The same for software, with the position of each quote.
          </Export>
          <Export label="Copy Proof Report" icon={FileCheck2} getText={getReport}>
            How each quote was checked, for someone who was not there.
          </Export>
        </div>
      </section>
    </Pane>
  );
}

function bring(target: RefObject<HTMLElement | null>, block: ScrollLogicalPosition) {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.current?.scrollIntoView({ block, behavior: calm ? "auto" : "smooth" });
}

function Export({ children, ...button }: Pick<ComponentProps<typeof CopyButton>, "label" | "icon" | "getText"> & { children: ReactNode }) {
  return (
    <div className="grid items-center gap-x-4 gap-y-1.5 sm:grid-cols-[12rem_minmax(0,1fr)] lg:max-xl:grid-cols-1 [&_button]:w-full max-sm:[&_button]:w-fit max-sm:[&_button]:px-3">
      <CopyButton {...button} variant="outline" />
      <p className="leading-snug text-body">{children}</p>
    </div>
  );
}

/** The characters that prove a line. Pointing at it lights the client's words. */
function CitationLink({ citation: { itemId, from, to }, active, onHover, onSelect }: {
  citation: Citation;
  active: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      data-citation={itemId}
      aria-label={`Proof: characters ${from} to ${to}. Show in the original message`}
      onClick={() => onSelect(itemId)}
      onFocus={() => onHover(itemId)}
      onBlur={() => onHover(null)}
      onPointerEnter={(e) => e.pointerType === "mouse" && onHover(itemId)}
      onPointerLeave={(e) => e.pointerType === "mouse" && onHover(null)}
      title={`Characters ${from} to ${to}`}
      className={cn("grid h-8 w-7 place-items-center rounded-md transition-colors hover:bg-selected hover:text-primary max-lg:h-10 max-lg:w-9", active ? "bg-selected text-primary" : "text-confirmed")}
    >
      <Quote aria-hidden className="size-3.5" />
    </button>
  );
}

function Section({ title, sectionRef, onUndo, children }: {
  title: string;
  sectionRef?: RefObject<HTMLElement | null>;
  /** Brings back the last removed entry. Left out when nothing was removed. */
  onUndo?: () => void;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <section ref={sectionRef} className="mt-6 max-lg:scroll-mt-16">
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

function ListRow({ name, text, byUser, struck, onSave, onRemove }: {
  name: string;
  text: string;
  byUser: boolean;
  struck?: boolean;
  onSave: (text: string) => void;
  onRemove: () => void;
}) {
  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col">
        <EditableText name={name} value={text} onSave={onSave} className={cn("w-full", struck && "text-muted-foreground line-through")} />
        {byUser && <div className="px-2 pb-1"><AddedByYou /></div>}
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
        className="text-muted-foreground max-lg:size-11"
      >
        <X aria-hidden />
      </Button>
    </>
  );
}
