"use client";

import { Link2, Mail, MessageCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { composeMessage, NAME_HERE, PRIORITY_LABEL, type QuestionFormat, type QuestionTone } from "@/lib/composer/questions";
import { cn } from "@/lib/utils";
import type { QuestionRow } from "@/lib/workspace/state";
import { saveName, useYourName } from "@/lib/client/your-name";
import { EditableText } from "./editable-text";

const SPRING = { type: "spring", stiffness: 380, damping: 36 } as const;

/** What the client will receive. Built from the same parts as the copied text. */
export function MessagePreview({ questions, format, tone, askedBack, link }: { questions: QuestionRow[]; format: QuestionFormat; tone: QuestionTone; askedBack: string[]; link: string | null }) {
  const message = composeMessage(questions, format, tone, askedBack, link);
  const name = useYourName();
  if (!message) return <p className="rounded-lg bg-recessed p-3 text-body">Tick at least one question to build the message.</p>;
  const email = format === "email";

  return (
    <motion.div
      layout
      transition={SPRING}
      data-preview={format}
      style={{ borderRadius: email ? 10 : 18 }}
      className={cn(
        "overflow-hidden border leading-relaxed break-words text-foreground",
        email ? "border-input bg-background" : "ml-auto w-[92%] border-select bg-selected",
      )}
    >
      <motion.div layout="position" transition={SPRING} className={cn("flex items-baseline gap-2", email ? "border-b px-4 py-2.5" : "px-4 pt-3 text-on-selected")}>
        {email ? <Mail aria-hidden className="size-4 shrink-0 self-center text-primary" /> : <MessageCircle aria-hidden className="size-4 shrink-0 self-center" />}
        {email ? <p><span className="text-body">Subject: </span><span className="font-medium">{message.subject}</span></p> : <p className="text-sm">Chat message</p>}
      </motion.div>
      <div className="space-y-3 px-4 py-3">
        {message.opening.map((line) => (
          <motion.p key={line} layout="position" transition={SPRING}>{line}</motion.p>
        ))}
        <ul className={email ? "space-y-1.5" : "space-y-1"}>
          <AnimatePresence mode="popLayout" initial={false}>
            {message.groups.flatMap(({ priority, questions: own }) => [
              email && (
                <motion.li key={priority} layout="position" transition={SPRING} exit={{ opacity: 0, transition: { duration: 0.12 } }} className="pt-1.5 font-medium text-primary first:pt-0">
                  {PRIORITY_LABEL[priority]}
                </motion.li>
              ),
              ...own.map((q) => (
                <motion.li
                  key={q.id}
                  layout="position"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                  transition={SPRING}
                  className="flex gap-2"
                >
                  <span className="w-5 shrink-0 text-right">{q.n}.</span>
                  <span className="min-w-0">{q.text}</span>
                </motion.li>
              )),
            ])}
          </AnimatePresence>
        </ul>
        {message.link && (
          <motion.p layout="position" transition={SPRING} data-answer-link title="The full link is copied with the message">
            {message.link.lead}
            <span className="mt-0.5 flex items-center gap-1.5 font-medium text-primary"><Link2 aria-hidden className="size-4 shrink-0" /><span className="truncate">{shortLink(message.link.url)}</span></span>
          </motion.p>
        )}
        {message.closing.map((line) => (
          line.includes(NAME_HERE) ? (
            <motion.div key={line} layout="position" transition={SPRING} data-signature>
              <p>{line.replace(NAME_HERE, "").trim()}</p>
              <div className="-mx-2 flex">
                <EditableText name="your name" value={name || NAME_HERE} startWith={name} onSave={saveName} className={cn("max-w-fit py-1", !name && "text-primary")} />
              </div>
            </motion.div>
          ) : <motion.p key={line} layout="position" transition={SPRING} className="whitespace-pre-line">{line}</motion.p>
        ))}
      </div>
    </motion.div>
  );
}

/** The questions travel inside the link, so it is long. Only its beginning helps a reader. */
const shortLink = (url: string) => `${url.replace(/^https?:\/\//, "").slice(0, url.indexOf("#") - 8 + 10)}…`;
