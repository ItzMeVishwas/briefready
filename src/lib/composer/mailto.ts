import { composeMessage, formatQuestions, type Question, type QuestionTone } from "./questions";

/** Some email apps on Windows cut a longer link off without a word, so it is not offered beyond this. */
export const MAILTO_LIMIT = 1900;

/** Opens a new message in the user's own email app. Nothing is sent, and nobody is filled in as the receiver. */
export function mailtoLink(questions: Array<Pick<Question, "priority" | "text">>, tone: QuestionTone, askedBack: string[] = [], link?: string | null, name?: string): string | null {
  const message = composeMessage(questions, "email", tone, askedBack, link);
  if (!message) return null;
  const body = formatQuestions(questions, "email", tone, askedBack, link, name).replace(/^Subject: .*\n\n/, "").replace(/\n/g, "\r\n");
  const mail = `mailto:?subject=${encodeURIComponent(message.subject ?? "")}&body=${encodeURIComponent(body)}`;
  return mail.length > MAILTO_LIMIT ? null : mail;
}

/** A short email with only the link in it, for when the questions and the link together are too long for an email app. */
export function linkMail(questions: number, link: string, name = ""): string | null {
  const body = `Hello,\n\nThank you for your message. Before I can plan the work, I have ${questions === 1 ? "one question" : `${questions} questions`}. You can answer ${questions === 1 ? "it" : "them one at a time"} here, without a login:\n\n${link}\n\nThank you${name && `,\n${name}`}`;
  const mail = `mailto:?subject=${encodeURIComponent(questions === 1 ? "A question about your project" : "Questions about your project")}&body=${encodeURIComponent(body.replace(/\n/g, "\r\n"))}`;
  return mail.length > MAILTO_LIMIT ? null : mail;
}
