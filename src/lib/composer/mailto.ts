import { composeMessage, formatQuestions, type Question, type QuestionTone } from "./questions";

/** Some email apps on Windows cut a longer link off without a word, so it is not offered beyond this. */
export const MAILTO_LIMIT = 1900;

/** Opens a new message in the user's own email app. Nothing is sent, and nobody is filled in as the receiver. */
export function mailtoLink(questions: Array<Pick<Question, "priority" | "text">>, tone: QuestionTone): string | null {
  const message = composeMessage(questions, "email", tone);
  if (!message) return null;
  const body = formatQuestions(questions, "email", tone).replace(/^Subject: .*\n\n/, "").replace(/\n/g, "\r\n");
  const link = `mailto:?subject=${encodeURIComponent(message.subject ?? "")}&body=${encodeURIComponent(body)}`;
  return link.length > MAILTO_LIMIT ? null : link;
}
