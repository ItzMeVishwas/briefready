"use client";

import { GitCompareArrows, X } from "lucide-react";
import { useMemo, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { formatBrief } from "@/lib/composer/brief";
import { formatQuestions, PRIORITIES, PRIORITY_LABEL, type QuestionFormat } from "@/lib/composer/questions";
import { cn } from "@/lib/utils";
import { briefDocument, briefRows, checklistRows, questionRows, type WorkspaceState } from "@/lib/workspace/state";
import { dispatch } from "@/lib/workspace/store";
import { AddRow } from "./add-row";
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

export function BriefPane({ state, onCompare }: { state: WorkspaceState; onCompare: () => void }) {
  const brief = useMemo(() => briefRows(state), [state]);
  const checklist = useMemo(() => checklistRows(state), [state]);
  const questions = useMemo(() => questionRows(state), [state]);
  const picked = useMemo(() => questions.filter((q) => q.included), [questions]);
  const message = formatQuestions(picked, state.format);
  const preview = useRef<HTMLDivElement>(null);

  const changeFormat = (format: QuestionFormat) => {
    dispatch({ type: "format", format });
    // The switch sits in the fixed footer, so bring what it changes into view.
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => preview.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" }));
  };

  return (
    <Pane
      title="Draft brief"
      actions={
        <Button variant="outline" onClick={onCompare} className="h-8 bg-background/60 max-lg:h-10 dark:bg-background/60">
          <GitCompareArrows aria-hidden className="text-missing" />
          See What Generic AI Would Invent
        </Button>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 max-sm:gap-1.5">
          <CopyButton label="Copy Brief" getText={() => formatBrief(briefDocument(state))} />
          <div className="flex items-center gap-2 max-sm:gap-1.5">
            <Segmented name="question-format" label="Question format" options={FORMATS} value={state.format} onChange={changeFormat} />
            <CopyButton label="Copy Questions" getText={() => message} disabled={!message} />
          </div>
        </div>
      }
    >
      <p className="mb-3 leading-relaxed text-muted-foreground">
        Only confirmed facts appear here. Select any line to edit it.
      </p>
      <dl>
        {brief.map((row) => (
          <div key={row.id} className="grid grid-cols-[8.5rem_1fr] items-start gap-x-2 border-b py-1 last:border-b-0 max-sm:grid-cols-1">
            <dt className="py-1.5 text-muted-foreground max-sm:pb-0">{row.label}</dt>
            <dd className="flex min-w-0 flex-col">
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
          </div>
        ))}
      </dl>

      <Section title="Deliverables checklist">
        {checklist.length === 0 && <div className="py-1.5"><ToBeConfirmedBadge /></div>}
        <ul>
          {checklist.map((row) => (
            <li key={row.id} className="flex items-start gap-2 py-0.5">
              <Checkbox
                checked={row.done}
                onCheckedChange={() => dispatch({ type: "toggleCheck", id: row.id })}
                aria-label={`Done: ${row.text}`}
                className="mt-2"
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

      <Section title="Questions for the client">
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
                    className="mt-2 mr-1"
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
            What the client will get{" "}
            <span className="font-normal text-body tabular-nums">({picked.length} of {questions.length} questions)</span>
          </h4>
          <MessagePreview questions={picked} format={state.format} />
        </div>
      </Section>
    </Pane>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="mb-2 text-[0.9375rem] font-semibold">{title}</h3>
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
      <Button variant="ghost" size="icon" aria-label={`Remove ${name}`} onClick={onRemove} className="text-muted-foreground">
        <X aria-hidden />
      </Button>
    </>
  );
}
