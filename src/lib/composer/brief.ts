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

export function checklistItems(items: ReviewItem[]): ReviewItem[] {
  // Photos the client has promised to send are theirs to do, not work to tick off.
  const promised = items.filter((i) => i.dimension === "responsibilities" && i.span && SUPPLIES.test(i.sourceQuote ?? ""));
  const isSupplied = ({ dimension, span }: ReviewItem) =>
    dimension === "content" && span !== null && promised.some((p) => p.span![0] <= span[0] && p.span![1] >= span[1]);
  return confirmed(items).filter((i) => CHECKLIST_DIMENSIONS.includes(i.dimension) && !i.exclusionFlag && !isSupplied(i));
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

export function formatBrief({ fields, checklist, openPoints, opposed }: BriefDocument): string {
  const sections = [
    "## Project brief",
    ...fields.map(({ label, text, own = [] }) => {
      const lines = (text.trim() || TO_BE_CONFIRMED).split("\n").filter((l) => l.trim()).map((l) => (own.includes(l) ? l.trim() + OWN : l));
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
  if (fields.some((f) => f.own?.length) || checklist.some((c) => c.own)) sections.push(`${OWN_MEANS}${opposed ? ", or says the opposite" : ""}.`);
  return sections.join("\n\n");
}
