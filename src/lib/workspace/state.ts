import { z } from "../zod";
import { judgeAnswer } from "../answers/judge";
import { answerLine, kindOf, REFUSES } from "../answers/kinds";
import { askedBack, clientQuestions, type ClientQuestion } from "../composer/asked";
import { briefText, checklistItems, itemText, ruledOutBy, STAYS, type BriefDocument } from "../composer/brief";
import { askedAbout, composeQuestions, firstAsked, PRIORITIES, saysNo, TONES, type AskedAbout, type ClientAnswer, type Priority, type Question, type QuestionFormat, type QuestionTone } from "../composer/questions";
import { DIMENSION_IDS, DIMENSIONS, TO_BE_CONFIRMED, type DimensionId } from "../dimensions";
import { createGate, findQuoteSpans, hasSubstance, LEFT_ALONE, verifySpan, type Gate } from "../gate/verifier";
import { isLeftAlone } from "../gate/negation";
import { normalizeText } from "../gate/normalize";
import { sentenceStart } from "../gate/sentences";
import { reviewResponseSchema, spanSchema, STATUSES, type ReviewItem, type ReviewResponse, type Span, type Status } from "../schema";
import { questionItems } from "./question-items";

/** What the client answered. `item` is set when they only said whether those words are in or out. */
const answerSchema = z.object({
  id: z.string(),
  /** The question's id, and the question as the client read it. */
  to: z.string(),
  question: z.string(),
  /** Exactly as the client wrote it. */
  text: z.string(),
  dimension: z.enum(DIMENSION_IDS),
  item: z.string().nullable(),
  choice: z.enum(["in", "out"]).nullable(),
});
export type SavedAnswer = z.infer<typeof answerSchema>;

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
  /** Whether the message to the client carries a link for answering. */
  withLink: z.boolean().default(true),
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
  /** The client's answers, in the order they were added. They are judged again each time they are read. */
  answers: z.array(answerSchema).default([]),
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
  answers: [],
  nextId: 1,
} satisfies Partial<WorkspaceState>;

export const initialState: WorkspaceState = {
  draft: "", piiOn: true, names: [], format: "email", tone: "warm", withLink: true, reviewed: null, ...NO_EDITS,
};

export type Action =
  | { type: "draft"; text: string }
  | { type: "pii"; on: boolean }
  | { type: "addName"; name: string }
  | { type: "removeName"; name: string }
  | { type: "format"; format: QuestionFormat }
  | { type: "tone"; tone: QuestionTone }
  | { type: "withLink"; on: boolean }
  | { type: "reviewed"; text: string; response: ReviewResponse; guarded?: boolean }
  | { type: "override"; id: string; status: Status; label?: string; excluded?: boolean }
  | { type: "undoOverride"; id: string }
  /** Files words of the message under a part of the review. */
  | { type: "cite"; dimension: DimensionId; span: Span }
  | { type: "uncite"; id: string }
  /** Leaves a point open and makes sure its question goes to the client. */
  | { type: "ask"; id: string }
  /** Adds what the client answered. The newest answer to a question stands. */
  | { type: "answers"; answers: Array<Omit<SavedAnswer, "id">> }
  | { type: "removeAnswer"; id: string }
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
    case "withLink":
      return { ...state, withLink: action.on };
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
        // Whoever writes what to do instead takes it in.
        ...((action.excluded !== undefined || (label && item.exclusionFlag)) && { excluded: action.excluded ?? false }),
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
    case "answers": {
      if (!state.reviewed) return state;
      let next = state;
      for (const answer of action.answers) {
        const text = answer.text.trim();
        if (!text) continue;
        const to = firstAsked(answer.to);
        const saved: SavedAnswer = { ...answer, to, text, id: `answer-${next.nextId}` };
        const others = next.answers.filter((a) => a.to !== to || a.item !== answer.item);
        next = {
          ...next,
          nextId: next.nextId + 1,
          answers: [...others, saved],
          // The client has spoken since the user decided about these words.
          overrides: answer.item ? omit(next.overrides, answer.item) : next.overrides,
        };
        const own = next.briefEdits[answer.dimension];
        const line = foundItems(next).find((i) => i.id === (answer.item ?? saved.id) && i.status === "Confirmed");
        if (own !== undefined && line) next = { ...next, briefEdits: { ...next.briefEdits, [answer.dimension]: `${own}\n${itemText(line)}` } };
      }
      return next;
    }
    case "removeAnswer":
      return { ...state, answers: state.answers.filter((a) => a.id !== action.id), overrides: omit(state.overrides, action.id), asked: without(state.asked, action.id) };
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
export function hasEdits({ overrides, briefEdits, checklist, questions, cited, asked, answers }: WorkspaceState): boolean {
  return [overrides, briefEdits, cited, asked, answers, ...Object.values(checklist), ...Object.values(questions)].some(
    (part) => Object.keys(part).length > 0,
  );
}

type FoundItem = ReviewItem & {
  /** The user picked these words out of the message. The words are still the client's. */
  picked?: true;
  /** The client wants this kept the way it is, which is not the same as leaving it out. */
  stays?: true;
  /** The client settled this after the message. */
  answer?: ClientAnswer & { id: string };
  /** The message refuses it, and the client asked for it later. */
  takenBack?: true;
};
export type EffectiveItem = FoundItem & {
  byUser: boolean;
  /** The client ruled this out, and the user took it in all the same. */
  against?: true;
  /** The user put it in words of their own. */
  reworded?: true;
  /** The user left these words off the brief. They are still in the message, at this place. */
  leftOff?: Span;
};

/** Whether an item is there, or reads as it does, because of the user. */
export const fromUser = ({ byUser, picked }: EffectiveItem) => byUser || Boolean(picked);

/** Whether the user put it into the brief. Settling what the client left open does not make it theirs. */
export const isAdded = ({ picked, against, reworded }: EffectiveItem) => Boolean(picked || against || reworded);

/** What the gate found in the message, together with the words the user picked out of it. */
function citedItems({ reviewed, cited, overrides }: WorkspaceState): FoundItem[] {
  if (!reviewed) return [];
  const { text, response: { vagueTerms } } = reviewed;
  const items = reviewed.response.items.map((i): FoundItem => (i.reason === LEFT_ALONE ? { ...i, stays: true } : i));
  if (cited.length === 0) return items;
  const picks = cited.map(({ id, dimension, span }): FoundItem => ({ ...verifySpan(text, dimension, span, vagueTerms), id, picked: true, ...(isLeftAlone(text, span) && { stays: true as const }) }));
  const filled = new Set(picks.filter((p) => p.status !== "Missing").map((p) => p.dimension));
  // "Not in the message" is no longer true of a part once something has been found for it.
  const outdated = (i: ReviewItem) => filled.has(i.dimension) && i.status === "Missing" && !i.blockedClaim && !overrides[i.id];
  return DIMENSION_IDS.flatMap((id) =>
    [...items.filter((i) => !outdated(i)), ...picks]
      .filter((i) => i.dimension === id)
      .sort((a, b) => (a.span?.[0] ?? text.length) - (b.span?.[0] ?? text.length)),
  );
}

/** The questions as they stood before the client answered any. */
const firstQuestions = (state: WorkspaceState): AskedAbout[] => (state.reviewed ? askedAbout(citedItems(state), state.reviewed.response.vagueTerms) : []);

const CHANGED = "The client says this has changed. Ask what they want instead.";

/** What the client's answers do to the review. Nothing in the message is rewritten, and an open answer settles nothing. */
function withAnswers(state: WorkspaceState): { items: FoundItem[]; replaced: FoundItem[] } {
  const items = citedItems(state);
  if (state.answers.length === 0) return { items, replaced: [] };
  const questions = firstQuestions(state);
  const written = state.answers.filter((a) => !a.choice).map((a): FoundItem & { answer: NonNullable<FoundItem["answer"]> } => {
    const { status, reason } = judgeAnswer(a.to, a.text, a.question);
    const label = answerLine(a.to, a.question, a.text, questions.find((q) => q.id === a.to));
    return {
      id: a.id, dimension: a.dimension, status, label, sourceQuote: null, span: null, exclusionFlag: false, blockedClaim: null, reason,
      answer: { id: a.id, to: a.to, question: a.question, text: a.text, choice: null },
    };
  });
  const clear = new Map(written.filter((i) => i.status === "Confirmed").map((i) => [i.answer.to, i.answer]));
  const answeredParts = new Set(written.map((i) => i.dimension));
  const replaced: FoundItem[] = [];

  const settled = items.flatMap((item): FoundItem[] => {
    const choice = state.answers.find((a) => a.choice && a.item === item.id);
    if (choice) {
      const answer = { id: choice.id, to: choice.to, question: choice.question, text: choice.text, choice: choice.choice };
      if (choice.choice === "in" && saysNo(item.sourceQuote ?? "")) return [{ ...item, status: "Unclear", reason: CHANGED, answer }];
      return [{ ...item, status: "Confirmed", exclusionFlag: choice.choice === "out", reason: null, blockedClaim: null, answer, ...(item.exclusionFlag && choice.choice === "in" && { takenBack: true as const }) }];
    }
    if (item.status === "Missing" && !item.blockedClaim && !state.overrides[item.id] && answeredParts.has(item.dimension)) return [];
    // One word may be open while another in the same quote is settled, so every question about it has to be answered.
    const about = questions.filter((q) => q.about.includes(item.id) && item.status === "Unclear");
    if (about.length === 0 || !about.every((q) => clear.has(q.id))) return [item];
    // "modern" on its own is said again in front of its explanation. "Modern website" is not.
    const repeated = about.some((q) => q.words.includes(`"${item.sourceQuote?.replace(/\s+/g, " ")}"`));
    if (!repeated && about.some((q) => kindOf(q.id).explains)) return [{ ...item, status: "Confirmed", reason: null, answer: clear.get(about[0].id) }];
    replaced.push(item);
    return [];
  });
  return {
    replaced,
    items: DIMENSION_IDS.flatMap((id) => [...settled, ...written].filter((i) => i.dimension === id)),
  };
}

/** The review with the client's answers in it, before any decision of the user's. */
export const foundItems = (state: WorkspaceState): FoundItem[] => withAnswers(state).items;

/** Places in the message that a clear answer has taken over, such as "next week" once there is a date. */
export const replacedSpans = (state: WorkspaceState): Span[] => withAnswers(state).replaced.flatMap((i) => (i.span ? [i.span] : []));

/** Review items with the user's status decisions applied. */
export function effectiveItems(state: WorkspaceState): EffectiveItem[] {
  return foundItems(state).map((item) => {
    const override = state.overrides[item.id];
    if (!override) return { ...item, byUser: false };
    if (override.status === "Missing") {
      return { ...item, status: "Missing", label: null, sourceQuote: null, span: null, exclusionFlag: false, reason: null, byUser: true, ...(item.span && { leftOff: item.span }) };
    }
    const label = override.label ?? item.label;
    const exclusionFlag = override.excluded ?? item.exclusionFlag;
    return {
      ...item,
      status: override.status,
      label,
      exclusionFlag,
      blockedClaim: null,
      reason: null,
      byUser: true,
      ...(item.exclusionFlag && !exclusionFlag && { against: true as const }),
      ...(label !== item.label && { reworded: true as const }),
    };
  });
}

export interface BriefRow {
  id: DimensionId;
  label: string;
  text: string;
  unresolved: boolean;
  byUser: boolean;
  /** The lines the user put in here. Only settling what the review found adds nothing. */
  mine: string[];
  added: boolean;
  /** Those of them that the message does not say, or that it rules out. */
  own: string[];
  /** The client's answers behind this line. */
  answers: ClientAnswer[];
}

/** Words the user wrote can still be the client's own, so what counts is whether the message says them, and says them as the line does: "blog" is not in "don't include a blog". */
const HAS_NO = /(?<![\p{L}])(?:no|not|don['\u2019]?t|without|never|skip|avoid|exclude)(?![\p{L}-])|n['\u2019]t(?![\p{L}])/iu;
function isWrittenByHand(state: WorkspaceState) {
  const message = state.reviewed?.text ?? "";
  const refused = foundItems(state).flatMap((i) => (i.exclusionFlag && i.span ? [i.span] : []));
  let gate: Gate | undefined;
  const isRefused = (span: Span) =>
    refused.some(([start, end]) => span[0] < end && span[1] > start) || (gate ??= createGate(message, [])).verifySpan("features", span).exclusionFlag;
  return (line: string) => {
    const refusal = ruledOutBy(line);
    const spans = findQuoteSpans(message, refusal ?? line);
    // "No blog" says so itself, and so does "There is no parking" when the client's sentence begins there. "Gallery without captions" does not, after "we don't want a".
    if (refusal === null && saysNo(line.trim())) return spans.length === 0;
    if (refusal === null && HAS_NO.test(line) && spans.some(([start]) => !message.slice(sentenceStart(message, start), start).trim())) return false;
    if (line.trim().startsWith(STAYS)) return !spans.some((span) => isLeftAlone(message, span));
    return !spans.some((span) => isRefused(span) === (refusal !== null));
  };
}

export function briefRows(state: WorkspaceState): BriefRow[] {
  const items = effectiveItems(state);
  const byHand = isWrittenByHand(state);
  return DIMENSIONS.map(({ id, label }) => {
    const edit = state.briefEdits[id];
    const text = edit ?? briefText(items, id);
    const settled = items.filter((i) => i.dimension === id && i.status === "Confirmed" && i.label);
    const touched = settled.some(fromUser);
    const answers = edit !== undefined ? [] : items.flatMap((i) => (i.dimension === id && i.status === "Confirmed" && i.answer && !i.byUser ? [i.answer] : []));
    const [unresolved, byUser] = [text === TO_BE_CONFIRMED, edit !== undefined || touched];
    const theirs = new Set(settled.filter((i) => !isAdded(i)).map((i) => itemText(i).trim()));
    const against = new Set(settled.filter((i) => i.against).map((i) => itemText(i).trim()));
    const mine = byUser && !unresolved ? text.split("\n").filter((l) => l.trim() && !theirs.has(l.trim())) : [];
    const own = mine.filter((l) => against.has(l.trim()) || byHand(l));
    return { id, label, text, unresolved, byUser, mine, added: mine.length > 0, own, answers };
  });
}

export interface ChecklistRow {
  id: string;
  text: string;
  done: boolean;
  byUser: boolean;
}

/** What an edited part of the brief now calls its things, or null for one that was taken out. Where it is not clear which line became which, nothing changes. */
function renamedInBrief(state: WorkspaceState, items: EffectiveItem[]): Map<string, string | null> {
  return new Map(
    Object.entries(state.briefEdits).flatMap(([dimension, text]): Array<[string, string | null]> => {
      const now = (text ?? "").split("\n").map((l) => l.trim()).filter((l) => l && l !== TO_BE_CONFIRMED);
      const gone = items.filter((i) => {
        if (i.dimension !== dimension || i.status !== "Confirmed" || !i.label) return false;
        const at = now.indexOf(itemText(i).trim());
        if (at >= 0) now.splice(at, 1);
        return at < 0;
      });
      if (now.length === 0) return gone.map((i) => [i.id, null]);
      return gone.length === now.length ? gone.map((i, k) => [i.id, now[k]]) : [];
    }),
  );
}

export function checklistRows(state: WorkspaceState): ChecklistRow[] {
  const { edits, done, removed, added } = state.checklist;
  const isWork = ({ answer, span }: EffectiveItem) => !answer || span !== null || (kindOf(answer.to, answer.question).work && !REFUSES.test(answer.text));
  const items = effectiveItems(state);
  const renamed = renamedInBrief(state, items);
  // What an edited line now rules out is no task.
  const isGone = (i: EffectiveItem) => !(i.id in edits) && renamed.has(i.id) && (renamed.get(i.id) === null || ruledOutBy(renamed.get(i.id)!) !== null);
  const derived = (checklistItems(items) as EffectiveItem[]).filter((i) => isWork(i) && !isGone(i));
  return [
    ...derived.map((i) => ({ id: i.id, text: edits[i.id] ?? renamed.get(i.id) ?? itemText(i), byUser: fromUser(i) || i.id in edits || renamed.has(i.id) })),
    ...added.map((a) => ({ id: a.id, text: edits[a.id] ?? a.text, byUser: true })),
  ]
    .filter((r) => !removed.includes(r.id))
    .map((r) => ({ id: r.id, text: r.text, done: done.includes(r.id), byUser: r.byUser }));
}

/** What a line of the checklist owes to the user: they put it there, or they settled what the client had left open. */
export function checklistTag(state: WorkspaceState) {
  const items = new Map(effectiveItems(state).map((i) => [i.id, i]));
  return ({ id, text, byUser }: ChecklistRow): "added" | "settled" | null => {
    const item = items.get(id);
    if (!item || isAdded(item) || text !== itemText(item)) return "added";
    return byUser ? "settled" : null;
  };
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
  const answered = new Set(state.answers.filter((a) => !a.choice).map((a) => a.to));
  const known = new Set([...derived, ...added].map((q) => q.id));
  const rewritten = Object.entries(edits)
    .filter(([id]) => !known.has(id))
    .map(([id, q]) => ({ id, ...q }));
  return [
    ...derived.map((q) => ({ ...q, byUser: false })),
    ...[...rewritten, ...added].map((q) => ({ ...q, byUser: true })),
  ]
    .map((q) => (edits[q.id] ? { ...q, text: edits[q.id].text, byUser: true } : q))
    .filter((q) => !removed.includes(q.id) && !answered.has(q.id))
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
  return composeQuestions(items, state.reviewed.response.vagueTerms).find((q) => asksAbout(q, item)) ?? null;
}

const asksAbout = (question: Question, item: EffectiveItem) =>
  item.sourceQuote ? questionItems(question.text, [item]).length > 0 : question.id === `${item.dimension}-missing`;

/**
 * What the reply asks about each open item, in the words the reply uses now. A question about several items is given
 * to the last of them, so it is only read once.
 */
export function asksByItem(state: WorkspaceState): Record<string, string> {
  if (!state.reviewed) return {};
  const items = effectiveItems(state);
  const composed = composeQuestions(items, state.reviewed.response.vagueTerms);
  const inReply = new Map(questionRows(state).map((q) => [q.id, q.text]));
  const last = new Map<string, string>();
  for (const item of items) {
    const question = item.status !== "Confirmed" && composed.find((q) => asksAbout(q, item));
    if (question && inReply.has(question.id)) last.set(question.id, item.id);
  }
  return Object.fromEntries([...last].map(([question, item]) => [item, inReply.get(question)!]));
}

export function briefDocument(state: WorkspaceState): BriefDocument {
  const byHand = isWrittenByHand(state);
  const tagOf = checklistTag(state);
  const against = new Set(effectiveItems(state).flatMap((i) => (i.against ? [i.id] : [])));
  const fields = briefRows(state).map(({ label, text, own }) => ({ label, text, own }));
  const checklist = checklistRows(state).map((row) => ({ text: row.text, done: row.done, own: tagOf(row) === "added" && (against.has(row.id) || byHand(row.text)) }));
  const own = [...fields.flatMap((f) => f.own), ...checklist.flatMap((c) => (c.own ? [c.text] : []))];
  return {
    fields,
    checklist,
    ...(own.some((l) => findQuoteSpans(state.reviewed?.text ?? "", ruledOutBy(l) ?? l).length > 0) && { opposed: true }),
    openPoints: effectiveItems(state)
      .filter((i) => i.status === "Unclear")
      .map((i) => {
        const where = DIMENSIONS.find((d) => d.id === i.dimension)!.label;
        const own = i.sourceQuote ?? i.answer?.text;
        const what = own ? `"${own.replace(/\s+/g, " ")}"` : i.label;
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
