import type { ReviewResponse, Span } from "../schema";
import { labelFromQuote } from "../gate/verifier";

export type PiiKind = "EMAIL" | "PHONE" | "NAME";

/** One masked value: where it sat in the original, and where its token sits in the masked text. */
export interface Replacement {
  kind: PiiKind;
  token: string;
  value: string;
  start: number;
  end: number;
  maskedStart: number;
  maskedEnd: number;
}

export interface MaskResult {
  masked: string;
  replacements: Replacement[];
}

const EMAIL = /[\p{L}\p{N}._%+'-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;

/** One dot or dash, or a space that was typed twice. "60000 - 75000" is a range, and never a number to call. */
const SEP = "(?:[ \\u00a0]{0,2}|[.\\-])";
const PHONE = new RegExp(
  "(?<![\\p{L}\\p{N}])(?:" +
    [
      `(?:\\+|00)\\d{1,3}(?:${SEP}|/)(?:\\(?\\d{1,5}\\)?${SEP}){1,4}\\d{2,5}`, // international
      `(?:0|91${SEP})?[6-9]\\d{4}${SEP}\\d{5}`, // Indian mobile, 5+5
      `[6-9]\\d{3} \\d{3} \\d{3}|[6-9]\\d \\d{4} \\d{4}`, // the same, as others group it
      `(?:1${SEP})?\\(?\\d{3}\\)?${SEP}\\d{3}${SEP}\\d{4}`, // US, and 3+3+4 grouping
      `\\(?0\\d{2,4}\\)?${SEP}\\d{3,4}${SEP}\\d{3,4}`, // local numbers with a trunk 0
    ].join("|") +
    ")(?![\\p{L}\\p{N}])",
  "gu",
);

const MONEY_BEFORE = /(?:rs\.?|inr|usd|eur|gbp|[\u20b9$\u20ac\u00a3]|\bbudget(?: (?:is|of|range|around|about|approx\.?|between))*:?)\s*$/i;
const MONEY_AFTER = /^\s*(?:rs\b|inr\b|usd\b|eur\b|gbp\b|rupees|dollars|euros|pounds|[\u20b9$\u20ac\u00a3])/i;
/** "Rs 60000-75000" has the shape of an Indian mobile number, but it is a price range. */
const isPriceRange = (text: string, start: number, end: number) =>
  /^\d{5}(?:-|[ \u00a0]{2})\d{5}$/.test(text.slice(start, end)) && (MONEY_BEFORE.test(text.slice(0, start)) || MONEY_AFTER.test(text.slice(end)));

/** "7500 500 250 leaflets", "sizes: 300  250  1200": round figures, written in a way hardly anybody writes a number to call. */
const areFigures = (text: string, start: number, end: number) => {
  const written = text.slice(start, end);
  const groups = written.split(/[ \u00a0]+/);
  const unusual = /^(?:\d{4} \d{3} \d{3}|\d{2} \d{4} \d{4})$/.test(written) || /\d[ \u00a0]{2}\d/.test(written);
  return unusual && groups.length > 2 && groups.every((group) => /^\d*0$/.test(group));
};

/** The zero of each script people here may type a number in: Arabic, Persian, Devanagari, Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam and full width. */
const ZEROS = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0xff10];
/** The same text with every digit as 0 to 9. Each takes one character, so places stay where they are. */
const plainDigits = (text: string) =>
  text.replace(/(?![0-9])\p{Nd}/gu, (digit) => {
    const zero = digit.length === 1 && ZEROS.find((z) => digit.charCodeAt(0) >= z && digit.charCodeAt(0) < z + 10);
    return zero ? String(digit.charCodeAt(0) - zero) : digit;
  });

export function maskPII(text: string, names: string[]): MaskResult {
  const found: Array<Pick<Replacement, "kind" | "value" | "start" | "end">> = [];
  const plain = plainDigits(text);
  const collect = (kind: PiiKind, regex: RegExp, within = text) => {
    for (const m of within.matchAll(regex)) {
      const start = m.index;
      const end = start + m[0].length;
      const digits = m[0].replace(/\D/g, "").length;
      if (kind === "PHONE" && (digits < 8 || digits > 15 || isPriceRange(plain, start, end) || areFigures(plain, start, end))) continue;
      if (!found.some((f) => start < f.end && end > f.start)) found.push({ kind, value: text.slice(start, end), start, end });
    }
  };

  collect("EMAIL", EMAIL);
  collect("PHONE", PHONE, plain);
  const usable = names.map((n) => n.trim()).filter((n) => n.length > 1).sort((a, b) => b.length - a.length);
  for (const name of usable) {
    const pattern = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    collect("NAME", new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "giu"));
  }
  found.sort((a, b) => a.start - b.start);

  const tokens = new Map<string, string>();
  const counters: Record<PiiKind, number> = { EMAIL: 0, PHONE: 0, NAME: 0 };
  const tokenFor = (kind: PiiKind, value: string) => {
    const key = `${kind}:${value.toLowerCase().replace(/\s+/g, " ")}`;
    let token = tokens.get(key);
    while (!token) {
      const next = `[${kind}_${++counters[kind]}]`;
      if (!text.includes(next)) token = next; // skip tokens the client typed literally
    }
    tokens.set(key, token);
    return token;
  };

  let masked = "";
  let cursor = 0;
  const replacements = found.map((f): Replacement => {
    const token = tokenFor(f.kind, f.value);
    masked += text.slice(cursor, f.start);
    const maskedStart = masked.length;
    masked += token;
    cursor = f.end;
    return { ...f, token, maskedStart, maskedEnd: masked.length };
  });
  return { masked: masked + text.slice(cursor), replacements };
}

/** Maps a span in the masked text to the original. A span touching a token covers its whole value. */
export function unmaskSpan([start, end]: Span, replacements: Replacement[]): Span {
  const shift = (pos: number) => {
    const before = replacements.findLast((r) => r.maskedEnd <= pos);
    return before ? pos - before.maskedEnd + before.end : pos;
  };
  const startsIn = replacements.find((r) => start >= r.maskedStart && start < r.maskedEnd);
  const endsIn = replacements.find((r) => end > r.maskedStart && end <= r.maskedEnd);
  return [startsIn ? startsIn.start : shift(start), endsIn ? endsIn.end : shift(end)];
}

export function unmaskText(value: string, replacements: Replacement[]): string {
  return value.replace(/\[(?:EMAIL|PHONE|NAME)_\d+\]/g, (token) =>
    replacements.find((r) => r.token === token)?.value ?? token,
  );
}

/** Rewrites a server review of the masked text so every offset and quote refers to the original. */
export function restoreReview(review: ReviewResponse, original: string, replacements: Replacement[]): ReviewResponse {
  if (replacements.length === 0) return review;
  return {
    ...review,
    items: review.items.map((item) => {
      const span = item.span && unmaskSpan(item.span, replacements);
      const sourceQuote = span && original.slice(span[0], span[1]);
      return {
        ...item,
        span,
        sourceQuote,
        label: sourceQuote && labelFromQuote(sourceQuote),
        blockedClaim: item.blockedClaim && unmaskText(item.blockedClaim, replacements),
      };
    }),
    vagueTerms: review.vagueTerms.map((t) => {
      const [start, end] = unmaskSpan([t.start, t.end], replacements);
      return { ...t, start, end, term: original.slice(start, end) };
    }),
  };
}
