"use client";

import { ArrowRight, ClipboardCopy, FileSearch, MessageCircleQuestion } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { auditBrief, auditText, type AuditLine } from "@/lib/audit/audit";
import { exampleBrief } from "@/lib/audit/example";
import { asksAbout, briefPrompt, isForAll, questionFor, questionForAll, type AddedQuestion } from "@/lib/audit/next";
import { MAX_INPUT_CHARS } from "@/lib/dimensions";
import { SAMPLES } from "@/lib/samples";
import { AuditBoard, AuditSummary } from "./audit-board";
import { CopyButton } from "./copy-button";
import { Overlay } from "./overlay";

/** Longer than any brief for one message. */
const LONGEST = 12_000;

interface Props {
  open: boolean;
  onClose: () => void;
  /** The message that was reviewed, and what to call it. Null before a review: then it can be pasted here as well. */
  reviewed: string | null;
  source: string;
  /** What stands in the message box of the workspace. */
  draft: string;
  /** Makes a brief of our own from the message. */
  onReview: (message: string) => void;
  pii: { on: boolean; names: string[] };
  /** Texts of the questions that were added to the reply. */
  added: string[];
  /** Null before a review, when there is no reply to add to. */
  onAsk: ((question: AddedQuestion) => void) | null;
}

/** Holds a brief from ChatGPT, or any other AI, against the client's message. The pasted text is kept in this tab's memory only. */
export function AuditDrawer({ open, onClose, reviewed, source, draft: written, onReview, pii, added, onAsk }: Props) {
  const id = useId();
  const [draft, setDraft] = useState("");
  const [pasted, setPasted] = useState<string | null>(null);
  const [last, setChecked] = useState<{ brief: string; text: string; example: boolean } | null>(null);
  const message = reviewed ?? pasted ?? written;
  // A result belongs to its message. It is still there when that message is reviewed next, and gone with any other one.
  const checked = last && (reviewed === null || last.text.trim() === reviewed.trim()) ? last : null;
  const text = checked?.text ?? message;
  const audit = useMemo(() => checked && auditBrief(checked.text, checked.brief, { names: pii.names }), [checked, pii.names]);
  const check = (brief: string, of: string, example: boolean) => {
    setPasted(of);
    setChecked({ brief, text: of, example });
  };

  const canAsk = (line: AuditLine) => questionFor(line) !== null;
  const isAsked = (line: AuditLine) => added.some((question) => asksAbout(question, line));
  const waiting = audit?.lines.filter((line) => isForAll(line) && !isAsked(line)) ?? [];
  const alone = audit?.lines.some((line) => line.figured && canAsk(line));

  return (
    <Overlay
      open={open}
      onClose={onClose}
      placement="side"
      title="Check Another AI’s Brief"
      description={`Paste what ChatGPT, Gemini or any other AI wrote. Every line is compared with your client\u2019s message, word for word, in this browser. It does not judge what words mean.`}
    >
      {!audit || !checked ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (draft.trim() && message.trim()) check(draft, message, false);
          }}
        >
          {reviewed === null && (
            <div className="mb-5">
              <label htmlFor={`${id}-message`} className="font-medium text-foreground">Your client’s message</label>
              <Textarea
                id={`${id}-message`}
                value={message}
                onChange={(event) => setPasted(event.target.value)}
                maxLength={MAX_INPUT_CHARS}
                placeholder="Paste what your client sent you"
                className="mt-2 max-h-72 min-h-28 bg-letter font-client text-[1.0625rem] leading-[1.7] text-foreground"
              />
            </div>
          )}
          <label htmlFor={id} className="font-medium text-foreground">The other AI’s brief</label>
          <Textarea
            id={id}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={LONGEST}
            placeholder="Paste the whole answer, with its headings and lists"
            className="mt-2 max-h-[50vh] min-h-56 text-base leading-relaxed text-foreground"
          />
          {reviewed !== null && <p className="mt-2 text-body">It is compared with: {source}.</p>}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={!draft.trim() || !message.trim()} className="h-10 px-4 max-lg:h-11"><FileSearch aria-hidden />Check It</Button>
            <Button type="button" variant="outline" onClick={() => {
              const of = message.trim() ? message : SAMPLES[1].text;
              check(exampleBrief(of), of, true);
            }} className="h-10 px-3 max-lg:h-11">Use an Example</Button>
          </div>
          <div className="mt-8 border-t pt-5">
            <h3 className="font-medium text-foreground">No brief yet?</h3>
            <p className="mt-1 mb-3 max-w-[60ch] leading-relaxed text-body">
              Copy a prompt with your client’s message in it, give it to any AI, and paste the answer here.
              {pii.on && " Emails, phone numbers and hidden names go out as labels, and the check puts them back."}
            </p>
            <CopyButton label="Copy the Prompt" icon={ClipboardCopy} variant="outline" disabled={!message.trim()} getText={() => briefPrompt(message, pii)} />
          </div>
        </form>
      ) : audit.lines.length === 0 ? (
        <div>
          <p role="status" className="text-lg font-semibold text-foreground">There is nothing to compare in this.</p>
          <p className="mt-1 text-body">Paste the brief itself, with its lines.</p>
          <Button variant="outline" onClick={() => setChecked(null)} className="mt-4 h-10 px-3 max-lg:h-11">Back</Button>
        </div>
      ) : (
        <div>
          <div role="status"><AuditSummary audit={audit} /></div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {onAsk && audit.lines.some(isForAll) && (
              <Button disabled={waiting.length === 0} onClick={() => onAsk(questionForAll(waiting)!)} className="h-9 px-3 max-lg:h-11">
                <MessageCircleQuestion aria-hidden />
                {waiting.length === 0 ? "In your reply" : waiting.length === 1 ? "Ask Your Client About It" : `Ask About ${waiting.length} in One Question`}
              </Button>
            )}
            {reviewed === null && (
              <Button onClick={() => onReview(text)} className="h-9 px-3 max-lg:h-11">Make a Checked Brief<ArrowRight aria-hidden /></Button>
            )}
            <CopyButton label="Copy the Result" variant="outline" getText={() => auditText(audit)} />
            <Button variant="ghost" onClick={() => setChecked(null)} className="h-9 px-3 text-body max-lg:h-11">Check Another</Button>
          </div>
          <p className="mt-2 mb-7 text-sm text-body empty:mt-0 empty:mb-5">{onAsk && alone ? "Lines with a made-up figure are left out of that question, so your client never takes one for an offer. You can ask about them one by one." : null}</p>
          <AuditBoard
            message={text}
            audit={audit}
            title={checked.example ? "A brief we wrote as an example" : "What the other AI wrote"}
            ask={onAsk ? { can: canAsk, asked: isAsked, about: (line) => onAsk(questionFor(line)!) } : undefined}
          />
        </div>
      )}
    </Overlay>
  );
}
