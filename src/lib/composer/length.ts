/** An ordinary silent reading speed for short, plain messages. */
const WORDS_PER_MINUTE = 230;

export function measureText(text: string): { words: number; characters: number; seconds: number } {
  const words = text.split(/\s+/).filter((part) => /[\p{L}\p{N}]/u.test(part)).length;
  return { words, characters: Array.from(text).length, seconds: Math.round((words / WORDS_PER_MINUTE) * 60) };
}

/** How long a message is, in one line. The time is rounded, because nobody reads at an exact speed. */
export function lengthNote(text: string): string {
  const { words, characters, seconds } = measureText(text);
  const rounded = Math.max(5, Math.round(seconds / 5) * 5);
  const time = rounded < 60 ? `${rounded} s` : `${Math.round(rounded / 60)} min`;
  return `${words.toLocaleString("en-US")} ${words === 1 ? "word" : "words"}, ${characters.toLocaleString("en-US")} characters, ${time} read`;
}
