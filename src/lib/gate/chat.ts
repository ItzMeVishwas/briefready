import type { Span } from "../schema";

/** A phone writes the day first. WhatsApp in the browser writes the time first, and sometimes no year. */
const CLOCK = "\\d{1,2}[:.]\\d{2}(?:[:.]\\d{2})?(?:[ \\u202f\\u00a0]?[ap]\\.?m\\.?)?";
const STAMP = `(?:\\[${CLOCK}, \\d{1,4}[/.-]\\d{1,2}(?:[/.-]\\d{2,4})?\\]|` + "\\[?\\d{1,4}[/.-]\\d{1,2}[/.-]\\d{2,4},? \\d{1,2}[:.]\\d{2}(?:[:.]\\d{2})?(?:[ \\u202f\\u00a0]?[ap]\\.?m\\.?)?\\]?)";
/** "30/12/2026, 10:15 am - " or "[30/12/2026, 10:15:12] ", which a phone puts before every message it exports. */
const STAMPED = new RegExp(`^${STAMP}(?: -)? `, "gimu");
const NAME = "\\+?[\\p{L}\\d][\\p{L}\\d .'\\u2019()-]{0,29}";
const LINE = new RegExp(`^(${STAMP}(?: -)? )?(${NAME}): `, "imu");

/** Where the message shows only when it was sent. Those dates are no part of what the client asks for. */
export const findStamps = (text: string): Span[] => Array.from(text.matchAll(STAMPED), (m) => [m.index, m.index + m[0].length]);

/**
 * The people in a pasted chat, in the order they speak, or none when it does not look like a chat between two or more.
 * Without stamps somebody has to speak twice, so a list of headings such as "Budget: 40k" is not taken for one.
 */
export function chatSpeakers(text: string): string[] {
  const said = text.split("\n").flatMap((line) => {
    const m = line.match(LINE);
    return m ? [{ name: m[2].trim(), stamped: Boolean(m[1]) }] : [];
  });
  const names = [...new Set(said.map((s) => s.name))];
  if (names.length < 2) return [];
  return said.every((s) => s.stamped) || (said.length > names.length && names.length <= 4) ? names : [];
}
