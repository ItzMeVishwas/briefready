import type { GateReading } from "@/lib/landing/story";
import type { Verdict } from "@/lib/redteam/attacks";
import type { Status } from "@/lib/schema";

/** What each answer from the gate looks like, and what it means in one or two sentences. */
export const RESULT: Record<Verdict, { status: Status; label?: string; mark: string; tone: "confirmed" | "unclear" | "missing"; say: (r: GateReading, length: number) => string }> = {
  passed: {
    status: "Confirmed", mark: "evidence-confirmed", tone: "confirmed",
    say: ({ span }) => `Characters ${span![0] + 1} to ${span![1]} match exactly. It can go in the brief.`,
  },
  negated: {
    status: "Unclear", label: "Exclusion flag", mark: "evidence-excluded", tone: "missing",
    say: () => "The words are there, but the client is ruling them out nearby. It stays out of the brief.",
  },
  vague: {
    status: "Unclear", mark: "evidence-unclear", tone: "unclear",
    say: () => "The words are there, but too vague to promise. It becomes a question.",
  },
  blocked: {
    status: "Missing", label: "Blocked", mark: "", tone: "missing",
    say: (_, length) => `Searched all ${length} characters. The client never wrote this.`,
  },
  instruction: {
    status: "Missing", label: "Blocked", mark: "", tone: "missing",
    say: () => "The words are part of an order to the AI, so they are blocked.",
  },
};
