/** What the page must do before a step can be shown. */
export type GuideView = "message" | "review" | "brief" | "reply";

export interface GuideStep {
  id: string;
  /** The parts to light up, as selectors. They get one frame around all of them. */
  target: string[];
  /** The same on a window too narrow for two columns, where it differs. */
  narrow?: string[];
  /** The one thing worth pressing in this step. It gets a ring of its own, and it works while the guide is open. */
  press?: string;
  title: string;
  text: string;
  /** Explains the three labels, with their icons and colours. */
  labels?: boolean;
  view?: GuideView;
  /** The button that goes on, when it does more than that. */
  next?: string;
}

const part = (name: string) => `[data-guide="${name}"]`;

export const LANDING_GUIDE: GuideStep[] = [
  {
    id: "message",
    target: [part("message")],
    title: "A client sent this",
    text: "It sounds clear enough. But it never says what goes on the page, what it may cost or who approves it. Those gaps turn into unpaid work.",
  },
  {
    id: "brief",
    target: [part("scene")],
    title: "This is the brief it becomes",
    text: "Seven parts, one bar each. Green words are proven by the message. Yellow words are too vague to plan with. Red means nobody has said it yet.",
  },
  {
    id: "claim",
    target: [part("scene"), part("claim")],
    narrow: [part("steer")],
    press: `${part("claim")} button`,
    title: "Try to cheat",
    text: "Press \u201cFive pages\u201d. The client never wrote that, so it cannot get into the brief. Every suggestion the AI makes has to pass this same check.",
  },
  {
    id: "start",
    target: [part("actions")],
    press: `${part("actions")} a`,
    title: "Now see it work",
    text: "The workspace does this with any message you paste. The guide goes on there, with a message that is ready to use.",
    next: "Open Workspace",
  },
];

export const WORKSPACE_GUIDE: GuideStep[] = [
  {
    id: "paste",
    target: [part("editor")],
    press: '[data-early="case-2"]',
    title: "Paste what your client sent",
    text: "A chat, an email, anything. PII Guard swaps emails and phone numbers for codes before the AI sees them. No message at hand? Use a sample.",
    next: "Use the Salon Sample",
  },
  {
    id: "labels",
    view: "review",
    target: [part("review")],
    title: "Every point gets one of three labels",
    text: "You can change any label. The big button takes you through the open points one at a time.",
    labels: true,
  },
  {
    id: "proof",
    view: "message",
    target: [part("original"), part("review")],
    narrow: [part("original")],
    press: `${part("original")} [data-items]`,
    title: "Check it yourself",
    text: "Click a marked phrase. You see where it stands in the message and why it got its label. Nothing is marked that the client did not write.",
  },
  {
    id: "fill",
    view: "brief",
    target: [part("brief")],
    title: "The brief fills itself",
    text: "Only confirmed words go in. The rest reads \u201cTo be confirmed\u201d until you or your client settle it. Click a line to change it, then copy the brief.",
  },
  {
    id: "ask",
    view: "reply",
    target: [part("reply")],
    title: "The gaps are questions already",
    text: "Copy them as an email or a chat message. With the answer link your client needs no account, and what they answer goes into the brief.",
  },
];
