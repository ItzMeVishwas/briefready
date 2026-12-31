import { DIMENSIONS } from "../dimensions";
import { briefRows, effectiveItems, fromUser, questionRows, type WorkspaceState } from "../workspace/state";
import { itemText } from "./brief";
import { hider, plain } from "./proof-report";

/**
 * Everything the review proved and everything it did not, once as Markdown for people and once as JSON for
 * software. Both are written from the review on screen and add no claim of their own. Characters are counted
 * from 1 and both ends are included. Personal details stay hidden while PII Guard is on.
 */
function collect(state: WorkspaceState) {
  const { text, response } = state.reviewed!;
  const hide = hider(state);
  const items = effectiveItems(state);
  const rows = briefRows(state);
  const quote = (span: readonly [number, number]) => hide(text.slice(...span));
  const parts = DIMENSIONS.map(({ id, label }) => {
    const row = rows.find((r) => r.id === id)!;
    const own = items.filter((i) => i.dimension === id);
    const rewritten = state.briefEdits[id] !== undefined;
    const proven = own.filter((i) => i.status === "Confirmed" && i.label && !i.exclusionFlag);
    const lines = rewritten && !row.unresolved ? row.text.split("\n").filter((l) => l.trim()) : rewritten ? [] : proven.map(itemText);
    const yours = lines.filter((l) => row.mine.includes(l));
    return {
      part: label,
      lines: lines.map(hide),
      addedByYou: yours.length > 0,
      // Named one by one only where the client's own lines stand beside them.
      yourLines: yours.length < lines.length ? yours.map(hide) : [],
      settledByYou: (rewritten || proven.some(fromUser)) && yours.length === 0,
      fromAnswers: !rewritten && proven.some((i) => i.answer && !i.byUser),
      // A line the user rewrote settles its part, whatever the message left open.
      open: rewritten && !row.unresolved ? [] : own.filter((i) => i.status === "Unclear" && !i.exclusionFlag),
      excludes: own.some((i) => i.exclusionFlag),
      leftOff: own.some((i) => i.leftOff),
    };
  });

  return {
    telemetry: response.telemetry,
    characters: text.length,
    detailsHidden: hide(text) !== text,
    confirmedScope: parts.filter((p) => p.lines.length > 0).map(({ part, lines, addedByYou, yourLines, settledByYou, fromAnswers }) => ({ part, lines, addedByYou, ...(yourLines.length > 0 && { yourLines }), ...(settledByYou && { settledByYou }), ...(fromAnswers && { fromAnswers }) })),
    ...(state.answers.length > 0 && {
      answers: state.answers.flatMap((a) => {
        const item = items.find((i) => i.answer?.id === a.id && (i.id === a.id || i.id === a.item));
        const of = a.item && item?.sourceQuote ? `${hide(item.sourceQuote)}: ` : "";
        return item ? [{ question: hide(a.question), answer: of + hide(a.text), part: DIMENSIONS.find((d) => d.id === a.dimension)!.label, status: item.status }] : [];
      }),
    }),
    toBeConfirmed: parts
      .filter((p) => p.lines.length === 0 || p.open.length > 0)
      .map(({ part, open, excludes, leftOff }) => ({
        part,
        reason: open.length > 0 ? ("unclear" as const) : excludes ? ("only exclusions" as const) : leftOff ? ("left off by you" as const) : ("not in the message" as const),
        quotes: open.map((i) => (i.span ? quote(i.span) : hide(i.label ?? ""))),
      })),
    exclusions: items
      .filter((i) => i.exclusionFlag)
      .map((i) => ({ quote: i.span ? quote(i.span) : hide(i.label ?? ""), confirmedByYou: i.status === "Confirmed" && !(i.answer && !i.byUser), ...(i.answer && !i.byUser && { confirmedByClient: true }) })),
    quotes: items
      .flatMap((i) => (i.span ? [{ ...i, span: i.span }] : []))
      .sort((a, b) => a.span[0] - b.span[0])
      .map((i) => ({
        text: quote(i.span),
        from: i.span[0] + 1,
        to: i.span[1],
        part: DIMENSIONS.find((d) => d.id === i.dimension)!.label,
        status: i.status,
        exclusionFlag: i.exclusionFlag,
        setByYou: fromUser(i),
      })),
    blockedClaims: items.flatMap((i) => (i.blockedClaim ? [hide(i.blockedClaim)] : [])),
    questions: questionRows(state)
      .filter((q) => q.included)
      .map((q, i) => ({ rank: i + 1, priority: q.priority, text: hide(q.text) })),
  };
}

const quoted = (text: string) => `\u201c${plain(text)}\u201d`;
const together = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);
const bullets = (lines: string[], none: string) => (lines.length > 0 ? lines : [none]).map((l) => `- ${l}`).join("\n");

export function briefMarkdown(state: WorkspaceState): string {
  if (!state.reviewed) return "";
  const { telemetry, ...brief } = collect(state);
  const when = telemetry.reviewedAt ? ` on ${telemetry.reviewedAt.slice(0, 16).replace("T", " ")} UTC` : "";
  const reason = ({ reason, quotes }: (typeof brief.toBeConfirmed)[number]) =>
    reason === "unclear"
      ? `${together(quotes.map(quoted))} ${quotes.length === 1 ? "is" : "are"} too open to plan on`
      : reason === "only exclusions" ? "the message only says what to leave out" : reason;

  return [
    "# Project brief",
    `Reviewed by BriefReady (${telemetry.engine})${when}. A line without \u201cadded by you\u201d is backed by the client\u2019s exact words${brief.answers?.length ? ", from the message or from their answers" : ""}.${brief.confirmedScope.some((p) => "settledByYou" in p) ? " \u201cSettled by you\u201d marks a part you decided on, in the client\u2019s own words." : ""}`,
    `## Confirmed scope\n\n${bullets(
      brief.confirmedScope.map(({ part, lines, addedByYou, yourLines = lines, settledByYou, fromAnswers }) => {
        const said = lines.map((l) => plain(l) + (addedByYou && yourLines.includes(l) ? " (added by you)" : ""));
        return `**${part}:** ${said.join("; ")}${fromAnswers ? " (with the client\u2019s answers)" : ""}${settledByYou ? " (settled by you)" : ""}`;
      }),
      "Nothing is confirmed yet",
    )}`,
    `## To be confirmed\n\n${bullets(brief.toBeConfirmed.map((gap) => `**${gap.part}:** ${reason(gap)}`), "Nothing is open")}`,
    `## Exclusions\n\n${bullets(
      brief.exclusions.map((e) => `${quoted(e.quote)}, ${"confirmedByClient" in e ? "confirmed by the client" : e.confirmedByYou ? "confirmed by you" : "to be confirmed with the client"}`),
      "None in the message",
    )}`,
    `## Verbatim quotes\n\nCharacters are counted from 1 in the original message, and both ends are included.\n\n${bullets(
      brief.quotes.map((q) => `${quoted(q.text)} [${q.from}\u2013${q.to}], ${q.status}${q.exclusionFlag ? ", Exclusion flag" : ""}${q.setByYou ? ", set by you" : ""}`),
      "No quotes",
    )}`,
    ...(brief.answers?.length
      ? [`## Answers from the client\n\nAs you received them. They came after the message, so they have no position in it.\n\n${bullets(brief.answers.map((a) => `${plain(a.question)} ${quoted(a.answer)}, ${a.status}`), "")}`]
      : []),
    `## Questions for the client\n\n${
      brief.questions.map((q) => `${q.rank}. **${q.priority}** ${plain(q.text)}`).join("\n") || "- None selected"
    }`,
  ].join("\n\n");
}

/** `hash` is the fingerprint of the message, or null where the browser cannot make one. */
export function jsonReceipt(state: WorkspaceState, hash: string | null): string {
  if (!state.reviewed) return "";
  const { telemetry, characters, detailsHidden, ...brief } = collect(state);
  return JSON.stringify(
    {
      format: "briefready-receipt",
      version: 1,
      engine: telemetry.engine,
      reviewedAt: telemetry.reviewedAt ?? null,
      message: { characters, sha256: hash, detailsHidden },
      offsets: "Characters counted from 1. Both ends are included.",
      ...brief,
    },
    null,
    2,
  );
}
