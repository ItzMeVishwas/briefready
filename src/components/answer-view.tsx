"use client";

import { ArrowLeft, ArrowRight, CircleCheck, CircleDashed, CircleHelp, Link2Off, PenLine, Send, Share2 } from "lucide-react";
import { motion, MotionConfig } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { refOf } from "@/lib/answers/ask";
import {
  answerText, briefSoFar, choiceWords, dayKey, firmKey, judge, lineOf, NO_DEADLINE, progressOf, replyOf, thingKey, type Draft, type Progress,
} from "@/lib/answers/draft";
import { exampleFor } from "@/lib/answers/kinds";
import { LONGEST_ANSWER, openAsk, packReply, replyText, type Ask, type AskQuestion } from "@/lib/answers/link";
import { firstAsked } from "@/lib/composer/questions";
import { useFromHash } from "@/lib/client/from-hash";
import { cn } from "@/lib/utils";
import { useHistory, useWorkspace } from "@/lib/workspace/store";
import { BriefStack } from "./brief-stack";
import { CopyButton } from "./copy-button";
import { LinkPage, UnreadableLink } from "./link-page";
import { TO_WORKSPACE } from "./page-gate";
import { Segmented } from "./segmented";
import { OnArrival, SwipeCard } from "./swipe-card";

export function AnswerView() {
  const { ready, value: ask, empty } = useFromHash(openAsk);
  return (
    <MotionConfig reducedMotion="user">
      <LinkPage>
        {!ready ? <p role="status" className="py-16 text-body">Opening the questions…</p> : ask ? <Questions key={ask.ref} ask={ask} /> : (
          <UnreadableLink icon={Link2Off} title={empty ? "This link has no questions in it" : "This link is damaged"}>
            The questions travel inside the link, so a link that was cut short cannot be opened. Ask the sender to copy it again.
          </UnreadableLink>
        )}
      </LinkPage>
    </MotionConfig>
  );
}

/** Kept for this tab only, so a reload does not lose an answer. */
const draftKey = (ask: Ask) => `briefready:answers:${ask.ref}`;
function savedDraft(ask: Ask): Draft {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(draftKey(ask)) ?? "{}");
    return Object.fromEntries(Object.entries(saved ?? {}).filter((e): e is [string, string] => typeof e[1] === "string"));
  } catch {
    return {};
  }
}

/** Long enough that a half-typed word is never judged. */
const PAUSE_MS = 450;

const LOOK: Record<Progress, { bar: string; word: string }> = {
  clear: { bar: "bg-confirmed", word: "answered" },
  open: { bar: "bg-unclear", word: "answered, still open" },
  empty: { bar: "bg-input/50", word: "not answered" },
};

const FINE = "(pointer: fine)";

function Questions({ ask }: { ask: Ask }) {
  const { questions } = ask;
  const [draft, setDraft] = useState(() => savedDraft(ask));
  /** The answers as they were at the last pause in typing. The verdict and the brief follow these. */
  const [paused, setPaused] = useState(draft);
  /** One past the last question is the page that sends them. */
  const [at, setAt] = useState(0);
  const [way, setWay] = useState<1 | -1>(1);
  const heading = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const question = questions[at] as AskQuestion | undefined;
  const soFar = useMemo(() => briefSoFar(ask, paused), [ask, paused]);
  const progress = questions.map((q) => progressOf(q, paused));

  useEffect(() => {
    try {
      sessionStorage.setItem(draftKey(ask), JSON.stringify(draft));
    } catch {
      // Without storage the answers still live on this page.
    }
    const timer = setTimeout(() => setPaused(draft), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [ask, draft]);

  // The next question is ready to type in. On a phone that would push a keyboard over it, so its heading is read out instead.
  const arrive = () => {
    if (!moved.current) return;
    window.scrollTo({ top: 0 });
    const input = matchMedia(FINE).matches ? field.current?.querySelector<HTMLElement>("textarea, input") : null;
    (input ?? heading.current)?.focus({ preventScroll: true });
  };

  const go = (next: number) => {
    moved.current = true;
    setPaused(draft);
    setWay(next < at ? -1 : 1);
    setAt(Math.max(0, Math.min(questions.length, next)));
  };
  /** A choice is complete at once, so nothing has to wait for a pause. */
  const set = (changes: Draft, now = false) => {
    const next = { ...draft, ...changes };
    setDraft(next);
    if (now) setPaused(next);
  };
  const skip = () => {
    const { id, things } = questions[at];
    const cleared = { ...draft };
    for (const key of [id, dayKey(id), firmKey(id), ...things.map((_, i) => thingKey(id, i))]) delete cleared[key];
    setDraft(cleared);
    setPaused(cleared);
    moved.current = true;
    setWay(1);
    setAt(at + 1);
  };

  return (
    <>
      <OwnReview ask={ask} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] xl:gap-x-24">
        <div className="min-w-0 lg:pt-6">
          <ol aria-label="Questions" className="flex gap-1.5">
            {questions.map((q, i) => (
              <li key={q.id} className="flex-1">
                <button
                  type="button"
                  aria-label={`Question ${i + 1}, ${LOOK[progress[i]].word}`}
                  aria-current={i === at ? "step" : undefined}
                  onClick={() => go(i)}
                  className="group/bar flex h-8 w-full items-center rounded-sm max-lg:h-11"
                >
                  <span className={cn("w-full rounded-full transition-[height,background-color] duration-300 group-hover/bar:h-2", i === at ? "h-2" : "h-1", LOOK[progress[i]].bar, i === at && progress[i] === "empty" && "bg-primary")} />
                </button>
              </li>
            ))}
          </ol>
          <p className="mt-1 text-body">{question ? `Question ${at + 1} of ${questions.length}. Your answers stay in this tab until you send them.` : "Nothing has been sent yet."}</p>

          <SwipeCard
            id={question?.id ?? "send"}
            way={way}
            back={at > 0}
            next={!!question && progressOf(question, draft) !== "empty"}
            onSwipe={(to) => go(at + to)}
          >
            {question ? (
              <>
                <h1 ref={heading} tabIndex={-1} className="mt-8 text-[clamp(1.625rem,1.2rem+1.7vw,2.375rem)] leading-[1.18] font-semibold tracking-tight text-balance outline-none max-sm:mt-5">
                  <Quoting text={question.text} />
                </h1>
                <div
                  ref={field}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
                    e.preventDefault();
                    go(at + 1);
                  }}
                  className="mt-7 max-sm:mt-5"
                >
                  <Field question={question} draft={draft} onSet={set} />
                  <Verdict question={question} draft={draft} paused={paused} />
                </div>
                <div className="mt-8 flex flex-wrap items-center gap-2 border-t pt-4">
                  {at > 0 && <Button variant="ghost" onClick={() => go(at - 1)} className="-ml-2 h-11 px-3 text-body"><ArrowLeft aria-hidden />Back</Button>}
                  <Button variant="ghost" onClick={skip} className={cn("h-11 px-3 text-body", at === 0 && "-ml-2")}>Not sure yet</Button>
                  <Button onClick={() => go(at + 1)} disabled={progressOf(question, draft) === "empty"} className="ml-auto h-11 px-5 text-base">
                    {at === questions.length - 1 ? "Finish" : "Next"}<ArrowRight aria-hidden />
                  </Button>
                </div>
              </>
            ) : (
              <SendBack ask={ask} draft={draft} headingRef={heading} onEdit={go} />
            )}
            <OnArrival run={arrive} />
          </SwipeCard>
        </div>
        <BriefStack soFar={soFar} current={question?.part ?? null} closed={!question} onJump={(part) => {
          const first = questions.findIndex((q) => q.part === part);
          if (first >= 0) go(first);
        }} asked={questions.map((q) => q.part)} />
      </div>
    </>
  );
}

/** The question, with the client's own words set as they are everywhere else in the app. */
const Quoting = ({ text }: { text: string }) =>
  text.split(/("[^"]*")/).map((part, i) =>
    i % 2 === 0 ? part : <span key={i} className="font-client font-normal tracking-normal text-primary">{`\u201c${part.slice(1, -1)}\u201d`}</span>,
  );

function Field({ question, draft, onSet }: { question: AskQuestion; draft: Draft; onSet: (changes: Draft, now?: boolean) => void }) {
  const { id, form, text, things } = question;
  if (form === "choice") {
    return (
      <ul className="space-y-3">
        {things.map(({ words, no, stays }, i) => (
          <li key={words} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border bg-card p-3 pl-4">
            <span className="min-w-0 font-client text-xl text-foreground">{`\u201c${words}\u201d`}</span>
            <Segmented
              name={thingKey(id, i)}
              label={words}
              options={(["out", "in"] as const).map((choice) => ({ id: choice as string, content: choiceWords(choice, no, stays) }))}
              value={draft[thingKey(id, i)] ?? ""}
              onChange={(choice) => onSet({ [thingKey(id, i)]: choice }, true)}
              className="max-sm:w-full"
            />
          </li>
        ))}
      </ul>
    );
  }
  if (form === "date") {
    const day = draft[dayKey(id)] ?? "";
    const none = draft[id] === NO_DEADLINE;
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            type="date"
            aria-label={text}
            value={day}
            onChange={(e) => onSet({ [dayKey(id)]: e.target.value, [id]: "" }, true)}
            className="h-13 w-60 rounded-xl px-4 text-lg md:text-lg max-sm:w-full"
          />
          <Button variant="outline" aria-pressed={none} onClick={() => onSet({ [dayKey(id)]: "", [firmKey(id)]: "", [id]: none ? "" : NO_DEADLINE }, true)} className="h-13 rounded-xl px-4 text-base aria-pressed:border-select aria-pressed:bg-selected max-sm:w-full">
            No fixed deadline
          </Button>
        </div>
        {day && (
          <Segmented
            name={firmKey(id)}
            label="Can this date move?"
            options={[{ id: "fixed", content: "It is fixed" }, { id: "moves", content: "It can move" }]}
            value={draft[firmKey(id)] ?? ""}
            onChange={(firm) => onSet({ [firmKey(id)]: firm }, true)}
            className="w-fit max-sm:w-full"
          />
        )}
      </div>
    );
  }
  return (
    <Textarea
      aria-label={text}
      value={draft[id] ?? ""}
      maxLength={LONGEST_ANSWER}
      onChange={(e) => onSet({ [id]: e.target.value })}
      placeholder={exampleFor(firstAsked(id), text)}
      className="min-h-28 rounded-xl px-4 py-3 text-lg leading-relaxed md:text-lg"
    />
  );
}

/** Says at once whether the answer is clear enough, while the client is still there to make it so. */
function Verdict({ question, draft, paused }: { question: AskQuestion; draft: Draft; paused: Draft }) {
  const text = answerText(question, paused);
  const typing = answerText(question, draft) !== text;
  const verdict = text ? judge(question, text) : null;
  const clear = verdict?.status === "Confirmed";
  return (
    <div role="status" className="mt-3 min-h-12">
      {verdict && !typing && (
        <motion.p
          key={verdict.nudge ?? "clear"}
          data-answer-verdict={clear ? "clear" : "open"}
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-start gap-2 leading-relaxed"
        >
          {clear ? <CircleCheck aria-hidden className="mt-0.5 size-4.5 shrink-0 text-confirmed" /> : <CircleHelp aria-hidden className="mt-0.5 size-4.5 shrink-0 text-unclear" />}
          <span className="min-w-0 break-words">
            <span className={cn("font-medium", clear ? "text-confirmed" : "text-unclear")}>{clear ? "Clear." : "Still open."}</span>{" "}
            {clear ? <>The brief will say: <span className="text-foreground">{lineOf(question, text)}</span></> : <span className="text-foreground">{verdict.nudge}</span>}
          </span>
        </motion.p>
      )}
    </div>
  );
}

const noChange = () => () => {};
const canShare = () => typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches;

function SendBack({ ask, draft, headingRef, onEdit }: { ask: Ask; draft: Draft; headingRef: RefObject<HTMLHeadingElement | null>; onEdit: (at: number) => void }) {
  const reply = useMemo(() => replyOf(ask, draft), [ask, draft]);
  const [packed, setPacked] = useState<string | null>(null);
  const shareable = useSyncExternalStore(noChange, canShare, () => false);
  const mine = useOwnReview(ask);
  useEffect(() => {
    let current = true;
    void (reply ? packReply(reply) : Promise.resolve(null)).then((link) => current && setPacked(link));
    return () => {
      current = false;
    };
  }, [reply]);
  const progress = ask.questions.map((q) => progressOf(q, draft));
  const answered = progress.filter((p) => p !== "empty").length;
  const vague = progress.filter((p) => p === "open").length;
  const left = ask.questions.filter((_, i) => progress[i] === "empty").map((q) => q.text);
  const message = reply ? replyText(reply, packed && `${location.origin}/workspace#${packed}`, left) : "";

  return (
    <div className="mt-8 max-sm:mt-5">
      <h1 ref={headingRef} tabIndex={-1} className="text-[clamp(1.625rem,1.2rem+1.7vw,2.375rem)] leading-[1.18] font-semibold tracking-tight text-balance outline-none">
        {!reply ? "Nothing is answered yet" : answered === ask.questions.length ? (vague > 0 ? "Everything has an answer" : "That is everything. Send it back") : `${answered} of ${ask.questions.length} answered. Send them back`}
      </h1>
      <p className="mt-3 max-w-[58ch] text-base leading-relaxed text-body">
        {reply ? (mine ? "You are trying this out as your client. Your client copies the answers and sends them back to you. You can put yours straight into the workspace." : "Copy your answers and paste them where you got this link. This page cannot send anything by itself.") : "Go back to a question, or close this page. Nothing was sent."}
      </p>
      {vague > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-unclear/45 px-4 py-3">
          <p className="flex min-w-0 flex-1 items-start gap-2 text-foreground"><CircleHelp aria-hidden className="mt-1 size-4 shrink-0 text-unclear" />{vague === 1 ? "One answer is still too vague to plan with." : `${vague} answers are still too vague to plan with.`} You will be asked about {vague === 1 ? "it" : "them"} again.</p>
          <Button variant="outline" onClick={() => onEdit(progress.indexOf("open"))} className="h-9 px-3 max-lg:h-11">{vague === 1 ? "Make It Exact" : "Make Them Exact"}</Button>
        </div>
      )}
      {reply && (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {shareable && (
            <Button onClick={() => void navigator.share({ text: message }).catch(() => {})} className="h-11 px-5 text-base"><Share2 aria-hidden />Share My Answers</Button>
          )}
          <CopyButton label="Copy My Answers" getText={() => message} variant={shareable || mine ? "outline" : "default"} />
          {mine && packed && (
            <Button asChild className="h-9 px-3 max-lg:h-11">
              <Link href={`/workspace#${packed}`} transitionTypes={TO_WORKSPACE}><Send aria-hidden />Send to the Workspace</Link>
            </Button>
          )}
        </div>
      )}
      <ul className="mt-8 border-t">
        {ask.questions.map((q, i) => {
          const state = progressOf(q, draft);
          const Icon = { clear: CircleCheck, open: CircleHelp, empty: CircleDashed }[state];
          const text = q.form === "choice"
            ? q.things.flatMap(({ words, no, stays }, k) => (draft[thingKey(q.id, k)] ? [`${words}: ${choiceWords(draft[thingKey(q.id, k)] as "in" | "out", no, stays).toLowerCase()}`] : [])).join(", ")
            : answerText(q, draft);
          return (
            <li key={q.id} className="border-b">
              <button type="button" onClick={() => onEdit(i)} className="group/answer flex w-full items-start gap-3 py-3 text-left">
                <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", { clear: "text-confirmed", open: "text-unclear", empty: "text-missing" }[state])} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm leading-snug text-muted-foreground">{q.text}</span>
                  <span className={cn("mt-0.5 block break-words whitespace-pre-line", text ? "text-base text-foreground" : "text-body")}>{text || "Left open"}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1 pt-0.5 text-sm font-medium text-primary underline-offset-4 group-hover/answer:underline"><PenLine aria-hidden className="size-3.5" />{text ? "Change" : "Answer"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Whether this browser also holds the review these questions came from. Then the sender is trying the page out. */
function useOwnReview({ ref }: Ask): boolean {
  const { reviewed } = useWorkspace();
  const history = useHistory();
  return useMemo(() => [reviewed, ...history.map((e) => e.reviewed)].some((r) => r && refOf(r.text) === ref), [reviewed, history, ref]);
}

function OwnReview({ ask }: { ask: Ask }): ReactNode {
  return useOwnReview(ask) && (
    <p className="mb-6 flex flex-wrap items-center gap-x-3 rounded-lg bg-selected px-4 py-1.5 text-on-selected">
      This is the page your client opens.
      <Link href="/workspace" transitionTypes={TO_WORKSPACE} className="flex min-h-8 items-center gap-1 font-medium underline underline-offset-4 max-lg:min-h-11">Back to the workspace</Link>
    </p>
  );
}
