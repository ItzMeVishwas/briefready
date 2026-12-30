"use client";

import { Mail, Share2 } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { lengthNote } from "@/lib/composer/length";
import { mailtoLink } from "@/lib/composer/mailto";
import { formatQuestions, PRIORITIES, PRIORITY_LABEL, type QuestionFormat, type QuestionTone } from "@/lib/composer/questions";
import { cn } from "@/lib/utils";
import { questionItems } from "@/lib/workspace/question-items";
import { effectiveItems, questionRows, type WorkspaceState } from "@/lib/workspace/state";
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
  const message = formatQuestions(picked, state.format, state.tone);
  const mail = state.format === "email" ? mailtoLink(picked, state.tone) : null;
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
        <section aria-labelledby="preview-title" className="min-w-0 self-start @2xl:sticky @2xl:top-0">
          <h3 id="preview-title" className="mb-2 flex min-h-8 items-center gap-1.5 text-base font-semibold">
            What the client will get
            {picked.length < questions.length && (
              <span className="text-sm font-normal text-body tabular-nums">({picked.length} of {questions.length} questions)</span>
            )}
          </h3>
          <MessagePreview questions={picked} format={state.format} tone={state.tone} />
          {message && <p data-length className="mt-2 text-[0.8125rem] text-body">{lengthNote(message)}</p>}
        </section>
      </div>
    </Pane>
  );
}
