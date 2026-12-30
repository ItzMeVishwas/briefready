import { askedAbout, composeQuestions, firstAsked } from "../composer/questions";
import { normalizeText } from "../gate/normalize";
import type { HistoryEntry } from "../workspace/history";
import { effectiveItems, foundItems, type SavedAnswer, type WorkspaceState } from "../workspace/state";
import { refOf } from "./ask";
import { judgeAnswer, partOf, type Verdict } from "./judge";
import { isOwn, kindOf } from "./kinds";
import type { Reply } from "./link";

export { refOf };

export interface PlacedAnswer {
  answer: Omit<SavedAnswer, "id">;
  /** Whether this review asked the question. Otherwise the user says where the answer belongs. */
  known: boolean;
  /** The words it is about, when the client only chose between in and out. */
  thing: string | null;
  verdict: Verdict;
  /** The same answer is already in the brief. */
  added: boolean;
}

const same = (a: string, b: string) => normalizeText(a).norm.trim() === normalizeText(b).norm.trim();

/**
 * Puts each answer next to the question this review asked. A link can come from anyone, so the question, the part of the
 * brief and the item all come from the review here. Only the client's own words are taken from the link.
 */
export function placeAnswers(state: WorkspaceState, reply: Reply): PlacedAnswer[] {
  if (!state.reviewed) return reply.answers.map((a) => ({ answer: { to: a.id, question: a.question, text: a.text, dimension: "constraints", item: null, choice: null }, known: false, thing: a.thing, verdict: judgeAnswer(a.id, a.text, a.question), added: false }));
  const { vagueTerms } = state.reviewed.response;
  const before = { ...state, answers: [] };
  const found = foundItems(before);
  const asked = [...askedAbout(effectiveItems(before), vagueTerms), ...askedAbout(found, vagueTerms)];
  const again = composeQuestions(effectiveItems(state), vagueTerms);

  return reply.answers.map(({ id, question, text, thing, choice }): PlacedAnswer => {
    const to = firstAsked(id);
    const own = asked.find((q) => q.id === to);
    const added = state.questions.added.find((q) => q.id === to);
    const edited = state.questions.edits[id]?.text;
    const repeated = id === to ? undefined : again.find((q) => q.id === id)?.text;
    const ours = edited ?? repeated ?? added?.text ?? own?.text ?? null;
    // These ids are counted within one review, so the words have to agree as well.
    const counted = to.startsWith("unclear-") || !isOwn(to);
    const items = found.filter((i) => own?.about.includes(i.id));
    const item = thing === null ? undefined : (items.find((i) => i.sourceQuote && same(i.sourceQuote, thing)) ?? found.find((i) => i.status !== "Missing" && i.sourceQuote && same(i.sourceQuote, thing)));
    const isChoice = kindOf(to).form === "choice";
    const known = isChoice ? Boolean(item && choice) : ours !== null && (!counted || same(ours, question));
    const answer: PlacedAnswer["answer"] = {
      to: known ? to : `other-${to}`,
      question: known && ours ? ours : question,
      text,
      dimension: known && item ? item.dimension : partOf(to, question, known ? items : []),
      item: known && item ? item.id : null,
      choice: known && item ? choice : null,
    };
    return {
      answer, known, thing,
      verdict: judgeAnswer(answer.to, text, answer.question),
      added: state.answers.some((a) => a.to === answer.to && a.item === answer.item && a.text === text.trim() && a.choice === answer.choice),
    };
  });
}

/** The saved review a link belongs to, if this browser has it. */
export const findReview = (ref: string, history: HistoryEntry[]): HistoryEntry | undefined => history.find((e) => refOf(e.reviewed.text) === ref);
