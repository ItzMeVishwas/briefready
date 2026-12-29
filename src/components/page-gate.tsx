import { ViewTransition, type ReactNode } from "react";

/** Named on the links that cross between the two pages. Anything else, such as typing, never starts a transition. */
export const TO_WORKSPACE = ["to-workspace"];
export const TO_LANDING = ["to-landing"];

const PASS = { "to-workspace": "gate-forward", "to-landing": "gate-back", default: "none" };

/**
 * A page that arrives through the gate: a pane of glass crosses the window, and the next page is what it leaves
 * behind. The movement is in globals.css. A browser without view transitions, or a visitor who asked for less
 * motion, gets the next page at once.
 */
export function PageGate({ children }: { children: ReactNode }) {
  return (
    <ViewTransition default="none" enter={PASS} exit={PASS}>
      <div>{children}</div>
    </ViewTransition>
  );
}

/** The glass itself. It is on every page, and only shown while one page gives way to the other. */
export const GateEdge = () => <div aria-hidden className="gate-edge" />;
