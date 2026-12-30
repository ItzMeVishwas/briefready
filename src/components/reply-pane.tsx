"use client";

import { Mail, Plus, Share2 } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { suggestions } from "@/lib/composer/asked";
import { lengthNote } from "@/lib/composer/length";
import { mailtoLink } from "@/lib/composer/mailto";
import { formatQuestions, PRIORITIES, PRIORITY_LABEL, type QuestionFormat, type QuestionTone } from "@/lib/composer/questions";
import { cn } from "@/lib/utils";
import { questionItems } from "@/lib/workspace/question-items";
import { askedLines, askedRows, effectiveItems, questionRows, type WorkspaceState } from "@/lib/workspace/state";
import { dispatch } from "@/lib/workspace/store";
import { AddRow } from "./add-row";
import { CopyButton } from "./copy-button";
import { ListRow, ListSection } from "./list-section";
import { MessagePreview } from "./message-preview";
import { Pane } from "./pane";
import { Segmented } from "./segmented";

const FORMATS: ReadonlyArray<{ id: QuestionFormat; content: string }> = [
  { id: "email", content: "Email" },
  { id: "chat", content: "Chat" },
];
const TONE_OPTIONS: ReadonlyArray<{ id: QuestionTone; content: string }> = [
  { id: "concise", content: "Concise" },
  { id: "warm", content: "Warm" },
  { id: "direct", content: "Direct Agency" },
];

const never = () => () => {};
const canShare = () => typeof navigator.share === "function";

/** The questions on the left, and on the right the exact message the client will get. The user sends it. */
export function ReplyPane({ state, onHover }: { state: WorkspaceState; onHover: (id: string | null) => void }) {
  const items = useMemo(() => effectiveItems(state), [state]);
  const questions = useMemo(() => questionRows(state), [state]);
  const picked = useMemo(() => questions.filter((q) => q.included), [questions]);
  const asked = useMemo(() => askedRows(state), [state]);
  const answers = useMemo(() => askedLines(state), [state]);
  const forgotten = useMemo(() => suggestions(state.reviewed?.text ?? "", questions.map((q) => q.text)), [state.reviewed, questions]);
  const message = formatQuestions(picked, state.format, state.tone, answers);
  const mail = state.format === "email" ? mailtoLink(picked, state.tone, answers) : null;
  const shareable = useSyncExternalStore(never, canShare, () => false);

  return (
    <Pane
      work
      title="Reply to the client"
      toolbar={
        <>
          <Segmented name="question-format" label="Question format" options={FORMATS} value={state.format} onChange={(format) => dispatch({ type: "format", format })} />
          <Segmented quiet name="question-tone" label="Tone of the message" options={TONE_OPTIONS} value={state.tone} onChange={(tone) => dispatch({ type: "tone", tone })} />
        </>
      }
      footer={
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton label="Copy Questions" getText={() => message} disabled={!message} />
          {mail && (
            <Button asChild variant="outline" className="h-9 px-3 max-lg:h-11">
              <a href={mail} data-mail><Mail aria-hidden />Open in Email App</a>
            </Button>
          )}
          {shareable && !mail && message && (
            <Button
              variant="outline"
              // Closing the system's share sheet is a choice, not a failure.
              onClick={() => void navigator.share({ text: message }).catch(() => {})}
              className="h-9 px-3 max-lg:h-11"
            >
              <Share2 aria-hidden />Share
            </Button>
          )}
          <p className="ml-auto text-muted-foreground max-sm:hidden">Nothing is sent for you.</p>
        </div>
      }
      bodyClassName="@container"
    >
      <div className="grid gap-x-8 gap-y-8 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="min-w-0 space-y-8">
        {asked.length > 0 && (
          <ListSection title="They asked you">
            <ul data-asked>
              {asked.map((q) => {
                const words = state.reviewed!.text.slice(...q.span);
                return (
                  <li key={q.id} className={cn("flex items-start gap-2 py-1 transition-opacity", !q.included && "opacity-65")}>
                    <Checkbox
                      checked={q.included}
                      onCheckedChange={() => dispatch({ type: "toggleQuestion", id: q.id })}
                      aria-label={`Answer in the message: ${words}`}
                      className="mt-1 mr-1 max-lg:mt-1.5"
                    />
                    <p className="min-w-0 leading-relaxed">
                      <q className="font-client text-foreground">{words}</q>
                      <span className="block text-[0.8125rem] text-body">
                        {q.needsScope ? "The reply says you can answer once these points are settled." : "Write your answer where the message says [Your answer]."}
                      </span>
                    </p>
                  </li>
                );
              })}
            </ul>
          </ListSection>
        )}
        <ListSection title="Questions for the client" onUndo={state.questions.removed.length > 0 ? () => dispatch({ type: "undoRemoveQuestion" }) : undefined}>
          {PRIORITIES.map((priority) => (
            <div key={priority} className="mb-4 last:mb-0">
              <h4 className="font-medium text-primary">{PRIORITY_LABEL[priority]}</h4>
              <ul>
                {questions.filter((q) => q.priority === priority).map((q) => {
                  const about = questionItems(q.text, items);
                  return (
                    <li
                      key={q.id}
                      data-tether-row
                      data-asks={about.join(" ")}
                      onPointerEnter={(e) => e.pointerType === "mouse" && about[0] && onHover(about[0])}
                      onPointerLeave={(e) => e.pointerType === "mouse" && onHover(null)}
                      className={cn("group/row -mx-2 flex items-start gap-1 rounded-lg px-2 py-0.5 transition-opacity", !q.included && "opacity-65")}
                    >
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
                  );
                })}
              </ul>
              <AddRow label={`Add a ${PRIORITY_LABEL[priority].split(" ").pop()!.toLowerCase()} question`} onAdd={(text) => dispatch({ type: "addQuestion", priority, text })} />
            </div>
          ))}
        </ListSection>
        {forgotten.length > 0 && (
          <ListSection title="Often left out of a brief">
            <ul data-forgotten className="divide-y">
              {forgotten.map((s) => (
                <li key={s.id}>
                  <Button
                    variant="ghost"
                    onClick={() => dispatch({ type: "addQuestion", priority: s.priority, text: s.text })}
                    title={s.text}
                    className="-mx-2 h-auto w-[calc(100%+1rem)] justify-start gap-3 px-2 py-2 text-left font-normal whitespace-normal max-lg:min-h-11"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="font-medium text-foreground">{s.label}</span>
                      <span className="block text-[0.8125rem] text-body">{s.why}</span>
                      <span className="sr-only">Adds the question: {s.text}</span>
                    </span>
                    <Plus aria-hidden className="text-primary" />
                  </Button>
                </li>
              ))}
            </ul>
          </ListSection>
        )}
        </div>
        <section aria-labelledby="preview-title" className="min-w-0 self-start @2xl:sticky @2xl:top-0">
          <h3 id="preview-title" className="mb-2 flex min-h-8 items-center gap-1.5 text-base font-semibold">
            What the client will get
            {picked.length < questions.length && (
              <span className="text-sm font-normal text-body tabular-nums">({picked.length} of {questions.length} questions)</span>
            )}
          </h3>
          <MessagePreview questions={picked} format={state.format} tone={state.tone} askedBack={answers} />
          {message && <p data-length className="mt-2 text-[0.8125rem] text-body">{lengthNote(message)}</p>}
        </section>
      </div>
    </Pane>
  );
}
