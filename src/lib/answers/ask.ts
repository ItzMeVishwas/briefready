import { itemText } from "../composer/brief";
import { askedAbout, firstAsked, saysNo } from "../composer/questions";
import { scopeClarity } from "../workspace/clarity";
import { effectiveItems, questionRows, type WorkspaceState } from "../workspace/state";
import { partOf } from "./judge";
import { kindOf } from "./kinds";
import type { Ask } from "./link";

/** A short name for a message, to find the right review again when the answers come back. It is no secret and protects nothing. */
export function refOf(text: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** The ticked questions as the client will meet them, and what the message already settled. Null when there is nothing to ask. */
export function askOf(state: WorkspaceState): Ask | null {
  if (!state.reviewed) return null;
  const items = effectiveItems(state);
  const about = new Map(askedAbout(items, state.reviewed.response.vagueTerms).map((q) => [q.id, items.filter((i) => q.about.includes(i.id))]));
  const questions = questionRows(state).filter((q) => q.included).map(({ id, text }) => {
    const own = about.get(id) ?? [];
    const { form } = kindOf(firstAsked(id), text);
    const part = partOf(firstAsked(id), text, own);
    const things = form === "choice" ? own.map((i) => ({ words: i.sourceQuote!, no: saysNo(i.sourceQuote!), ...(i.dimension !== part && { part: i.dimension }), ...(i.stays && { stays: true as const }) })) : [];
    const extra = own.length > 0 ? own.every((i) => i.status === "Confirmed") : id.startsWith("user-");
    return { id, text, form, part, things, ...(extra && { extra: true as const }) };
  });
  if (questions.length === 0) return null;
  return {
    ref: refOf(state.reviewed.text),
    questions,
    said: items.flatMap((i) => (i.status === "Confirmed" && i.label ? [{ part: i.dimension, text: `${itemText(i)}${i.against || i.reworded ? " (added by the sender)" : ""}` }] : [])),
    settled: scopeClarity(state).parts.flatMap((p) => (p.state === "confirmed" || p.state === "user" ? [p.id] : [])),
  };
}
