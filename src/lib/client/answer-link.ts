import { useEffect, useMemo, useState } from "react";
import { askOf } from "../answers/ask";
import { packAsk } from "../answers/link";
import type { WorkspaceState } from "../workspace/state";

/** The link for the client, kept in step with the ticked questions. Null while there is nothing to ask, or no room for it. */
export function useAnswerLink(state: WorkspaceState): string | null {
  const ask = useMemo(() => askOf(state), [state]);
  const [link, setLink] = useState<{ ask: typeof ask; url: string | null } | null>(null);
  useEffect(() => {
    if (!ask) return;
    let current = true;
    void packAsk(ask).then((packed) => current && setLink({ ask, url: packed && `${location.origin}/answer#${packed}` }));
    return () => {
      current = false;
    };
  }, [ask]);
  // The last link stays until the next one is ready, so the preview never jumps while a question is being edited.
  return ask ? (link?.url ?? null) : null;
}
