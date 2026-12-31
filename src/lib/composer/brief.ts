import { TO_BE_CONFIRMED, type DimensionId } from "../dimensions";
import { SUPPLIES } from "../fallback/rulesOnly";
import type { ReviewItem } from "../schema";

const CHECKLIST_DIMENSIONS: DimensionId[] = ["deliverables", "features", "content"];

/** A line that says no itself. "No-code builder" does not. */
export const SAYS_NO = /^(?:(?:please|pls|kindly) )?(?:(?:we|i) (?:really )?)?(?:don['\u2019]?t|do not|no|not|without|skip|exclude|avoid|never)\b(?!-)/i;

export const NOT_INCLUDED = "Not included: ";
/** "Don't change the logo": it is very much part of the site, only nobody touches it. */
export const STAYS = "Stays as it is: ";
const LEADS = [NOT_INCLUDED, STAYS];

/** What a line rules out, without the words in front that say so. Null when it rules nothing out. */
export const ruledOutBy = (line: string): string | null => {
  const lead = LEADS.find((l) => line.startsWith(l));
  return lead ? line.slice(lead.length) : null;
};
export const exclusionLine = (words: string, stays?: boolean) => (SAYS_NO.test(words) ? words : (stays ? STAYS : NOT_INCLUDED) + words);

/** An exclusion the user confirmed must read as one, never as something to build. */
export function itemText({ label, exclusionFlag, stays }: Pick<ReviewItem, "label" | "exclusionFlag"> & { stays?: boolean }): string {
  if (!label) return "";
  return exclusionFlag ? exclusionLine(label, stays) : label;
}

const confirmed = (items: ReviewItem[]) => items.filter((i) => i.status === "Confirmed" && i.label);

export function briefText(items: ReviewItem[], dimension: DimensionId): string {
  const lines = confirmed(items).filter((i) => i.dimension === dimension).map(itemText);
  return lines.length > 0 ? lines.join("\n") : TO_BE_CONFIRMED;
}

/** "Photos are ready", "we have the logo": good news, and nothing to tick off. */
const THEIRS_ALREADY =
  /(?<![\p{L}])(?:(?:is|are) (?:all |already |now )*(?:ready|done|finished|available|written|taken)(?![\p{L}-])|(?:we|i)(?:['’]ve| have)(?: already)?(?: got)? (?!(?:to|no|not|yet|never)(?![\p{L}])))/iu;

/** "Photos to edit", "menus that need typing up": there, but not finished. "To send" and "to share" is the client's part. */
const STILL_WORK = /(?<![\p{L}])(?:(?:needs?|needing)(?![\p{L}])|to (?!(?:use|send|share|give|show|go)(?![\p{L}])))/iu;

export function checklistItems(items: ReviewItem[]): ReviewItem[] {
  // Photos the client has promised to send are theirs to do, not work to tick off.
  const promised = items.filter((i) => i.dimension === "responsibilities" && i.span && SUPPLIES.test(i.sourceQuote ?? ""));
  const isSupplied = ({ dimension, span }: ReviewItem) =>
    dimension === "content" && span !== null && promised.some((p) => p.span![0] <= span[0] && p.span![1] >= span[1]);
  const isReady = ({ dimension, sourceQuote }: ReviewItem) => dimension === "content" && THEIRS_ALREADY.test(sourceQuote ?? "") && !STILL_WORK.test(sourceQuote ?? "");
  return confirmed(items).filter((i) => CHECKLIST_DIMENSIONS.includes(i.dimension) && !i.exclusionFlag && !isSupplied(i) && !isReady(i));
}

export interface BriefDocument {
  /** `own` holds the lines somebody wrote by hand, which no quote stands behind. */
  fields: Array<{ label: string; text: string; own?: string[] }>;
  checklist: Array<{ text: string; done: boolean; own?: boolean }>;
  openPoints: string[];
  /** The message has the words of one of those lines, and says the opposite. */
  opposed?: boolean;
}

const OWN = " *";
const OWN_MEANS = "Lines marked * were written by hand. The client's message does not say them";

const linesOf = ({ text }: { text: string }) => (text.trim() || TO_BE_CONFIRMED).split("\n").filter((l) => l.trim());
/** What the star means, when a line has one. */
const footnote = ({ fields, checklist, opposed }: BriefDocument) =>
  fields.some((f) => f.own?.length) || checklist.some((c) => c.own) ? `${OWN_MEANS}${opposed ? ", or says the opposite" : ""}. Some may be the client's points in other words.` : null;

export function formatBrief(brief: BriefDocument): string {
  const { fields, checklist, openPoints } = brief;
  const sections = [
    "## Project brief",
    ...fields.map(({ label, text, own = [] }) => {
      const lines = linesOf({ text }).map((l) => (own.includes(l) ? l.trim() + OWN : l));
      return lines.length === 1
        ? `**${label}:** ${lines[0]}`
        : `**${label}:**\n${lines.map((l) => `- ${l.trim()}`).join("\n")}`;
    }),
    "## Deliverables checklist",
    checklist.length > 0
      ? checklist.map((c) => `- [${c.done ? "x" : " "}] ${c.text}${c.own ? OWN : ""}`).join("\n")
      : TO_BE_CONFIRMED,
  ];
  if (openPoints.length > 0) {
    sections.push("## Not confirmed yet", openPoints.map((p) => `- ${p}`).join("\n"));
  }
  const note = footnote(brief);
  if (note) sections.push(note);
  return sections.join("\n\n");
}

const MARKUP: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const plain = (text: string) => text.replace(/[&<>"']/g, (c) => MARKUP[c]);
const list = (lines: string[]) => `<ul>${lines.map((l) => `<li>${l}</li>`).join("")}</ul>`;

/** The same brief for a place that takes formatted text, such as an email: headings and lists instead of # and *. */
export function briefHtml(brief: BriefDocument): string {
  const { fields, checklist, openPoints } = brief;
  const note = footnote(brief);
  return [
    "<h2>Project brief</h2>",
    ...fields.map(({ label, text, own = [] }) => {
      const lines = linesOf({ text }).map((l) => plain(l.trim()) + (own.includes(l) ? OWN : ""));
      return lines.length === 1 ? `<p><strong>${plain(label)}:</strong> ${lines[0]}</p>` : `<p><strong>${plain(label)}:</strong></p>${list(lines)}`;
    }),
    "<h2>Deliverables checklist</h2>",
    checklist.length > 0 ? list(checklist.map((c) => `${plain(c.text)}${c.own ? OWN : ""}${c.done ? " (done)" : ""}`)) : `<p>${TO_BE_CONFIRMED}</p>`,
    ...(openPoints.length > 0 ? ["<h2>Not confirmed yet</h2>", list(openPoints.map(plain))] : []),
    ...(note ? [`<p>${plain(note)}</p>`] : []),
  ].join("");
}
