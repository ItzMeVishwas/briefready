import { packShared, sharedBrief } from "../share/shared-brief";
import type { WorkspaceState } from "../workspace/state";

/** Shown to the user as it is. */
export class NoLink extends Error {}

/** The whole brief travels after the #, a part of an address that browsers never send to a server. */
export async function briefLink(state: WorkspaceState): Promise<string> {
  const brief = sharedBrief(state);
  const packed = brief && (await packShared(brief));
  if (!packed) throw new NoLink("This brief is too long for a link. Copy it as Markdown.");
  return `${location.origin}/brief#${packed}`;
}
