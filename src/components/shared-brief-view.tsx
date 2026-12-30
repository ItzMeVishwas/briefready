"use client";

import { Ban, Check, Link2Off, MessageCircleReply, Quote, UserPen, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useFromHash } from "@/lib/client/from-hash";
import { DIMENSIONS } from "@/lib/dimensions";
import type { Span } from "@/lib/schema";
import { checkShared, openShared, type CheckedLine, type Proof, type SharedBrief } from "@/lib/share/shared-brief";
import { cn } from "@/lib/utils";
import { LinkPage, UnreadableLink } from "./link-page";
import { LinkWait } from "./link-wait";
import { TO_WORKSPACE } from "./page-gate";
import { ToBeConfirmedBadge } from "./status-badge";

export function SharedBriefView() {
  const { ready, value: brief, empty } = useFromHash(openShared);
  return (
    <LinkPage
      wide
      action={
        <Button asChild variant="outline" className="h-9 px-3 max-lg:h-11">
          <Link href="/workspace" transitionTypes={TO_WORKSPACE}>Review a Message<span className="max-sm:hidden"> of Your Own</span><LinkWait /></Link>
        </Button>
      }
    >
      {!ready ? <p role="status" className="py-16 text-body">Opening the brief…</p> : brief ? <Opened brief={brief} /> : (
        <UnreadableLink icon={Link2Off} title={empty ? "This link has no brief in it" : "This link is damaged"}>
          The whole brief travels inside the link, so a link that was cut short cannot be opened. Ask the sender to copy it again.
        </UnreadableLink>
      )}
    </LinkPage>
  );
}

const PROOF: Record<Proof, { icon: LucideIcon; words: string; className: string }> = {
  found: { icon: Quote, words: "In the message", className: "text-confirmed" },
  "ruled out": { icon: Ban, words: "The message seems to rule this out", className: "text-missing" },
  "not found": { icon: X, words: "The message does not say this", className: "text-missing" },
  answer: { icon: MessageCircleReply, words: "Client\u2019s answer, as the sender received it", className: "text-confirmed" },
  sender: { icon: UserPen, words: "Written by the sender", className: "text-primary" },
};

function Opened({ brief }: { brief: SharedBrief }) {
  const checked = useMemo(() => checkShared(brief), [brief]);
  const [lit, setLit] = useState<string | null>(null);
  const { claimed, found, settled } = checked;
  const bad = claimed - found;
  const good = bad === 0 && claimed > 0;
  const show = (span: Span) => {
    setLit(key(span));
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelector(`[data-mark="${key(span)}"]`)?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  };

  const open = brief.questions.length;

  return (
    <>
      <div className="grid items-end gap-x-14 gap-y-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div>
          <h1 className="display text-[clamp(2.5rem,1.4rem+4vw,4.5rem)]">Project brief</h1>
          <p className="mt-4 text-lg text-body">
            {settled} of {checked.parts.length} parts settled{open > 0 && `, ${open} ${open === 1 ? "question" : "questions"} still open`}
          </p>
        </div>
        <div>
          <p data-verdict={good ? "holds" : bad > 0 ? "fails" : "none"} className={cn("flex items-start gap-2 text-lg font-medium", good ? "text-confirmed" : bad > 0 ? "text-missing" : "text-foreground")}>
            {good ? <Check aria-hidden className="mt-1 size-5 shrink-0" /> : bad > 0 && <X aria-hidden className="mt-1 size-5 shrink-0" />}
            {claimed === 0
              ? "Nothing in this brief is backed by a quote"
              : good
                ? `${claimed === 1 ? "The one quote is" : claimed === 2 ? "Both quotes are" : `All ${claimed} quotes are`} in the message`
                : `${bad} of ${claimed} quotes ${bad === 1 ? "does" : "do"} not hold up`}
          </p>
          <p className="mt-1.5 max-w-[60ch] leading-relaxed text-body">
            Your browser looked them up just now, in the message that came with this link. It cannot tell who wrote that message, so compare it with your own copy.
          </p>
        </div>
      </div>

      <div className="mt-10 grid gap-x-14 gap-y-12 lg:mt-14 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <article className="sheet rounded-xl px-6 py-3 sm:px-10 sm:py-6 lg:px-12 lg:py-8">
          <dl>
            {checked.parts.map(({ id, lines }) => (
              <div key={id} data-part={id} className="grid gap-x-8 gap-y-1.5 border-b py-5 sm:grid-cols-[10rem_minmax(0,1fr)]">
                <dt className="pt-1 text-muted-foreground">{DIMENSIONS.find((d) => d.id === id)!.label}</dt>
                <dd className="space-y-3">
                  {lines.length === 0 ? <div className="pt-1"><ToBeConfirmedBadge /></div> : lines.map((line, i) => <Line key={i} line={line} lit={lit} onLit={setLit} onShow={show} />)}
                </dd>
              </div>
            ))}
          </dl>

          <h2 className="mt-12 text-[1.375rem] font-semibold tracking-tight">Deliverables checklist</h2>
          <ul className="mt-4 space-y-2.5 text-lg leading-snug text-foreground">
            {checked.checklist.length === 0 ? <li><ToBeConfirmedBadge /></li> : checked.checklist.map(({ text, proof }, i) => (
              <li key={i} className="flex items-start gap-3">
                <span aria-hidden className="mt-1 size-4 shrink-0 rounded-[3px] border border-input" />
                <span>
                  {text}
                  {(proof === "sender" || proof === "ruled out") && <Source proof={proof} />}
                </span>
              </li>
            ))}
          </ul>

          {open > 0 && (
            <>
              <h2 className="mt-12 text-[1.375rem] font-semibold tracking-tight">Questions still open</h2>
              <ol className="mt-4 mb-6 max-w-[64ch] list-decimal space-y-3 pl-6 text-base leading-relaxed text-foreground marker:text-muted-foreground marker:tabular-nums">
                {brief.questions.map((text, i) => <li key={i} className="pl-1">{text}</li>)}
              </ol>
            </>
          )}
        </article>

        <section aria-labelledby="message" className="self-start lg:sticky lg:top-10">
          <h2 id="message" className="font-medium text-foreground">The client’s message</h2>
          <p className={cn("mt-4 max-h-[78dvh] overflow-y-auto font-client leading-[1.6] break-words whitespace-pre-wrap text-foreground", brief.message.length < 420 ? "text-[1.625rem] max-sm:text-[1.375rem]" : "text-lg")} tabIndex={0}>
            <Message brief={brief} lines={checked.parts.flatMap((p) => p.lines)} lit={lit} onLit={setLit} />
          </p>
          {/\[(?:EMAIL|PHONE|NAME)_\d+\]/.test(brief.message) && (
            <p className="mt-4 leading-relaxed text-body">Labels such as [NAME_1] stand for personal details the sender kept private.</p>
          )}
        </section>
      </div>
    </>
  );
}

const key = ([from, to]: Span) => `${from}-${to}`;

/** Where a line comes from, when that is not the message. */
function Source({ proof, to }: { proof: Proof; to?: string }) {
  const { icon: Icon, words, className } = PROOF[proof];
  return (
    <span className={cn("mt-1 flex items-start gap-1.5 text-sm leading-snug", className)}>
      <Icon aria-hidden className="mt-px size-3.5 shrink-0" />
      <span>{words}{to && <span className="block text-muted-foreground">Asked: {to}</span>}</span>
    </span>
  );
}

function Line({ line: { text, at, to, proof }, lit, onLit, onShow }: { line: CheckedLine; lit: string | null; onLit: (key: string | null) => void; onShow: (span: Span) => void }) {
  const { icon: Icon, words, className } = PROOF[proof];
  const active = at !== null && lit === key(at);
  return (
    <div>
      <p className="text-xl leading-snug font-medium tracking-tight text-foreground">{text}</p>
      {at && proof !== "not found" ? (
        <button
          type="button"
          onClick={() => onShow(at)}
          onPointerEnter={(e) => e.pointerType === "mouse" && onLit(key(at))}
          onPointerLeave={(e) => e.pointerType === "mouse" && onLit(null)}
          onFocus={() => onLit(key(at))}
          onBlur={() => onLit(null)}
          className={cn("mt-0.5 -ml-1.5 flex min-h-7 items-center gap-1.5 rounded-md px-1.5 text-sm transition-colors hover:bg-selected hover:text-on-selected max-lg:min-h-11", active ? "bg-selected text-on-selected" : className)}
        >
          <Icon aria-hidden className="size-3.5 shrink-0" />
          {words}
          <span className="measure"><span className="sr-only">, characters </span>{at[0] + 1}–{at[1]}</span>
        </button>
      ) : (
        <Source proof={proof} to={to} />
      )}
    </div>
  );
}

/** The message with every place the brief points at marked. Two marks never overlap, so the text is never repeated. */
function Message({ brief: { message }, lines, lit, onLit }: { brief: SharedBrief; lines: CheckedLine[]; lit: string | null; onLit: (key: string | null) => void }) {
  const marks = lines
    .flatMap(({ at, proof }) => (at && (proof === "found" || proof === "ruled out") ? [{ at, proof }] : []))
    .sort((a, b) => a.at[0] - b.at[0] || b.at[1] - a.at[1])
    .filter((m, i, all) => !all.slice(0, i).some((o) => o.at[1] > m.at[0]));
  return (
    <>
      {marks.map(({ at, proof }, i) => (
        <span key={key(at)}>
          {message.slice(marks[i - 1]?.at[1] ?? 0, at[0])}
          <mark
            data-mark={key(at)}
            onPointerEnter={() => onLit(key(at))}
            onPointerLeave={() => onLit(null)}
            className={cn("evidence text-inherit", proof === "found" ? "evidence-confirmed" : "evidence-excluded", lit === key(at) && "evidence-active")}
          >
            {message.slice(...at)}
          </mark>
        </span>
      ))}
      {message.slice(marks.at(-1)?.at[1] ?? 0)}
    </>
  );
}
