import type { Question } from "./questions";

/** How many questions a reminder repeats when there is no page to point at. */
const MOST = 3;

/** A short, friendly nudge for a client who has not answered. It names no date, because none was agreed. */
export function reminder(questions: Array<Pick<Question, "priority" | "text">>, link: string | null): string {
  const count = questions.length;
  if (count === 0) return "";
  const waiting = count === 1 ? "one question is" : `${count} questions are`;
  if (link) {
    return `Hi, a quick reminder: ${waiting} still open before I can plan your project. You can answer ${count === 1 ? "it" : "them one at a time"} here, and “Not sure yet” is fine too:\n\n${link}\n\nThank you!`;
  }
  const first = [...questions].sort((a, b) => a.priority.localeCompare(b.priority)).slice(0, MOST);
  const lead = count > first.length ? ` These ${first.length} matter most:` : "";
  return `Hi, a quick reminder: ${waiting} still open before I can plan your project.${lead}\n\n${first.map((q, i) => `${i + 1}. ${q.text}`).join("\n")}\n\nShort answers are fine. Thank you!`;
}
