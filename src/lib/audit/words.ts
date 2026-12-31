/** Words, numbers and the labels that stand in for private details. */
const WORD = /\[(?:EMAIL|PHONE|NAME)_\d+\]|[$\u20ac\u00a3\u20b9]?\d+(?:[.,]\d+)*%?|[\p{L}\p{M}]+(?:['\u2019]\p{L}+)*/gu;

const NUMBERS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
/** Words that stand in any message or any brief, and so prove nothing and invent nothing. */
const SMALL = new Set(
  (
    "a about above across after all also am an and any are as at be been both but by can could do does during each etc every for from had has have he her here his how i if in into is it its just let let's may me more must my need of on one only or other our out over own per please she should so some such than that the their them then there these they this those through to under up us use via was we were what when where which while who will with within would you your " +
    // How a brief talks about itself.
    "client customer project brief business owner build create develop make work require required requirement want wish like include including included ensure provide provided part " +
    "no not without never don't dont exclude excluded excluding skip avoid"
  ).split(" "),
);

export interface Token {
  text: string;
  start: number;
  end: number;
  /** What it is compared by: "Pages" and "page" are one word, and so are "five" and "5". */
  key: string;
  small: boolean;
}

function keyOf(word: string): string {
  if (/^[$\u20ac\u00a3\u20b9]?\d/.test(word)) return word.replace(/^[$\u20ac\u00a3\u20b9]/, "").replace(/,(?=\d{3}(?!\d))/g, "").replace(/\.0+$/, "");
  const plain = word.toLowerCase().replace(/\u2019/g, "'");
  const number = NUMBERS.indexOf(plain);
  if (number > 1) return String(number);
  if (plain.length < 4) return plain;
  if (/[^aeiou]ies$/.test(plain)) return `${plain.slice(0, -3)}y`;
  if (/(?:ss|x|ch|sh)es$/.test(plain)) return plain.slice(0, -2);
  return /[^sui]s$/.test(plain) ? plain.slice(0, -1) : plain;
}

/** "Home and About page" names a page. "About 5 pages" does not. */
const isAboutPage = (text: string, at: number, word: string) =>
  word === "About" && !/^\s*\d/.test(text.slice(at + 5)) && (/[\p{L}&,/]\s*$/u.test(text.slice(0, at)) || /^\s+(?:us|me|page|section)\b/i.test(text.slice(at + 5)));

export const tokensOf = (text: string): Token[] =>
  Array.from(text.matchAll(WORD), (m) => {
    const key = keyOf(m[0]);
    return { text: m[0], start: m.index, end: m.index + m[0].length, key, small: !isAboutPage(text, m.index, m[0]) && (SMALL.has(m[0].toLowerCase().replace(/\u2019/g, "'")) || SMALL.has(key)) };
  });

/** "Week 1" and "March 14" only make sense with the word in front. */
const LEADS = /^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|weeks?|days?|months?|phase|stage|round|version|step)$/i;

/** Where a number that is not in the message begins and ends, with what it counts: "4 weeks", "two review rounds". */
export function figuresIn(text: string, words: Token[], added: ReadonlySet<number>): Array<[first: number, last: number]> {
  const close = (a: number, b: number) => /^[\s-]*$/.test(text.slice(words[a].end, words[b].start));
  return words.flatMap((word, i): Array<[number, number]> => {
    if (!added.has(i) || !/^\d/.test(word.key)) return [];
    if (i > 0 && LEADS.test(words[i - 1].text) && close(i - 1, i)) return [[i - 1, i]];
    let last = i;
    // An amount of money or a percentage says what it is by itself.
    if (!/[^\d.,\p{L}]/u.test(word.text)) {
      while (last < i + 2 && last + 1 < words.length && !words[last + 1].small && !/^\d/.test(words[last + 1].key) && close(last, last + 1)) last++;
    }
    return [[i, last]];
  });
}
