import type { DimensionId } from "../dimensions";
import { labelFromQuote, MENTIONED, UNDECIDED } from "../gate/verifier";
import type { ReviewItem, VagueCategory, VagueTerm } from "../schema";

export const PRIORITIES = ["P1", "P2", "P3"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABEL: Record<Priority, string> = {
  P1: "P1 \u2022 Scope",
  P2: "P2 \u2022 Timeline",
  P3: "P3 \u2022 Polish",
};

export interface Question {
  id: string;
  priority: Priority;
  text: string;
}

const PRIORITY: Record<DimensionId, Priority> = {
  deliverables: "P1", features: "P1", content: "P1", responsibilities: "P1", constraints: "P1",
  timeline: "P2",
  done: "P3",
};

const WHEN_MISSING: Record<DimensionId, string> = {
  deliverables: "Which pages or deliverables do you need?",
  features: "What should people be able to do on it, beyond reading the content?",
  content: "Which text, photos and logo files do you already have, and what still needs to be made?",
  timeline: "What date do you need this live, and is that date fixed?",
  responsibilities: "Who on your side will supply material, answer questions and approve the work?",
  constraints: "What budget range should we plan within, and are there tools or platforms we must use?",
  done: "How will you decide the project is finished, and who signs it off?",
};

const PLATFORM = /\b(?:wordpress|shopify|wix|webflow|squarespace|react|next\.?js)\b/i;
const AMOUNT = new RegExp(
  [
    "(?:rs\\.?|inr|usd|eur|gbp|[₹$€£]) ?\\d",
    "budget\\D{0,20}\\d",
    "\\d[\\d,.]*k? budget",
    "\\d ?(?:k|lakhs?|crores?|million|rupees|dollars|euros|pounds|usd|inr|eur|gbp)\\b(?! \\w*(?:users|visitors|people|customers|words|products))",
    "\\d,\\d{2,3}\\b(?! ?(?:users|visitors|people|customers|words|products))",
  ].join("|"),
  "i",
);
const FINISH_LINE =
  /\b(?:(?:done|finished|completed?|successful|success is|happy|accepted) (?:when|once|if|after)|(?:approved|accepted) by|approval (?:by|from)|sign(?:s|ed)?\b.{0,8}\boff|(?:when|once|after|until) .{1,60}\b(?:approve|accept)s?)\b/i;

/** Things with no pages and nothing to click. */
const PRINTED = /^(?:the |an? )?(?:[\w-]+ )?(?:logo|brochure|flyer|poster|banner|business cards?|menu card)s?$/i;

const quoteList = (values: string[]) => {
  const unique = [...new Set(values.map((v) => `"${v.replace(/\s+/g, " ")}"`))];
  return unique.length < 2 ? unique.join("") : `${unique.slice(0, -1).join(", ")} and ${unique.at(-1)}`;
};

/** Builds one focused question per open topic, highest priority first. Fully deterministic. */
export function composeQuestions(items: Array<ReviewItem & { byUser?: boolean }>, vagueTerms: VagueTerm[]): Question[] {
  const questions: Question[] = [];
  const ask = (id: string, priority: Priority, text: string) => questions.push({ id, priority, text });
  const quotes = (list: ReviewItem[]) => quoteList(list.flatMap((i) => (i.sourceQuote ? [i.sourceQuote] : [])));
  const unclear = items.filter((i) => i.status === "Unclear" && i.sourceQuote);
  const isVague = (item: ReviewItem, ...categories: VagueCategory[]) =>
    vagueTerms.some(
      (t) => categories.includes(t.category) && item.span && item.span[0] < t.end && item.span[1] > t.start,
    );
  const vagueWords = (...categories: VagueCategory[]) =>
    quoteList(
      vagueTerms
        .filter((t) => categories.includes(t.category))
        .filter((t) => unclear.some((i) => !i.exclusionFlag && i.span && i.span[0] < t.end && i.span[1] > t.start))
        .map((t) => t.term),
    );

  const excluded = unclear.filter((i) => i.exclusionFlag);
  if (excluded.length > 0) {
    const things = quotes(excluded);
    const several = things.includes('" and "');
    ask("exclusions", "P1", several
      ? `Please confirm whether each of these is in or out of this project: ${things}.`
      : `Please confirm whether ${things} is in or out of this project.`);
  }

  /** Whether something confirmed here really answers the question: the right kind of quote, or a detail the user wrote. */
  const answered = (d: DimensionId, answer: RegExp) =>
    items.some((i) => {
      if (i.dimension !== d || i.status !== "Confirmed") return false;
      const wrote = i.byUser && i.label !== labelFromQuote(i.sourceQuote ?? "");
      return wrote || answer.test(i.sourceQuote ?? "");
    });
  const has = (d: DimensionId) => items.some((i) => i.dimension === d && i.status !== "Missing" && !i.exclusionFlag);
  const deliverables = items.filter((i) => i.dimension === "deliverables" && i.status === "Confirmed");
  if (!has("deliverables")) ask("deliverables-missing", "P1", WHEN_MISSING.deliverables);
  // A logo has no pages, and nobody clicks on a brochure.
  const usable = deliverables.filter((i) => !PRINTED.test((i.label ?? i.sourceQuote ?? "").trim()));
  const onlyPrinted = deliverables.length > 0 && usable.length === 0;
  if (usable.length > 0 && !deliverables.some((i) => /\bpages?\b/i.test(i.label ?? ""))) {
    ask("deliverables-pages", "P1", `Which pages should ${quotes(usable) || "it"} include?`);
  }

  const scopeWords = vagueWords("scope");
  if (scopeWords) ask("scope-vague", "P1", `You described this as ${scopeWords}. What should we leave out to keep it that way?`);

  for (const d of ["features", "content", "responsibilities"] as const) {
    if (!has(d) && !(d === "features" && onlyPrinted)) ask(`${d}-missing`, "P1", WHEN_MISSING[d]);
  }

  const budgetWords = vagueWords("budget");
  if (budgetWords) ask("budget-vague", "P1", `You asked for ${budgetWords}. What budget range does that mean?`);
  else if (!answered("constraints", AMOUNT)) {
    const text = answered("constraints", PLATFORM) ? "What budget range should we plan within?" : WHEN_MISSING.constraints;
    ask("constraints-missing", "P1", text);
  }

  // Written, but not asked for: "maybe a gallery", "our last agency built a shop".
  const doubted = unclear.filter(
    (i) => (i.dimension === "deliverables" || i.dimension === "features") && (i.reason === UNDECIDED || i.reason === MENTIONED),
  );
  if (doubted.length > 0) {
    const things = quotes(doubted);
    ask("wanted", "P1", things.includes('" and "') ? `Do you want each of these in this project: ${things}?` : `Do you want ${things} in this project?`);
  }

  // Anything the reviewer left Unclear that no other question already covers.
  for (const item of unclear) {
    if (item.exclusionFlag || item.dimension === "timeline" || doubted.includes(item)) continue;
    if (isVague(item, "style", "scope", "budget", "urgency", "soft-date")) continue;
    ask(`unclear-${item.id}`, PRIORITY[item.dimension], `You mentioned ${quotes([item])}. What exactly do you need there?`);
  }

  const openDates = unclear.filter((i) => i.dimension === "timeline" && !i.exclusionFlag);
  if (openDates.length > 0) {
    ask("timeline-unclear", "P2", `You wrote ${quotes(openDates)}. What exact launch date should we plan for, and is it fixed?`);
  } else if (!has("timeline")) {
    ask("timeline-missing", "P2", WHEN_MISSING.timeline);
  }

  const styleWords = vagueWords("style");
  if (styleWords) ask("style-vague", "P3", `You asked for ${styleWords}. Can you share two or three sites that get this right?`);
  if (!answered("done", FINISH_LINE)) ask("done-missing", "P3", WHEN_MISSING.done);

  return questions.sort((a, b) => a.priority.localeCompare(b.priority));
}

export type QuestionFormat = "email" | "chat";
export const TONES = ["concise", "warm", "direct"] as const;
export type QuestionTone = (typeof TONES)[number];

/** The words around the questions. The questions themselves are the user's to edit, so a tone never touches them. */
const WORDING: Record<QuestionFormat, Record<QuestionTone, { subject: string | null; opening: string[]; closing: string[] }>> = {
  chat: {
    concise: { subject: null, opening: ["A few questions before we start:"], closing: ["Thanks!"] },
    warm: { subject: null, opening: ["Hi! Quick questions before we start:"], closing: ["Short answers are fine. Thanks!"] },
    direct: {
      subject: null,
      opening: ["Before we can quote this, we need answers to these:"],
      closing: ["Reply here and we will send a brief for your approval."],
    },
  },
  email: {
    concise: {
      subject: "Questions before we start",
      opening: ["Hi,", "A few questions before we start:"],
      closing: ["Thanks,\n[Your name]"],
    },
    warm: {
      subject: "Questions about your project before we start",
      opening: [
        "Hi,",
        "Thank you for your message. To plan this properly, could you help with the points below? The most important ones come first.",
      ],
      closing: ["Short answers are fine. Once we have these, we will send you a brief to approve.", "Best regards,\n[Your name]"],
    },
    direct: {
      subject: "Answers needed before we can quote",
      opening: ["Hi,", "Before we can quote and plan this, we need answers to the points below. They are in order of importance."],
      closing: ["Once these are answered, we will send a brief for your approval.", "Regards,\n[Your name]"],
    },
  },
};

export interface ClientMessage<Q> {
  /** Null for chat, which has no subject line. */
  subject: string | null;
  opening: string[];
  groups: Array<{ priority: Priority; questions: Array<Q & { n: number }> }>;
  closing: string[];
}

/** The message as parts, so the preview and the copied text can never disagree. */
export function composeMessage<Q extends Pick<Question, "priority" | "text">>(
  questions: Q[],
  format: QuestionFormat,
  tone: QuestionTone = "warm",
): ClientMessage<Q> | null {
  const usable = questions.filter((q) => q.text.trim());
  if (usable.length === 0) return null;

  let n = 0;
  const groups = PRIORITIES.flatMap((priority) => {
    const own = usable.filter((q) => q.priority === priority);
    return own.length === 0 ? [] : [{ priority, questions: own.map((q) => ({ ...q, text: q.text.trim(), n: ++n })) }];
  });

  const { subject, opening, closing } = WORDING[format][tone];
  return { subject, opening, groups, closing };
}

export function formatQuestions(
  questions: Array<Pick<Question, "priority" | "text">>,
  format: QuestionFormat,
  tone?: QuestionTone,
): string {
  const message = composeMessage(questions, format, tone);
  if (!message) return "";
  const { subject, opening, groups, closing } = message;
  const lines = groups.map((g) => ({ ...g, text: g.questions.map((q) => `${q.n}. ${q.text}`).join("\n") }));
  return [
    ...(subject ? [`Subject: ${subject}`] : []),
    ...opening,
    ...(format === "chat"
      ? [lines.map((g) => g.text).join("\n")]
      : lines.map((g) => `${PRIORITY_LABEL[g.priority]}\n${g.text}`)),
    ...closing,
  ].join("\n\n");
}
