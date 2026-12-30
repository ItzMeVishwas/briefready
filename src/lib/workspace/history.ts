import { z } from "../zod";
import { maskPII } from "../pii/masker";
import { STATUSES } from "../schema";
import { effectiveItems, initialState, stateSchema, type WorkspaceState } from "./state";

export const HISTORY_LIMIT = 5;

/** One past review with the user's edits. The settings (PII Guard, hidden names, tone) are not part of it. */
const entrySchema = stateSchema
  .pick({ overrides: true, briefEdits: true, checklist: true, questions: true, cited: true, asked: true, answers: true, nextId: true })
  .extend({ reviewed: stateSchema.shape.reviewed.unwrap(), at: z.number() });
export type HistoryEntry = z.infer<typeof entrySchema>;

/** Adds the review on screen, or updates its entry. `fresh` is for a new answer, which moves it to the top. */
export function remember(list: HistoryEntry[], state: WorkspaceState, now: number, fresh: boolean): HistoryEntry[] {
  const { reviewed, overrides, briefEdits, checklist, questions, cited, asked, answers, nextId } = state;
  if (!reviewed) return list;
  const known = list.find((e) => e.reviewed.text === reviewed.text);
  const entry = { reviewed, overrides, briefEdits, checklist, questions, cited, asked, answers, nextId, at: known && !fresh ? known.at : now };
  if (known && !fresh) return list.map((e) => (e === known ? entry : e));
  return [entry, ...list.filter((e) => e !== known)].slice(0, HISTORY_LIMIT);
}

/** Puts a past review on screen, under the settings in force now. */
export function openEntry(state: WorkspaceState, entry: HistoryEntry): WorkspaceState {
  const { reviewed, overrides, briefEdits, checklist, questions, cited, asked, answers, nextId } = entry;
  return { ...state, reviewed, overrides, briefEdits, checklist, questions, cited, asked, answers, nextId, draft: reviewed.text };
}

const MINUTE = 60_000;
function age(ms: number): string {
  const minutes = Math.floor(ms / MINUTE);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} days ago`;
}

export function describeEntry(entry: HistoryEntry, now: number, guard?: Pick<WorkspaceState, "piiOn" | "names">): { title: string; note: string } {
  const { text } = entry.reviewed;
  const shown = guard?.piiOn ? maskPII(text, guard.names).masked : text;
  const items = effectiveItems(openEntry(initialState, entry));
  const counts = STATUSES.filter((s) => s !== "Missing").map((s) => `${items.filter((i) => i.status === s).length} ${s}`);
  return { title: shown.replace(/\s+/g, " ").trim(), note: [...counts, age(now - entry.at)].join(", ") };
}

/** Reads the saved list. An entry that is broken or out of date is left out, and the others stay. */
export function parseHistory(json: string | null): HistoryEntry[] {
  try {
    const list: unknown = JSON.parse(json || "[]");
    if (!Array.isArray(list)) return [];
    return list.flatMap((entry) => entrySchema.safeParse(entry).data ?? []).slice(0, HISTORY_LIMIT);
  } catch {
    return [];
  }
}
