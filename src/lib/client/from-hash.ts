import { useEffect, useState, useSyncExternalStore } from "react";

const onHash = (changed: () => void) => {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
};

/**
 * What a link carries after its #, opened. The server never sees that part, so there is nothing to show until the page
 * runs in the browser. `value` is null for a link that is damaged or empty.
 */
export function useFromHash<T>(open: (hash: string) => Promise<T | null>): { ready: boolean; value: T | null; empty: boolean } {
  const hash = useSyncExternalStore(onHash, () => location.hash, () => null);
  const [opened, setOpened] = useState<{ hash: string; value: T | null } | null>(null);
  useEffect(() => {
    if (hash === null) return;
    let current = true;
    void open(hash).then((value) => current && setOpened({ hash, value }));
    return () => {
      current = false;
    };
  }, [hash, open]);
  const ready = opened !== null && opened.hash === hash;
  return { ready, value: ready ? opened.value : null, empty: hash === "" };
}
