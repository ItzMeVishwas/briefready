/** Words, numbers and the labels that stand in for private details. Only a few letters belong to a number: "14th", "10am", "3D". A unit does not: "2weeks" is "2 weeks". */
const WORD = /\[(?:EMAIL|PHONE|NAME)_\d+\]|[$\u20ac\u00a3\u20b9]?\d+(?:[.,]\d+)*(?:%|\s?(?:k|lakhs?|lacs?|crores?|thousand|million|am|pm)(?![\p{L}\p{N}])|(?:st|nd|rd|th|d)(?![\p{L}\p{N}]))?|[\p{L}\p{M}]+(?:['\u2019]\p{L}+)*/giu;

/** What the word or letter behind an amount multiplies it by: "25k", "1.5 lakh". */
const TIMES: Array<[RegExp, number]> = [[/\d\s?(?:k|thousand)$/i, 1e3], [/\d\s?(?:lakhs?|lacs?)$/i, 1e5], [/\d\s?crores?$/i, 1e7], [/\d\s?million$/i, 1e6]];

const NUMBERS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
/** Words that stand in any message or any brief, and so prove nothing and invent nothing. */
const SMALL = new Set(
  (
    "a about above across after all also am an and any are as at be been both but by can could do does during each etc every for from had has have he her here his how i if in into is it its just let let's may me more must my need of on one only or other our out over own per please she should so some such than that the their them then there these they this those through to under up us use via was we were what when where which while who will with within would you your " +
    // How a brief talks about itself.
    "client customer project brief business owner build create develop make work require required requirement want wish like include including included ensure provide provided part " +
    "rs inr rupee usd dollar eur euro gbp " +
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
  /** The sign of a currency in front of an amount, or nothing. */
  sign: string;
}

/** The same number in two currencies is not the same amount. An amount without a sign fits any. */
export const clash = (a: Token, b: Token) => a.sign !== "" && b.sign !== "" && a.sign !== b.sign;

function keyOf(word: string): string {
  if (/^[$\u20ac\u00a3\u20b9]?\d/.test(word)) {
    // Thousands are set apart as 25,000, and in India also as 1,50,000.
    const number = word.replace(/^[$\u20ac\u00a3\u20b9]/, "").replace(/,(?=(?:\d{2},)*\d{3}(?!\d))/g, "").replace(/\.0+$/, "");
    const times = TIMES.find(([name]) => name.test(number))?.[1];
    if (times) return String(Math.round(parseFloat(number) * times));
    // "14th" is 14, and "10 AM" is "10am".
    return number.toLowerCase().replace(/\s/g, "").replace(/^(\d+)(?:st|nd|rd|th)$/, "$1");
  }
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
    return { text: m[0], start: m.index, end: m.index + m[0].length, key, sign: m[0].match(/^[$\u20ac\u00a3\u20b9]/)?.[0] ?? "", small: !isAboutPage(text, m.index, m[0]) && (SMALL.has(m[0].toLowerCase().replace(/\u2019/g, "'")) || SMALL.has(key)) };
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
