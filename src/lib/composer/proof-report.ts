import { DIMENSIONS } from "../dimensions";
import { maskPII } from "../pii/masker";
import { briefRows, effectiveItems, type EffectiveItem, type WorkspaceState } from "../workspace/state";
import { gateTrace, traceText } from "../workspace/trace";

/**
 * A record of how the brief was checked, for anyone who was not there. It is written from the review on
 * screen, and adds no claim of its own. Personal details stay hidden while PII Guard is on.
 */
export function proofReport(state: WorkspaceState, hash: string | null): string {
  if (!state.reviewed) return "";
  const { text, response: { telemetry: t, vagueTerms } } = state.reviewed;
  const hideRaw = hider(state);
  const hide = (value: string) => plain(hideRaw(value));
  const items = effectiveItems(state);
  const stopped = t.blockedClaims + t.negatedClaims;

  const line = (item: EffectiveItem): string => {
    const trace = gateTrace(text, item, vagueTerms);
    const checks = trace ? ` ${hide(traceText(trace))}` : "";
    if (item.blockedClaim) return `- Blocked claim: “${hide(item.blockedClaim)}”.${checks}`;
    if (item.span) {
      const [start, end] = item.span;
      return `- “${hide(text.slice(start, end))}”, characters ${start + 1} to ${end}.${item.picked ? " Picked by you." : ""}${checks || ` ${item.status}, decided by you.`}`;
    }
    if (item.leftOff) return `- “${hide(text.slice(...item.leftOff))}”, characters ${item.leftOff[0] + 1} to ${item.leftOff[1]}. You left it off the brief.`;
    if (item.answer) return `- \u201c${hide(item.answer.text)}\u201d. Client\u2019s answer to \u201c${hide(item.answer.question)}\u201d. It came after the message, so it has no position there. ${item.status}${item.byUser ? ", decided by you" : ""}.`;
    if (item.byUser && item.label) return `- ${hide(item.label)}. Added by you, so there is no quote.`;
    return "- Not in the message";
  };

  const facts = [
    `- Message: ${text.length.toLocaleString("en-US")} characters`,
    hash && `- SHA-256 of the message${state.piiOn && hideRaw(text) !== text ? ", with personal details replaced" : ""}: \`${hash}\``,
    `- Engine: ${t.engine}`,
    t.reviewedAt && `- Answered: ${t.reviewedAt.slice(0, 16).replace("T", " ")} UTC`,
    `- Result: ${t.verifiedQuotes} ${t.verifiedQuotes === 1 ? "quote" : "quotes"} found in the message, ${stopped === 1 ? "1 claim blocked or flagged as an exclusion" : `${stopped} claims blocked or flagged as exclusions`}`,
  ];

  return [
    "# Proof report",
    "Every quote below was searched for in the client’s message by fixed rules, not by the AI. A line can only be Confirmed when its exact words are there.",
    facts.filter(Boolean).join("\n"),
    "## The brief",
    briefRows(state)
      .map((row) => `- **${row.label}:** ${row.text.split("\n").map((l) => hide(l) + (row.mine.includes(l) ? " (added by you)" : "")).join("; ")}${row.byUser && !row.added && !row.unresolved ? " (settled by you)" : ""}`)
      .join("\n"),
    "## What was checked",
    ...DIMENSIONS.flatMap(({ id, label }) => [
      `### ${label}`,
      items.filter((i) => i.dimension === id).map(line).join("\n") || "- Not in the message",
    ]),
    "To check a quote yourself, count characters in the original message from 1.",
  ].join("\n\n");
}

export const tidy = (text: string) => text.replace(/\s+/g, " ").trim();
/** Client text is data, so nothing in it may act as formatting. Tokens such as [EMAIL_1] stay readable. */
export const plain = (text: string) => tidy(text).replace(/[\\`*<>]|(?<!\w)_|_(?!\w)|\](?=[([:])/g, "\\$&");
const key = (value: string) => tidy(value).toLowerCase();

/** Swaps personal details for the same tokens the app shows, and leaves everything else as it is. Details found only in the user's own edits get the next ones. */
export function hider(state: WorkspaceState): (text: string) => string {
  if (!state.piiOn || !state.reviewed) return (text) => text;
  const edits = [...effectiveItems(state).flatMap((i) => [i.label, i.blockedClaim]), ...Object.values(state.briefEdits)];
  const { replacements } = maskPII([state.reviewed.text, ...edits.filter(Boolean)].join("\n"), state.names);
  const tokens = new Map(replacements.map((r) => [key(r.value), r.token]));
  return (text) => {
    let shown = "";
    let from = 0;
    for (const r of maskPII(text, state.names).replacements) {
      shown += text.slice(from, r.start) + (tokens.get(key(r.value)) ?? `[${r.kind}]`);
      from = r.end;
    }
    return shown + text.slice(from);
  };
}

/**
 * Identifies the exact message a report is about. While PII Guard is on it is made from the masked text:
 * a phone number has few enough possibilities to be guessed back from a fingerprint of the original.
 * Null where the browser offers no cryptography, such as a page opened over plain http.
 */
export async function fingerprint({ reviewed, piiOn, names }: WorkspaceState): Promise<string | null> {
  if (!reviewed || !globalThis.crypto?.subtle) return null;
  const text = piiOn ? maskPII(reviewed.text, names).masked : reviewed.text;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
