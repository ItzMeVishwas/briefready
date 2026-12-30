"use client";

import { ArrowRight, Ban, Check, Link2Off, Quote, UserPen, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { DIMENSIONS } from "@/lib/dimensions";
import type { Span } from "@/lib/schema";
import { checkShared, openShared, type CheckedLine, type Proof, type SharedBrief } from "@/lib/share/shared-brief";
import { cn } from "@/lib/utils";
import { Brand } from "./brand";
import { TO_WORKSPACE } from "./page-gate";
import { ToBeConfirmedBadge } from "./status-badge";
import { ThemeSwitch } from "./theme-switch";

const onHash = (changed: () => void) => {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
};
/** Null on the server, which never sees what follows the #. */
const useHash = () => useSyncExternalStore(onHash, () => location.hash, () => null);

export function SharedBriefView() {
  const hash = useHash();
  const [opened, setOpened] = useState<{ hash: string; brief: SharedBrief | null } | null>(null);
  useEffect(() => {
    if (hash === null) return;
    let current = true;
    void openShared(hash).then((brief) => current && setOpened({ hash, brief }));
    return () => {
      current = false;
    };
  }, [hash]);
  const ready = opened !== null && opened.hash === hash;

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex min-h-14 max-w-6xl items-center gap-2 px-5 py-2 max-sm:px-3">
        <div className="mr-auto"><Brand /></div>
        <ThemeSwitch />
        <Button asChild variant="outline" className="h-9 px-3 max-lg:h-11">
          <Link href="/workspace" transitionTypes={TO_WORKSPACE}>Review a Message<span className="max-sm:hidden"> of Your Own</span></Link>
        </Button>
      </header>
      <main className="mx-auto max-w-6xl px-5 pt-8 pb-20 max-sm:px-3 max-sm:pt-4">
        {!ready ? <p role="status" className="py-16 text-body">Opening the brief…</p> : opened.brief ? <Opened brief={opened.brief} /> : <Unreadable empty={hash === ""} />}
      </main>
    </div>
  );
}

function Unreadable({ empty }: { empty: boolean }) {
  return (
    <div className="max-w-[60ch] py-16">
      <Link2Off aria-hidden className="size-7 text-muted-foreground" />
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-balance">{empty ? "This link has no brief in it" : "This link is damaged"}</h1>
      <p className="mt-3 text-lg leading-relaxed text-body">
        The whole brief travels inside the link, so a link that was cut short cannot be opened. Ask the sender to copy it again.
      </p>
      <Button asChild className="mt-6 h-11 px-4">
        <Link href="/workspace" transitionTypes={TO_WORKSPACE}>Review a Message of Your Own<ArrowRight aria-hidden /></Link>
      </Button>
    </div>
  );
}

const PROOF: Record<Proof, { icon: LucideIcon; words: string; className: string }> = {
  found: { icon: Quote, words: "In the message", className: "text-confirmed" },
  "ruled out": { icon: Ban, words: "The message seems to rule this out", className: "text-missing" },
  "not found": { icon: X, words: "The message does not say this", className: "text-missing" },
  sender: { icon: UserPen, words: "Written by the sender", className: "text-primary" },
};

function Opened({ brief }: { brief: SharedBrief }) {
  const checked = useMemo(() => checkShared(brief), [brief]);
  const [lit, setLit] = useState<string | null>(null);
  const { claimed, found } = checked;
  const bad = claimed - found;
  const good = bad === 0 && claimed > 0;
  const show = (span: Span) => {
    setLit(key(span));
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelector(`[data-mark="${key(span)}"]`)?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  };

  return (
    <>
      <h1 className="text-[clamp(2rem,1.4rem+2.4vw,3.25rem)] leading-[1.05] font-semibold tracking-tight">Project brief</h1>
      <p data-verdict={good ? "holds" : bad > 0 ? "fails" : "none"} className={cn("mt-4 flex items-start gap-2 text-lg font-medium", good ? "text-confirmed" : bad > 0 ? "text-missing" : "text-foreground")}>
        {good ? <Check aria-hidden className="mt-1 size-5 shrink-0" /> : bad > 0 && <X aria-hidden className="mt-1 size-5 shrink-0" />}
        {claimed === 0
          ? "Nothing in this brief is backed by a quote"
          : good
            ? `${claimed === 1 ? "The one quote is" : claimed === 2 ? "Both quotes are" : `All ${claimed} quotes are`} in the message`
            : `${bad} of ${claimed} quotes ${bad === 1 ? "does" : "do"} not hold up`}
      </p>
      <p className="mt-1.5 max-w-[68ch] leading-relaxed text-body">
        Your browser looked them up just now, in the message that came with this link. It cannot tell who wrote that message, so compare it with your own copy.
      </p>

      <div className="mt-10 grid gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div>
          <dl className="border-t">
            {checked.parts.map(({ id, lines }) => (
              <div key={id} data-part={id} className="grid gap-x-6 gap-y-1 border-b py-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
                <dt className="pt-0.5 text-muted-foreground">{DIMENSIONS.find((d) => d.id === id)!.label}</dt>
                <dd className="space-y-3">
                  {lines.length === 0 ? <ToBeConfirmedBadge /> : lines.map((line, i) => <Line key={i} line={line} lit={lit} onLit={setLit} onShow={show} />)}
                </dd>
              </div>
            ))}
          </dl>

          <h2 className="mt-12 text-xl font-semibold tracking-tight">Deliverables checklist</h2>
          <ul className="mt-3 space-y-2 text-base text-foreground">
            {brief.checklist.length === 0 ? <li><ToBeConfirmedBadge /></li> : brief.checklist.map((text, i) => (
              <li key={i} className="flex items-start gap-2.5"><span aria-hidden className="mt-1.5 size-3.5 shrink-0 rounded-[3px] border border-input" />{text}</li>
            ))}
          </ul>

          {brief.questions.length > 0 && (
            <>
              <h2 className="mt-12 text-xl font-semibold tracking-tight">Questions still open</h2>
              <ol className="mt-3 max-w-[64ch] list-decimal space-y-2 pl-5 text-base leading-relaxed text-foreground marker:text-muted-foreground">
                {brief.questions.map((text, i) => <li key={i}>{text}</li>)}
              </ol>
            </>
          )}
        </div>

        <section aria-labelledby="message" className="self-start lg:sticky lg:top-6">
          <div className="sheet rounded-xl px-5 py-4 max-sm:px-4">
            <h2 id="message" className="font-medium">The client’s message</h2>
            <p className="mt-3 max-h-[70dvh] overflow-y-auto font-client text-lg leading-[1.75] break-words whitespace-pre-wrap text-foreground" tabIndex={0}>
              <Message brief={brief} lines={checked.parts.flatMap((p) => p.lines)} lit={lit} onLit={setLit} />
            </p>
          </div>
          {/\[(?:EMAIL|PHONE|NAME)_\d+\]/.test(brief.message) && (
            <p className="mt-3 px-1 leading-relaxed text-body">Labels such as [NAME_1] stand for personal details the sender kept private.</p>
          )}
        </section>
      </div>
    </>
  );
}

const key = ([from, to]: Span) => `${from}-${to}`;

function Line({ line: { text, at, proof }, lit, onLit, onShow }: { line: CheckedLine; lit: string | null; onLit: (key: string | null) => void; onShow: (span: Span) => void }) {
  const { icon: Icon, words, className } = PROOF[proof];
  const active = at !== null && lit === key(at);
  return (
    <div>
      <p className="text-base leading-relaxed text-foreground">{text}</p>
      {at && proof !== "not found" ? (
        <button
          type="button"
          onClick={() => onShow(at)}
          onPointerEnter={(e) => e.pointerType === "mouse" && onLit(key(at))}
          onPointerLeave={(e) => e.pointerType === "mouse" && onLit(null)}
          onFocus={() => onLit(key(at))}
          onBlur={() => onLit(null)}
          className={cn("-ml-1.5 flex min-h-7 items-center gap-1.5 rounded-md px-1.5 text-[0.8125rem] transition-colors hover:bg-selected hover:text-on-selected max-lg:min-h-11", active ? "bg-selected text-on-selected" : className)}
        >
          <Icon aria-hidden className="size-3.5 shrink-0" />
          {words}
          <span className="measure"><span className="sr-only">, characters </span>{at[0] + 1}–{at[1]}</span>
        </button>
      ) : (
        <p className={cn("mt-1 flex items-center gap-1.5 text-[0.8125rem]", className)}><Icon aria-hidden className="size-3.5 shrink-0" />{words}</p>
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
