"use client";

import { ChevronRight, X } from "lucide-react";
import { useMemo, type ReactNode } from "react";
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
import { Pane } from "./pane";
import { AddedByYou, ToBeConfirmedBadge } from "./status-badge";

const FORMATS: Array<{ id: QuestionFormat; label: string }> = [
  { id: "email", label: "Email" },
  { id: "chat", label: "Chat" },
];

export function BriefPane({ state }: { state: WorkspaceState }) {
  const brief = useMemo(() => briefRows(state), [state]);
  const checklist = useMemo(() => checklistRows(state), [state]);
  const questions = useMemo(() => questionRows(state), [state]);
  const message = formatQuestions(questions, state.format);

  return (
    <Pane
      title="Draft brief"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CopyButton label="Copy Brief" getText={() => formatBrief(briefDocument(state))} />
          <div className="flex items-center gap-2">
            <div role="radiogroup" aria-label="Question format" className="flex rounded-lg border border-input p-0.5">
              {FORMATS.map((f) => (
                <label key={f.id} className="cursor-pointer">
                  <input
                    type="radio"
                    name="question-format"
                    value={f.id}
                    checked={state.format === f.id}
                    onChange={() => dispatch({ type: "format", format: f.id })}
                    className="peer sr-only"
                  />
                  <span className="flex h-7 items-center rounded-md px-2.5 text-body transition-colors max-sm:px-2 peer-checked:bg-accent peer-checked:font-semibold peer-checked:text-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-ring max-lg:h-9">
                    {f.label}
                  </span>
                </label>
              ))}
            </div>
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
                <li key={q.id} className="-ml-2 flex items-start gap-2 py-0.5">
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
        {message && (
          <details className="group mt-4">
            <summary className="flex w-fit list-none items-center gap-1 rounded-sm py-1 text-primary">
              <ChevronRight aria-hidden className="size-4 transition-transform group-open:rotate-90" />
              Preview {state.format === "email" ? "email" : "chat message"}
            </summary>
            <p className="mt-2 rounded-lg bg-recessed p-3 leading-relaxed break-words whitespace-pre-wrap text-foreground">{message}</p>
          </details>
        )}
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
