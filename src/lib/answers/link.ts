import { z } from "../zod";
import { DIMENSION_IDS } from "../dimensions";
import { pack, unpack } from "../share/pack";

/*
 * Two links, one there and one back. Both carry everything after the #, a part of an address that browsers never
 * send to a server, so questions and answers pass only between the two people.
 */
const THERE = "q1.";
const BACK = "a1.";

const id = z.string().min(1).max(60);
const line = z.string().min(1).max(1_500);

const askSchema = z.strictObject({
  /** Tells whose questions these are when the answers come back. Made from the message, but the message cannot be read from it. */
  ref: z.string().min(1).max(24),
  questions: z
    .array(
      z.strictObject({
        id,
        text: line,
        form: z.enum(["text", "date", "choice"]),
        part: z.enum(DIMENSION_IDS),
        /** The client's words that are in or out, for a choice. `no` when they already say no, as in "no blog". */
        things: z.array(z.strictObject({ words: line, no: z.boolean(), /** When it belongs to another part than the question. */ part: z.enum(DIMENSION_IDS).optional(), /** When they want it kept the way it is. */ stays: z.literal(true).optional() })).max(40),
        /** Asks for more about something that is clear already, so its part does not wait for the answer. */
        extra: z.literal(true).optional(),
      }),
    )
    .min(1)
    .max(60),
  /** What the message already made clear, so the client can see the brief take shape. */
  said: z.array(z.strictObject({ part: z.enum(DIMENSION_IDS), text: line })).max(80),
  /** The parts the workspace counts as settled, so both pages show the same number. Links made before had none. */
  settled: z.array(z.enum(DIMENSION_IDS)).max(DIMENSION_IDS.length).optional(),
});
export type Ask = z.infer<typeof askSchema>;
export type AskQuestion = Ask["questions"][number];

const replySchema = z.strictObject({
  ref: z.string().min(1).max(24),
  answers: z
    .array(
      z.strictObject({
        id,
        question: line,
        text: z.string().min(1).max(2_000),
        thing: line.nullable(),
        choice: z.enum(["in", "out"]).nullable(),
      }),
    )
    .min(1)
    .max(200),
});
export type Reply = z.infer<typeof replySchema>;
export type ReplyAnswer = Reply["answers"][number];
export const LONGEST_ANSWER = 2_000;

export const packAsk = (ask: Ask) => pack(ask, THERE);
export const packReply = (reply: Reply) => pack(reply, BACK);
export const openAsk = async (fragment: string): Promise<Ask | null> => askSchema.safeParse(await unpack(fragment, THERE)).data ?? null;
export const openReply = async (fragment: string): Promise<Reply | null> => replySchema.safeParse(await unpack(fragment, BACK)).data ?? null;

/** The answers' own part of a pasted message. Null when there is none, because free text is never guessed at. */
export const findReplyLink = (pasted: string): string | null => pasted.match(/(?:#|^|\s)(a1\.[\w-]{8,})/)?.[1] ?? null;
export const isReplyLink = (fragment: string) => fragment.startsWith(`#${BACK}`);

/** What the client sends back: the answers for people to read, what they left open, then the link that files them. */
export function replyText({ answers }: Reply, url: string | null, open: string[] = []): string {
  const seen = new Map<string, string[]>();
  for (const { question, text, thing } of answers) seen.set(question, [...(seen.get(question) ?? []), thing ? `${thing}: ${text.toLowerCase()}` : text]);
  return [
    "My answers:",
    ...[...seen].map(([question, own], i) => `${i + 1}. ${question}\n${own.join("\n")}`),
    ...(open.length > 0 ? [`Not sure yet:\n${open.map((q) => `- ${q}`).join("\n")}`] : []),
    ...(url ? [`Open this to add them to the brief:\n${url}`] : []),
  ].join("\n\n");
}
