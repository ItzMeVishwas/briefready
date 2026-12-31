"use client";

import { Ban, Check, CircleCheck, CircleDashed, CircleHelp, CirclePlus, MessageCircleQuestion, SearchX, Shuffle, type LucideIcon } from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { AUDIT_WORDS, auditNote, bothRefuse, type Audit, type AuditLine, type AuditPart, type AuditVerdict } from "@/lib/audit/audit";
import { cn } from "@/lib/utils";

/** Icon, word and colour together. These say where words come from, so they never use the three statuses of the review. */
const LOOK: Record<AuditVerdict, { icon: LucideIcon; tone: string }> = {
  found: { icon: CircleCheck, tone: "text-confirmed" },
  scattered: { icon: Shuffle, tone: "text-unclear" },
  vague: { icon: CircleHelp, tone: "text-unclear" },
  partly: { icon: CirclePlus, tone: "text-missing" },
  none: { icon: SearchX, tone: "text-missing" },
  refused: { icon: Ban, tone: "text-missing" },
  open: { icon: CircleDashed, tone: "text-body" },
};
/** Only the words the client said no to are struck, not the wanted ones on the same line. */
const markOf = (verdict: AuditVerdict, { refused }: AuditPart) => (refused ? "evidence-excluded" : verdict === "vague" ? "evidence-unclear" : "evidence-confirmed");

/** Rows further down answer at once: nobody waits for the fortieth line. */
const SHOWN = 14;

interface Props {
  className?: string;
  message: string;
  audit: Audit;
  /** Adds a line to the questions for the client. Without it nothing can be asked from here. */
  ask?: { about: (line: AuditLine) => void; can: (line: AuditLine) => boolean; asked: (line: AuditLine) => boolean };
  /** The heading above the other AI's lines. */
  title: string;
}

/** The client's message beside the brief another AI wrote from it. Pointing at a line shows where its words come from. */
export function AuditBoard({ message, audit, ask, title, className }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const pieces = useMemo(() => cut(message, audit.lines), [message, audit]);

  return (
    <div className={cn("grid items-start gap-x-8 gap-y-6 md:grid-cols-[minmax(0,5fr)_minmax(0,9fr)]", className)}>
      <div className="min-w-0 md:sticky md:top-0">
        <h3 className="mb-2.5 font-medium text-foreground">What your client wrote</h3>
        <p className="letter max-h-[min(26rem,50vh)] overflow-y-auto rounded-xl px-4 py-3.5 font-client text-[1.0625rem] leading-[1.7] whitespace-pre-line text-foreground max-md:max-h-52">
          {pieces.map(({ text, lines, mark }, i) =>
            lines.length === 0 ? <span key={i}>{text}</span> : (
              <mark key={i} className={cn("evidence text-inherit", mark, active !== null && lines.includes(active) && "evidence-active")}>{text}</mark>
            ),
          )}
        </p>
      </div>
      <div className="min-w-0">
        <h3 className="mb-1 font-medium text-foreground">{title}</h3>
        <ol className="@container relative" style={{ "--rows": Math.min(audit.lines.length, SHOWN) } as CSSProperties}>
          {audit.lines.map((line, i) => (
            <li
              key={line.id}
              data-audit={line.verdict}
              onPointerEnter={() => setActive(line.id)}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(line.id)}
              onBlur={() => setActive(null)}
              style={{ "--i": Math.min(i, SHOWN) } as CSSProperties}
              className="read-row border-b py-3 transition-colors duration-150 last:border-b-0 hover:bg-recessed/50"
            >
              <Row line={line} heading={line.section !== (audit.lines[i - 1]?.section ?? null) ? line.section : null} ask={ask} falling={i < SHOWN} />
            </li>
          ))}
          <li aria-hidden role="presentation" className="reads-down" />
        </ol>
      </div>
    </div>
  );
}

function Row({ line, heading, ask, falling }: { line: AuditLine; heading: string | null; ask: Props["ask"]; falling: boolean }) {
  const { verdict, label, parts } = line;
  const { icon: Icon, tone } = LOOK[verdict];
  const says = verdict === "refused" || line.denied || bothRefuse(line) || (verdict === "vague" && line.reason);
  const asked = ask?.asked(line);
  return (
    <>
      {heading && <p className="mb-1 text-sm text-muted-foreground">{heading}</p>}
      <div className="grid gap-x-6 gap-y-1 @xl:grid-cols-[minmax(0,1fr)_17rem]">
        <p className="text-base leading-relaxed break-words text-foreground">
          {label && <span className="text-body">{label}: </span>}
          {parts.map((part, i) => {
            const { text, at, added } = part;
            return at ? <mark key={i} className={cn("evidence found-in text-inherit", markOf(verdict, part))}>{text}</mark>
            : added && verdict !== "open" ? <s key={i} className="strike strike-in text-missing">{falling ? <Falling text={text} /> : text}</s>
            : <span key={i}>{text}</span>;
          })}
        </p>
        <div className="flex min-h-7 items-start justify-between gap-3 text-sm max-lg:items-center">
          <p className={cn("verdict-in @xl:pt-1", tone)}>
            <span className="flex items-start gap-1.5 font-medium">
              <Icon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
              {AUDIT_WORDS[verdict]}
            </span>
            {says && <span className="block pl-5 text-body">{auditNote(line)}</span>}
          </p>
          {ask?.can(line) && (
            <Button variant="ghost" onClick={() => ask.about(line)} disabled={asked} aria-label={asked ? `In your reply: ${line.text}` : `Ask your client: ${line.text}`} className="-my-0.5 h-8 shrink-0 px-2 text-sm text-primary disabled:opacity-100 max-lg:h-11">
              {asked ? <Check aria-hidden /> : <MessageCircleQuestion aria-hidden />}
              {asked ? "In your reply" : "Ask"}
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

/** Made-up words. Each one stays, struck out, and a copy of it falls off the page. */
function Falling({ text }: { text: string }) {
  return text.split(/(\s+)/).map((word, i) =>
    word.trim() === "" ? word : (
      <span key={i} className="relative inline-block">
        {word}
        <span aria-hidden data-falls={word} style={{ "--w": i / 2, "--swing": `${i % 4 < 2 ? 7 + (i % 5) : -6 - (i % 5)}deg`, "--hinge": i % 4 < 2 ? "0%" : "100%" } as CSSProperties} className="falls text-missing after:content-[attr(data-falls)]" />
      </span>
    ),
  );
}

/** The message in pieces, each with the lines that use its words. */
function cut(message: string, lines: AuditLine[]) {
  const used = lines.flatMap(({ id, verdict, parts }) => parts.flatMap((part) => (part.at ? [{ at: part.at, id, mark: markOf(verdict, part) }] : [])));
  const edges = [...new Set([0, message.length, ...used.flatMap(({ at }) => at)])].filter((e) => e <= message.length).sort((a, b) => a - b);
  return edges.slice(0, -1).map((from, i) => {
    const here = used.filter(({ at }) => at[0] <= from && at[1] >= edges[i + 1]);
    // A place that several lines use is marked for the one that found the most wrong with it.
    const mark = ["evidence-excluded", "evidence-unclear", "evidence-confirmed"].find((m) => here.some((h) => h.mark === m));
    return { text: message.slice(from, edges[i + 1]), lines: here.map(({ id }) => id), mark };
  });
}

/** What the check comes to, in one sentence, and the figures nobody gave. */
export function AuditSummary({ audit: { lines, counts, figures, left } }: { audit: Audit }) {
  const made = counts.none + counts.partly;
  const wrong = made + counts.refused;
  return (
    <div>
      <p data-audit-summary className="text-lg leading-snug font-semibold tracking-tight text-balance text-foreground">
        {wrong === 0
          ? "Every line uses only words your client wrote."
          : `${made} of ${lines.length} ${lines.length === 1 ? "line" : "lines"} ${made === 1 ? "says" : "say"} something your client never wrote.${counts.refused > 0 ? ` ${counts.refused} more ${counts.refused === 1 ? "is" : "are"} something your client said no to.` : ""}`}
      </p>
      {figures.length > 0 && (
        <p className="mt-2 leading-loose text-body">
          Figures nobody gave:{" "}
          {figures.map((figure, i) => (
            <span key={figure} className="inline-block"><s className="strike font-medium text-missing">{figure}</s>{i < figures.length - 1 ? ",\u00a0" : ""}</span>
          ))}
        </p>
      )}
      {left > 0 && <p className="mt-2 text-body">Only the first {lines.length} lines were checked. {left} more were left out.</p>}
    </div>
  );
}
