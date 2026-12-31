"use client";

import { ArrowRight, BellRing, CircleCheck, Mail, Plus, Share2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { findReplyLink } from "@/lib/answers/link";
import { useAnswerLink } from "@/lib/client/answer-link";
import { useYourName } from "@/lib/client/your-name";
import { suggestions } from "@/lib/composer/asked";
import { lengthNote } from "@/lib/composer/length";
import { linkMail, mailtoLink } from "@/lib/composer/mailto";
import { formatQuestions, PRIORITIES, PRIORITY_LABEL, type QuestionFormat, type QuestionTone } from "@/lib/composer/questions";
import { reminder } from "@/lib/composer/reminder";
import { cn } from "@/lib/utils";
import { questionItems } from "@/lib/workspace/question-items";
import { askedLines, askedRows, effectiveItems, questionRows, type WorkspaceState } from "@/lib/workspace/state";
import { dispatch } from "@/lib/workspace/store";
import { AddRow } from "./add-row";
import { CopyButton } from "./copy-button";
import { ListRow, ListSection } from "./list-section";
import { MessagePreview } from "./message-preview";
import { TO_WORKSPACE } from "./page-gate";
import { Pane } from "./pane";
import { QrButton } from "./qr-code";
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
export function ReplyPane({ state, onHover, onReply, onBrief }: {
  state: WorkspaceState;
  onHover: (id: string | null) => void;
  /** Opens the answers a pasted message carries. */
  onReply: (packed: string) => void;
  onBrief: () => void;
}) {
  const items = useMemo(() => effectiveItems(state), [state]);
  const questions = useMemo(() => questionRows(state), [state]);
  const picked = useMemo(() => questions.filter((q) => q.included), [questions]);
  const asked = useMemo(() => askedRows(state), [state]);
  const answers = useMemo(() => askedLines(state), [state]);
  const forgotten = useMemo(() => suggestions(state.reviewed?.text ?? "", questions.map((q) => q.text)), [state.reviewed, questions]);
  const page = useAnswerLink(state);
  const link = state.withLink ? page : null;
  const name = useYourName();
  const message = formatQuestions(picked, state.format, state.tone, answers, link, name);
  const mail = state.format === "email" ? mailtoLink(picked, state.tone, answers, link, name) : null;
  const short = state.format === "email" && !mail && link ? linkMail(picked.length, link, name) : null;
  const shareable = useSyncExternalStore(never, canShare, () => false);

  return (
    <Pane
      work
      title="Reply to the client"
      toolbar={
        <>
          <Segmented name="question-format" label="Question format" options={FORMATS} value={state.format} onChange={(format) => dispatch({ type: "format", format })} />
          <Segmented quiet name="question-tone" label="Tone of the message" options={TONE_OPTIONS} value={state.tone} onChange={(tone) => dispatch({ type: "tone", tone })} />
          <label title="Your client answers one question at a time, and hears at once when an answer is too vague. They need no account." className="ml-auto flex min-h-9 cursor-pointer items-center gap-2 text-foreground max-sm:w-full max-sm:justify-between">
            Answer link
            <Switch checked={state.withLink} onCheckedChange={(on) => dispatch({ type: "withLink", on })} aria-label="Answer link: let the client answer one question at a time" />
          </label>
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
          {short && (
            <Button asChild variant="outline" className="h-9 px-3 max-lg:h-11">
              <a href={short} data-mail="link" title="Opens a short email with the link. The questions are on the page behind it."><Mail aria-hidden className="max-sm:hidden" />Email the Link</a>
            </Button>
          )}
          {shareable && !mail && !short && message && (
            <Button
              variant="outline"
              // Closing the system's share sheet is a choice, not a failure.
              onClick={() => void navigator.share({ text: message }).catch(() => {})}
              className="h-9 px-3 max-lg:h-11"
            >
              <Share2 aria-hidden />Share
            </Button>
          )}
          {link && (
            <Button asChild variant="ghost" className="ml-auto h-9 px-3 text-primary max-lg:h-11 max-sm:px-2">
              <Link href={link.slice(link.indexOf("/answer"))} transitionTypes={TO_WORKSPACE} data-try-answers>Try It as Your Client<ArrowRight aria-hidden /></Link>
            </Button>
          )}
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
                      <span className="block text-sm text-body">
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
                        tag={q.byUser ? "added" : null}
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
                      <span className="block text-sm text-body">{s.why}</span>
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
          <div className="mb-2 flex min-h-9 items-center justify-between gap-3">
          <h3 id="preview-title" className="flex flex-wrap items-center gap-x-1.5 text-base font-semibold">
            What the client will get
            {picked.length < questions.length && (
              <span className="text-sm font-normal text-body tabular-nums">({picked.length} of {questions.length} questions)</span>
            )}
          </h3>
          {link && <QrButton link={link} />}
          </div>
          {questions.length === 0 && answers.length === 0 ? (
            <div data-all-asked className="rounded-lg border border-confirmed-border bg-confirmed-surface p-4">
              <p className="flex items-center gap-2 font-semibold text-foreground"><CircleCheck aria-hidden className="size-4.5 text-confirmed" />Nothing left to ask</p>
              <p className="mt-1 leading-relaxed text-body">Every open point has an answer. The brief is ready to read through.</p>
              <Button onClick={onBrief} className="mt-3 h-9 px-3 max-lg:h-11">Open the Brief<ArrowRight aria-hidden /></Button>
            </div>
          ) : <MessagePreview questions={picked} format={state.format} tone={state.tone} askedBack={answers} link={link} />}
          {message && <p data-length className="mt-2 text-sm text-body">{lengthNote(link ? message.replace(link, "") : message)}. Nothing is sent for you.{state.format === "email" && !name && " Select [Your name] to sign it. This browser remembers it for the next reply."}</p>}
          <TheirAnswers state={state} reminder={reminder(picked, link)} onReply={onReply} />
        </section>
      </div>
    </Pane>
  );
}

/** Where the answers come back in, and those already added. */
function TheirAnswers({ state, reminder, onReply }: {
  state: WorkspaceState;
  /** Empty when nothing is left to ask. */
  reminder: string;
  onReply: (packed: string) => void;
}) {
  const [text, setText] = useState("");
  const read = (value: string) => {
    const packed = findReplyLink(value);
    setText(packed ? "" : value);
    if (packed) onReply(packed);
  };
  return (
    <div className="mt-6 border-t pt-4">
      <h3 className="text-base font-semibold">When they answer</h3>
      <p className="mt-1 max-w-[56ch] leading-relaxed text-body">Open the link they send back, or paste their message here.</p>
      <Input
        data-paste-answers
        value={text}
        onChange={(e) => read(e.target.value)}
        aria-label="Your client’s message with the answers"
        aria-invalid={text !== "" || undefined}
        aria-describedby="no-answers"
        placeholder="Paste their message"
        className="mt-3 h-10 max-lg:h-11"
      />
      {reminder && (
        <div data-reminder className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="text-body">No answer yet?</p>
          <CopyButton label="Copy a Reminder" getText={() => reminder} variant="outline" icon={BellRing} />
        </div>
      )}
      <p id="no-answers" role="status" className={cn("text-sm leading-snug text-unclear", text && "mt-2")}>
        {text && "There is no answer link in this text. Only answers your client gave on the answer page can be read."}
      </p>
      {state.answers.length > 0 && (
        <ul data-answers className="mt-4 divide-y border-t">
          {state.answers.map((a) => (
            <li key={a.id} className="group/row flex items-start gap-2 py-2">
              <p className="min-w-0 flex-1">
                <span className="block text-sm leading-snug text-muted-foreground">{a.question}</span>
                <span className="block font-client text-base leading-snug break-words whitespace-pre-line text-foreground">
                  {a.item && <>{`\u201c${effectiveItems(state).find((i) => i.id === a.item)?.sourceQuote ?? ""}\u201d`}: </>}{a.text}
                </span>
              </p>
              <Button variant="ghost" size="icon" aria-label={`Remove the answer: ${a.text}`} onClick={() => dispatch({ type: "removeAnswer", id: a.id })} className="text-muted-foreground max-lg:size-11"><Trash2 aria-hidden /></Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
