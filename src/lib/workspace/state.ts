import { z } from "zod";
import { askedBack, clientQuestions, type ClientQuestion } from "../composer/asked";
import { briefText, checklistItems, itemText, type BriefDocument } from "../composer/brief";
import { composeQuestions, PRIORITIES, TONES, type Priority, type Question, type QuestionFormat, type QuestionTone } from "../composer/questions";
import { DIMENSION_IDS, DIMENSIONS, TO_BE_CONFIRMED, type DimensionId } from "../dimensions";
import { hasSubstance, verifySpan } from "../gate/verifier";
import { normalizeText } from "../gate/normalize";
import { reviewResponseSchema, spanSchema, STATUSES, type ReviewItem, type ReviewResponse, type Span, type Status } from "../schema";
import { questionItems } from "./question-items";

/**
 * The review itself is never changed. User decisions are stored beside it and
 * combined on read, so every edit can be traced and undone.
 */
export const stateSchema = z.object({
  draft: z.string(),
  piiOn: z.boolean(),
  names: z.array(z.string()),
  format: z.enum(["email", "chat"]),
  /** The default keeps older saved sessions readable. */
  tone: z.enum(TONES).default("warm"),
  reviewed: z.object({
    text: z.string(),
    response: reviewResponseSchema,
    /** Whether PII Guard was on when this message was sent. The switch may have moved since. */
    guarded: z.boolean().optional(),
  }).nullable(),
  overrides: z.record(
    z.string(),
    z.object({ status: z.enum(STATUSES), label: z.string().optional(), excluded: z.boolean().optional() }),
  ),
  briefEdits: z.partialRecord(z.enum(DIMENSION_IDS), z.string()),
  checklist: z.object({
    edits: z.record(z.string(), z.string()),
    done: z.array(z.string()),
    removed: z.array(z.string()),
    added: z.array(z.object({ id: z.string(), text: z.string() })),
  }),
  questions: z.object({
    edits: z.record(z.string(), z.object({ priority: z.enum(PRIORITIES), text: z.string() })),
    removed: z.array(z.string()),
    added: z.array(z.object({ id: z.string(), priority: z.enum(PRIORITIES), text: z.string() })),
    /** Unticked: still on screen, left out of the message. The default keeps older saved sessions readable. */
    skipped: z.array(z.string()).default([]),
  }),
  /** Words the user picked out of the message for the review. The gate judges them again each time they are read. */
  cited: z.array(z.object({ id: z.string(), dimension: z.enum(DIMENSION_IDS), span: spanSchema })).default([]),
  /** Open points the user has decided to ask the client about. */
  asked: z.array(z.string()).default([]),
  nextId: z.number(),
});
export type WorkspaceState = z.infer<typeof stateSchema>;

const NO_EDITS = {
  overrides: {},
  briefEdits: {},
  checklist: { edits: {}, done: [], removed: [], added: [] },
  questions: { edits: {}, removed: [], added: [], skipped: [] },
  cited: [],
  asked: [],
  nextId: 1,
} satisfies Partial<WorkspaceState>;

export const initialState: WorkspaceState = {
  draft: "", piiOn: true, names: [], format: "email", tone: "warm", reviewed: null, ...NO_EDITS,
};

export type Action =
  | { type: "draft"; text: string }
  | { type: "pii"; on: boolean }
  | { type: "addName"; name: string }
  | { type: "removeName"; name: string }
  | { type: "format"; format: QuestionFormat }
  | { type: "tone"; tone: QuestionTone }
  | { type: "reviewed"; text: string; response: ReviewResponse; guarded?: boolean }
  | { type: "override"; id: string; status: Status; label?: string; excluded?: boolean }
  | { type: "undoOverride"; id: string }
  /** Files words of the message under a part of the review. */
  | { type: "cite"; dimension: DimensionId; span: Span }
  | { type: "uncite"; id: string }
  /** Leaves a point open and makes sure its question goes to the client. */
  | { type: "ask"; id: string }
  | { type: "editBrief"; id: DimensionId; text: string }
  | { type: "toggleCheck"; id: string }
  | { type: "editCheck"; id: string; text: string }
  | { type: "removeCheck"; id: string }
  | { type: "undoRemoveCheck" }
  | { type: "addCheck"; text: string }
  | { type: "toggleQuestion"; id: string }
  | { type: "editQuestion"; id: string; text: string }
  | { type: "removeQuestion"; id: string }
  | { type: "undoRemoveQuestion" }
  | { type: "addQuestion"; priority: Priority; text: string }
  /** Puts back a state from before a new review replaced it. */
  | { type: "restore"; state: WorkspaceState }
  | { type: "clear" };

const without = (ids: string[], id: string) => ids.filter((other) => other !== id);
const omit = <T>(record: Record<string, T>, key: string) =>
  Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

export function reduce(state: WorkspaceState, action: Action): WorkspaceState {
  const { checklist, questions } = state;
  switch (action.type) {
    case "draft":
      return { ...state, draft: action.text };
    case "pii":
      return { ...state, piiOn: action.on };
    case "addName": {
      const name = action.name.trim();
      const known = state.names.some((n) => n.toLowerCase() === name.toLowerCase());
      return name.length < 2 || known ? state : { ...state, names: [...state.names, name] };
    }
    case "removeName":
      return { ...state, names: state.names.filter((n) => n !== action.name) };
    case "format":
      return { ...state, format: action.format };
    case "tone":
      return { ...state, tone: action.tone };
    case "reviewed":
      return { ...state, ...NO_EDITS, reviewed: { text: action.text, response: action.response, guarded: action.guarded ?? state.piiOn } };
    case "override": {
      const item = foundItems(state).find((i) => i.id === action.id);
      if (!item) return state;
      const label = action.label?.trim();
      if (action.status !== "Missing" && !item.label && !label) return state;
      const unchanged = action.status === item.status && !label && action.excluded === undefined;
      const asked = without(state.asked, action.id);
      if (unchanged) return { ...state, asked, overrides: omit(state.overrides, action.id) };
      const override = {
        status: action.status,
        ...(label && { label }),
        ...(action.excluded !== undefined && { excluded: action.excluded }),
      };
      return { ...state, asked, overrides: { ...state.overrides, [action.id]: override } };
    }
    case "undoOverride":
      return { ...state, overrides: omit(state.overrides, action.id) };
    case "cite": {
      const { reviewed } = state;
      const { dimension, span } = action;
      if (!reviewed || span[0] < 0 || span[1] > reviewed.text.length) return state;
      if (!hasSubstance(normalizeText(reviewed.text.slice(...span)).norm)) return state;
      const known = foundItems(state).some((i) => i.dimension === dimension && i.span?.[0] === span[0] && i.span[1] === span[1]);
      if (known) return state;
      return { ...state, nextId: state.nextId + 1, cited: [...state.cited, { id: `pick-${state.nextId}`, dimension, span }] };
    }
    case "uncite":
      return {
        ...state,
        cited: state.cited.filter((c) => c.id !== action.id),
        asked: without(state.asked, action.id),
        overrides: omit(state.overrides, action.id),
      };
    case "ask": {
      if (!foundItems(state).some((i) => i.id === action.id)) return state;
      const next = { ...state, overrides: omit(state.overrides, action.id), asked: [...without(state.asked, action.id), action.id] };
      const question = questionFor(next, action.id);
      if (!question) return next;
      const { skipped, removed } = questions;
      return { ...next, questions: { ...questions, skipped: without(skipped, question.id), removed: without(removed, question.id) } };
    }
    case "editBrief": {
      const text = action.text.trim();
      const same = !text || text === briefText(effectiveItems(state), action.id);
      return {
        ...state,
        briefEdits: same ? omit(state.briefEdits as Record<string, string>, action.id) : { ...state.briefEdits, [action.id]: text },
      };
    }
    case "toggleCheck": {
      const done = checklist.done.includes(action.id)
        ? checklist.done.filter((id) => id !== action.id)
        : [...checklist.done, action.id];
      return { ...state, checklist: { ...checklist, done } };
    }
    case "editCheck": {
      const text = action.text.trim();
      const current = checklistRows(state).find((r) => r.id === action.id);
      if (!text || !current || current.text === text) return state;
      return { ...state, checklist: { ...checklist, edits: { ...checklist.edits, [action.id]: text } } };
    }
    case "removeCheck":
      return { ...state, checklist: { ...checklist, removed: [...checklist.removed, action.id] } };
    case "undoRemoveCheck":
      return { ...state, checklist: { ...checklist, removed: checklist.removed.slice(0, -1) } };
    case "addCheck": {
      const text = action.text.trim();
      if (!text) return state;
      const added = [...checklist.added, { id: `user-${state.nextId}`, text }];
      return { ...state, nextId: state.nextId + 1, checklist: { ...checklist, added } };
    }
    case "toggleQuestion": {
      const skipped = questions.skipped.includes(action.id)
        ? questions.skipped.filter((id) => id !== action.id)
        : [...questions.skipped, action.id];
      return { ...state, questions: { ...questions, skipped } };
    }
    case "editQuestion": {
      const text = action.text.trim();
      const current = questionRows(state).find((q) => q.id === action.id);
      if (!text || !current || current.text === text) return state;
      const edits = { ...questions.edits, [action.id]: { priority: current.priority, text } };
      return { ...state, questions: { ...questions, edits } };
    }
    case "removeQuestion":
      return { ...state, questions: { ...questions, removed: [...questions.removed, action.id] } };
    case "undoRemoveQuestion":
      return { ...state, questions: { ...questions, removed: questions.removed.slice(0, -1) } };
    case "addQuestion": {
      const text = action.text.trim();
      if (!text) return state;
      const added = [...questions.added, { id: `user-${state.nextId}`, priority: action.priority, text }];
      return { ...state, nextId: state.nextId + 1, questions: { ...questions, added } };
    }
    case "restore":
      return action.state;
    case "clear":
      return initialState;
  }
}

/** Whether the user has changed anything that a new review would replace. */
export function hasEdits({ overrides, briefEdits, checklist, questions, cited, asked }: WorkspaceState): boolean {
  return [overrides, briefEdits, cited, asked, ...Object.values(checklist), ...Object.values(questions)].some(
    (part) => Object.keys(part).length > 0,
  );
}

type FoundItem = ReviewItem & {
  /** The user picked these words out of the message. The words are still the client's. */
  picked?: true;
};
export type EffectiveItem = FoundItem & { byUser: boolean };

/** Whether an item is there, or reads as it does, because of the user. */
export const fromUser = ({ byUser, picked }: EffectiveItem) => byUser || Boolean(picked);

/** What the gate found, together with the words the user picked, before any decision of the user's. */
export function foundItems({ reviewed, cited, overrides }: WorkspaceState): FoundItem[] {
  if (!reviewed) return [];
  const { text, response: { items, vagueTerms } } = reviewed;
  if (cited.length === 0) return items;
  const picks = cited.map(({ id, dimension, span }): FoundItem => ({ ...verifySpan(text, dimension, span, vagueTerms), id, picked: true }));
  const filled = new Set(picks.filter((p) => p.status !== "Missing").map((p) => p.dimension));
  // "Not in the message" is no longer true of a part once something has been found for it.
  const outdated = (i: ReviewItem) => filled.has(i.dimension) && i.status === "Missing" && !i.blockedClaim && !overrides[i.id];
  return DIMENSION_IDS.flatMap((id) =>
    [...items.filter((i) => !outdated(i)), ...picks]
      .filter((i) => i.dimension === id)
      .sort((a, b) => (a.span?.[0] ?? text.length) - (b.span?.[0] ?? text.length)),
  );
}

/** Review items with the user's status decisions applied. */
export function effectiveItems(state: WorkspaceState): EffectiveItem[] {
  return foundItems(state).map((item) => {
    const override = state.overrides[item.id];
    if (!override) return { ...item, byUser: false };
    if (override.status === "Missing") {
      return { ...item, status: "Missing", label: null, sourceQuote: null, span: null, exclusionFlag: false, reason: null, byUser: true };
    }
    return {
      ...item,
      status: override.status,
      label: override.label ?? item.label,
      exclusionFlag: override.excluded ?? item.exclusionFlag,
      blockedClaim: null,
      reason: null,
      byUser: true,
    };
  });
}

export interface BriefRow {
  id: DimensionId;
  label: string;
  text: string;
  unresolved: boolean;
  byUser: boolean;
}

export function briefRows(state: WorkspaceState): BriefRow[] {
  const items = effectiveItems(state);
  return DIMENSIONS.map(({ id, label }) => {
    const edit = state.briefEdits[id];
    const text = edit ?? briefText(items, id);
    const touched = items.some((i) => i.dimension === id && i.status === "Confirmed" && fromUser(i));
    return { id, label, text, unresolved: text === TO_BE_CONFIRMED, byUser: edit !== undefined || touched };
  });
}

export interface ChecklistRow {
  id: string;
  text: string;
  done: boolean;
  byUser: boolean;
}

export function checklistRows(state: WorkspaceState): ChecklistRow[] {
  const { edits, done, removed, added } = state.checklist;
  const derived = checklistItems(effectiveItems(state)) as EffectiveItem[];
  return [
    ...derived.map((i) => ({ id: i.id, text: edits[i.id] ?? itemText(i), byUser: fromUser(i) || i.id in edits })),
    ...added.map((a) => ({ id: a.id, text: edits[a.id] ?? a.text, byUser: true })),
  ]
    .filter((r) => !removed.includes(r.id))
    .map((r) => ({ id: r.id, text: r.text, done: done.includes(r.id), byUser: r.byUser }));
}

export interface QuestionRow {
  id: string;
  priority: Priority;
  text: string;
  byUser: boolean;
  /** Whether it goes into the message to the client. */
  included: boolean;
}

export function questionRows(state: WorkspaceState): QuestionRow[] {
  if (!state.reviewed) return [];
  const { edits, removed, added, skipped } = state.questions;
  const derived = composeQuestions(effectiveItems(state), state.reviewed.response.vagueTerms);
  const known = new Set([...derived, ...added].map((q) => q.id));
  const rewritten = Object.entries(edits)
    .filter(([id]) => !known.has(id))
    .map(([id, q]) => ({ id, ...q }));
  return [
    ...derived.map((q) => ({ ...q, byUser: false })),
    ...[...rewritten, ...added].map((q) => ({ ...q, byUser: true })),
  ]
    .map((q) => (edits[q.id] ? { ...q, text: edits[q.id].text, byUser: true } : q))
    .filter((q) => !removed.includes(q.id))
    .map((q) => ({ ...q, included: !skipped.includes(q.id) }))
    .sort((a, b) => a.priority.localeCompare(b.priority));
}

/** What the client asked the user, and whether the reply takes it up. */
export function askedRows(state: WorkspaceState): Array<ClientQuestion & { included: boolean }> {
  if (!state.reviewed) return [];
  return clientQuestions(state.reviewed.text).map((q) => ({ ...q, included: !state.questions.skipped.includes(q.id) }));
}

/** The lines of the reply that answer the client's own questions. */
export function askedLines(state: WorkspaceState): string[] {
  return state.reviewed ? askedBack(state.reviewed.text, askedRows(state).filter((q) => q.included)) : [];
}

/** The question that would settle an open item, whether or not it is in the message now. Null when there is none. */
export function questionFor(state: WorkspaceState, itemId: string): Question | null {
  const items = effectiveItems(state);
  const item = items.find((i) => i.id === itemId);
  if (!state.reviewed || !item) return null;
  return (
    composeQuestions(items, state.reviewed.response.vagueTerms).find((q) =>
      item.sourceQuote ? questionItems(q.text, [item]).length > 0 : q.id === `${item.dimension}-missing`,
    ) ?? null
  );
}

export function briefDocument(state: WorkspaceState): BriefDocument {
  return {
    fields: briefRows(state).map(({ label, text }) => ({ label, text })),
    checklist: checklistRows(state).map(({ text, done }) => ({ text, done })),
    openPoints: effectiveItems(state)
      .filter((i) => i.status === "Unclear")
      .map((i) => {
        const where = DIMENSIONS.find((d) => d.id === i.dimension)!.label;
        const what = i.sourceQuote ? `"${i.sourceQuote.replace(/\s+/g, " ")}"` : i.label;
        return `${what} (${where})${i.exclusionFlag ? ": may be something to leave out" : ""}`;
      }),
  };
}

/** Reads a saved session. Anything unreadable or out of date is ignored. */
export function parseSaved(json: string | null): WorkspaceState | null {
  if (!json) return null;
  try {
    return stateSchema.parse(JSON.parse(json));
  } catch {
    return null;
  }
}
