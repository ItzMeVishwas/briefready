import type { DimensionId } from "../dimensions";
import { namesPages } from "../fallback/rulesOnly";
import { FINISH_LINE } from "../filing";
import { labelFromQuote, LEFT_OUT, MENTIONED, UNDECIDED } from "../gate/verifier";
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
const SIGNS_OFF = /\b(?:sign(?:s|ed|ing)?[- ]?(?:it |this |them )?off|approv(?:e|es|ed|al)|final say)\b/i;
const STARTS_WITH_NO = /^(?:please |pls )?(?:(?:we|i|you) (?:really )?)?(?:hate|dislike|don['\u2019]?t|do not|no|not|without|skip|exclude|avoid|never|leave out|drop|remove|live without)\b/i;

/** "We have a Figma but it's outdated, please don't use it" */
const ENDS_WITH_NO = /\b(?:don['\u2019]?t|do not) (?:use|touch|change|include|add|want|need|copy) (?:it|them|that|this|those)\.?$|(?:isn['\u2019]?t|aren['\u2019]?t|not) (?:needed|required|necessary|wanted)\.?$/i;
/** "Salesforce but it's too expensive" */
const TOO_MUCH = /\b(?:too (?:expensive|pricey|costly|much|complicated|big|slow)|overpriced)\b/i;
const EASY = /^easy/i;
const UNMEASURED = /^(?:seo|speed|performance|quality|good seo|great seo|strong seo)\b/i;
const NAMES_A_DESIGN = /^(?:just |exactly |something )?(?:like|similar to) /i;
const SUPPLIED_BY = /\b(?:provided|supplied|written|sent) by\b/i;

/** The client already says no in these words, so "in" would contradict them. */
export const saysNo = (quote: string) => STARTS_WITH_NO.test(quote) || ENDS_WITH_NO.test(quote);

/** Something people open and use. Nobody clicks on a logo, a brochure or a video. */
const USED = /\b(?:web|site|website|webpage|pages?|apps?|application|stores?|shop|portal|platform|dashboard|tool|system|software|game|bot|extension|plugin|blog|marketplace|directory|crm|portfolio|menu|landing|online)\b/i;
const PAGE_ALONE = /^(?:the )?(?:home|pricing|about(?: us)?|blog|services?|contact(?: us)?|faqs?|team|gallery|careers|portfolio|testimonials|case studies)(?: page)?$/i;
/** "Connect our store to Zoho Books" is a job on something that exists, whatever it mentions. */
const JOB = /^(?:please )?(?:connect|integrate|sync|link|edit|cut|trim|automate|migrate|move|install|translate|proofread)\b/i;
const HAS_PAGES = /\b(?:web ?sites?|sites?|landing pages?|web ?pages?|stores?|shop|portal|portfolio|marketplace)\b/i;
const ARTWORK = /\b(?:logo|brochure|flyer|poster|banner|cards?|letterhead|packag\w*|labels?)s?\b/i;
const PRINTED = /\b(?:logo|brand|brochure|flyer|poster|banner|cards?|guide|deck|slides|book|packag\w*|labels?|video|animation|post|design)s?\b/i;
/** Software people work in. It holds their own data, so there are no texts and photos to collect first. */
const WORKED_IN = /\b(?:bots?|crm|dashboard|tool|system|software|extension|plugin|script|api|integration|automat\w+)\b/i;
/** The thing is there already and needs repair, so its pages and purpose are known. */
const REPAIR = /\b(?:fix(?:ed|es|ing)?|repair|slow|slowly|broken|bugs?|errors?|crash(?:es|ed|ing)?|stopped|not working|down|hacked)\b/i;

const LAUNCHES = /\b(?:launch|live|ready|deadline|finish|done|complete|publish|release|deliver|due)/i;

const NOT_DUE = /^(?:(?:the|our|my|we|i|you|he|she|they|it|getting)\b|we['\u2019]re|i['\u2019]m).*\b(?:until|busy|away|on leave|married|wedding|conference|festival|meets?|meeting|birthday|anniversary|arrives?|will provide|will send)\b/i;

const quoteList = (values: string[]) => {
  const unique = [...new Set(values.map((v) => `"${v.replace(/\s+/g, " ")}"`))];
  return unique.length < 2 ? unique.join("") : `${unique.slice(0, -1).join(", ")} and ${unique.at(-1)}`;
};

/** What the client wrote in answer to a question, and the question it answers. */
export interface ClientAnswer {
  /** The question's id. */
  to: string;
  question: string;
  text: string;
  /** Set when the client only had to say whether something is in or out. */
  choice: "in" | "out" | null;
}
type AskedItem = ReviewItem & { byUser?: boolean; answer?: ClientAnswer };

export interface AskedAbout extends Question {
  /** The review items it would settle, and the client's words it asks about, already in quotation marks. */
  about: string[];
  words: string;
}

/** Builds one focused question per open topic, highest priority first. Fully deterministic. */
export const composeQuestions = (items: AskedItem[], vagueTerms: VagueTerm[]): Question[] =>
  askedAbout(items, vagueTerms).map(({ id, priority, text }) => ({ id, priority, text }));

const AGAIN = "again-";
/** A second question about the same thing is answered in the place of the first. */
export const firstAsked = (id: string) => (id.startsWith(AGAIN) ? id.slice(AGAIN.length) : id);

export function askedAbout(items: AskedItem[], vagueTerms: VagueTerm[]): AskedAbout[] {
  const questions: AskedAbout[] = [];
  const ask = (id: string, priority: Priority, text: string, about: ReviewItem[] = [], words = "") =>
    questions.push({ id, priority, text, about: about.map((i) => i.id), words });
  const quotes = (list: ReviewItem[]) => quoteList(list.flatMap((i) => (i.sourceQuote ? [i.sourceQuote] : [])));
  const unclear = items.filter((i) => i.status === "Unclear" && i.sourceQuote);
  const isVague = (item: ReviewItem, ...categories: VagueCategory[]) =>
    vagueTerms.some(
      (t) => categories.includes(t.category) && item.span && item.span[0] < t.end && item.span[1] > t.start,
    );
  const holds = (i: ReviewItem, t: VagueTerm) => !i.exclusionFlag && i.span !== null && i.span[0] < t.end && i.span[1] > t.start;
  const vagueWords = (category: VagueCategory, only: (term: string) => boolean = () => true) =>
    quoteList(
      vagueTerms
        .filter((t) => t.category === category && only(t.term))
        .filter((t) => unclear.some((i) => holds(i, t)))
        .map((t) => t.term),
    );
  const withWords = (category: VagueCategory, only: (term: string) => boolean = () => true) =>
    unclear.filter((i) => vagueTerms.some((t) => t.category === category && only(t.term) && holds(i, t)));

  // "Skip the blog" and a list headed "What we don't need" are decisions. They get a sentence in writing, not a question.
  const excluded = unclear.filter((i) => i.exclusionFlag);
  const listed = excluded.filter((i) => i.reason === LEFT_OUT);
  const plain = excluded.filter((i) => !listed.includes(i) && (STARTS_WITH_NO.test(i.sourceQuote!) || ENDS_WITH_NO.test(i.sourceQuote!)));
  const open = excluded.filter((i) => !listed.includes(i) && !plain.includes(i));
  if (open.length > 0) {
    const things = quotes(open);
    const several = things.includes('" and "');
    ask("exclusions", "P1", several
      ? `Please confirm whether each of these is in or out of this project: ${things}.`
      : `Please confirm whether ${things} is in or out of this project.`, open, things);
  }
  if (listed.length > 0) ask("left-out", "P1", `We will leave out ${quotes(listed)}, as you asked. Is that right?`, listed, quotes(listed));
  if (plain.length > 0) ask("left-out-plain", "P1", `You wrote ${quotes(plain)}. We will plan it that way. Is that right?`, plain, quotes(plain));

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
  const isIn = (kind: RegExp, i: ReviewItem) => kind.test(`${i.label ?? ""} ${i.sourceQuote ?? ""}`);
  const repair = deliverables.some((i) => isIn(REPAIR, i) || JOB.test(i.sourceQuote ?? "")) &&
    deliverables.every((i) => isIn(REPAIR, i) || JOB.test(i.sourceQuote ?? "") || !isIn(USED, i));
  const used = deliverables.some((i) => isIn(USED, i)) && !repair;
  const withPages = deliverables.filter((i) => isIn(HAS_PAGES, i) && !isIn(REPAIR, i) && !JOB.test(i.sourceQuote ?? ""));
  const pagesKnown = deliverables.filter((i) => PAGE_ALONE.test(i.sourceQuote ?? "")).length > 1 || deliverables.some((i) => /\bpages?\b/i.test(i.label ?? "") || (namesPages(i.sourceQuote ?? "") && /[,&/]/.test(i.sourceQuote ?? "")));
  if (withPages.length > 0 && !pagesKnown) ask("deliverables-pages", "P1", `Which pages should ${quotes(withPages) || "it"} include?`, withPages);

  const comparisons = vagueWords("comparison");
  if (comparisons) ask("comparison", "P1", `You want something ${comparisons}. Which parts of it do you need in the first version?`, withWords("comparison"), comparisons);

  const scopeWords = vagueWords("scope");
  if (scopeWords) ask("scope-vague", "P1", `You described this as ${scopeWords}. What should we leave out to keep it that way?`, withWords("scope"), scopeWords);

  // A repair or an automation has no text and photos to collect, and only things people use have features.
  const beside = (d: DimensionId) =>
    deliverables.length > 0 && !used && (d === "features" || (d === "content" && (repair || !deliverables.some((i) => isIn(PRINTED, i) && !JOB.test(i.sourceQuote ?? "")))));
  const approver = items.find((i) => i.status === "Confirmed" && i.sourceQuote && !i.exclusionFlag && SIGNS_OFF.test(i.sourceQuote));
  const supplier = items.some((i) => i.status === "Confirmed" && SUPPLIED_BY.test(i.sourceQuote ?? ""));
  for (const d of ["features", "content", "responsibilities"] as const) {
    if (has(d) || beside(d) || (d === "content" && deliverables.length > 0 && deliverables.every((i) => isIn(WORKED_IN, i)))) continue;
    const text =
      d === "responsibilities" && supplier && approver ? "Who on your side will answer our questions while we work?"
      : d === "content" && !used && deliverables.some((i) => isIn(ARTWORK, i)) ? "What exact wording should go on it, and do you have any artwork we should work from?"
      : WHEN_MISSING[d];
    ask(`${d}-missing`, "P1", text);
  }

  const budgetWords = vagueWords("budget");
  // An amount nobody has agreed to yet: "maybe 20,000", or the price somebody else gave.
  const guessed = unclear.filter((i) => i.dimension === "constraints" && !i.exclusionFlag && AMOUNT.test(i.sourceQuote!) && !isVague(i, "budget"));
  if (budgetWords) ask("budget-vague", "P1", `You ${budgetWords.startsWith('"budget') ? "wrote" : "asked for"} ${budgetWords}${guessed.length > 0 ? ` and mentioned ${quotes(guessed)}` : ""}. What budget range does that mean?`, [...withWords("budget"), ...guessed]);
  else if (guessed.length > 0) ask("budget-guess", "P1", `You mentioned ${quotes(guessed)}. Is that the budget we should plan within?`, guessed);
  else if (!answered("constraints", AMOUNT)) {
    const text = answered("constraints", PLATFORM) ? "What budget range should we plan within?" : WHEN_MISSING.constraints;
    ask("constraints-missing", "P1", text);
  }

  // Written, but not asked for: "maybe a gallery", "our last agency built a shop".
  const doubted = unclear
    .filter((i) => (i.dimension === "deliverables" || i.dimension === "features") && (i.reason === UNDECIDED || i.reason === MENTIONED))
    .filter((i, _, all) => !all.some((o) => o !== i && o.span![0] <= i.span![0] && o.span![1] >= i.span![1] && o.sourceQuote !== i.sourceQuote));
  if (doubted.length > 0) {
    const things = quotes(doubted);
    ask("wanted", "P1", things.includes('" and "') ? `Do you want each of these in this project: ${things}?` : `Do you want ${things} in this project?`, doubted, things);
  }

  // Anything the reviewer left Unclear that no other question already covers.
  for (const item of unclear) {
    if (item.exclusionFlag || item.dimension === "timeline" || guessed.includes(item)) continue;
    if (doubted.some((d) => d.span![0] <= item.span![0] && d.span![1] >= item.span![1])) continue;
    if (isVague(item, "style", "scope", "comparison", "budget", "urgency", "soft-date")) continue;
    const what = TOO_MUCH.test(item.sourceQuote!) ? "Which parts of it do you still need?" : "What exactly do you need there?";
    ask(`unclear-${item.id}`, PRIORITY[item.dimension], `You mentioned ${quotes([item])}. ${what}`, [item], quotes([item]));
  }

  // "Our team is busy until March" and "getting married 14 Feb" are dates, but nobody has said when the work is due.
  const elsewhere = (i: ReviewItem & { byUser?: boolean }) => !i.byUser && NOT_DUE.test(i.sourceQuote ?? "") && !LAUNCHES.test(i.sourceQuote ?? "");
  const openDates = unclear.filter((i) => i.dimension === "timeline" && !i.exclusionFlag && !elsewhere(i));
  if (openDates.length > 0) {
    // "By the end of September, ideally sooner": the firm half belongs in the question too.
    const firm = items.filter((i) => i.dimension === "timeline" && i.status === "Confirmed" && LAUNCHES.test(i.sourceQuote ?? "") && !i.byUser);
    ask("timeline-unclear", "P2", `You wrote ${quotes([...firm, ...openDates])}. What exact launch date should we plan for, and is it fixed?`, openDates);
  } else if (!items.some((i) => i.dimension === "timeline" && i.status !== "Missing" && !i.exclusionFlag && !elsewhere(i))) {
    ask("timeline-missing", "P2", WHEN_MISSING.timeline);
  }

  const alike = vagueWords("style", (t) => NAMES_A_DESIGN.test(t));
  if (alike) ask("style-alike", "P3", `You want it to feel ${alike}. What do you like most about that design?`, withWords("style", (t) => NAMES_A_DESIGN.test(t)), alike);
  const easy = vagueWords("style", (t) => EASY.test(t));
  if (easy) ask("style-easy", "P3", `You asked for ${easy}. Which tasks should people be able to do without help?`, withWords("style", (t) => EASY.test(t)), easy);
  const unmeasured = vagueWords("style", (t) => UNMEASURED.test(t));
  if (unmeasured) ask("style-unmeasured", "P3", `You wrote ${unmeasured}. How will you measure that?`, withWords("style", (t) => UNMEASURED.test(t)), unmeasured);
  const isTaste = (t: string) => !NAMES_A_DESIGN.test(t) && !EASY.test(t) && !UNMEASURED.test(t);
  const styleWords = vagueWords("style", isTaste);
  if (styleWords) ask("style-vague", "P3", `You asked for ${styleWords}. Can you share two or three examples that get this right?`, withWords("style", isTaste), styleWords);
  if (!items.some((i) => i.dimension === "done" && i.status === "Confirmed" && i.sourceQuote && !i.byUser) && !answered("done", FINISH_LINE)) {
    ask("done-missing", "P3", approver ? `You wrote ${quotes([approver])}. What will they check before the work counts as finished?` : WHEN_MISSING.done);
  }

  // An answer that is as open as the message was needs one more question, in the place of the first.
  const written = items.flatMap((i) => (i.answer && !i.answer.choice ? [{ ...i, answer: i.answer }] : []));
  for (const item of written.filter((i) => i.status === "Unclear")) {
    const { to, text } = item.answer;
    const first = questions.find((q) => q.id === to);
    ask(AGAIN + to, first?.priority ?? PRIORITY[item.dimension], `You answered "${text.replace(/\s+/g, " ")}". ${item.dimension === "timeline" ? "What exact date should we plan for?" : "Can you be more exact, so we can plan and price it?"}`, first ? questions.find((q) => q.id === to)!.about.flatMap((id) => items.filter((i) => i.id === id)) : []);
  }
  return questions.filter((q) => !written.some((i) => i.answer.to === q.id)).sort((a, b) => a.priority.localeCompare(b.priority));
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
  /** Where the client can answer one question at a time, with the words that offer it. */
  link: { lead: string; url: string } | null;
}

/** The message as parts, so the preview and the copied text can never disagree. */
export function composeMessage<Q extends Pick<Question, "priority" | "text">>(
  questions: Q[],
  format: QuestionFormat,
  tone: QuestionTone = "warm",
  /** Lines that answer what the client asked. They stand after the questions. */
  askedBack: string[] = [],
  link?: string | null,
): ClientMessage<Q> | null {
  const usable = questions.filter((q) => q.text.trim());
  if (usable.length === 0) return null;

  let n = 0;
  const groups = PRIORITIES.flatMap((priority) => {
    const own = usable.filter((q) => q.priority === priority);
    return own.length === 0 ? [] : [{ priority, questions: own.map((q) => ({ ...q, text: q.text.trim(), n: ++n })) }];
  });

  const { subject, opening, closing } = WORDING[format][tone];
  return { subject, opening, groups, closing: [...askedBack, ...closing], link: link ? { lead: "Or answer them one at a time here. No login needed:", url: link } : null };
}

export function formatQuestions(
  questions: Array<Pick<Question, "priority" | "text">>,
  format: QuestionFormat,
  tone?: QuestionTone,
  askedBack?: string[],
  link?: string | null,
): string {
  const message = composeMessage(questions, format, tone, askedBack, link);
  if (!message) return "";
  const { subject, opening, groups, closing } = message;
  const lines = groups.map((g) => ({ ...g, text: g.questions.map((q) => `${q.n}. ${q.text}`).join("\n") }));
  return [
    ...(subject ? [`Subject: ${subject}`] : []),
    ...opening,
    ...(format === "chat"
      ? [lines.map((g) => g.text).join("\n")]
      : lines.map((g) => `${PRIORITY_LABEL[g.priority]}\n${g.text}`)),
    ...(message.link ? [`${message.link.lead}\n${message.link.url}`] : []),
    ...closing,
  ].join("\n\n");
}
