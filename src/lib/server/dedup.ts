import { createHash } from "node:crypto";

/** Short-lived in-memory cache. Keys are hashes, so message text is never used as a key. */
export function createDedupCache<T>({ ttlMs, maxEntries, now }: { ttlMs: number; maxEntries: number; now: () => number }) {
  const entries = new Map<string, { value: T; expires: number }>();

  return {
    key: (text: string) =>
      createHash("sha256").update(text.normalize("NFC").replace(/\s+/g, " ").trim()).digest("hex"),
    get(key: string): T | undefined {
      const entry = entries.get(key);
      if (entry && entry.expires > now()) return entry.value;
      entries.delete(key);
      return undefined;
    },
    set(key: string, value: T) {
      for (const [k, e] of entries) if (e.expires <= now()) entries.delete(k);
      if (entries.size >= maxEntries) entries.delete(entries.keys().next().value!);
      entries.set(key, { value, expires: now() + ttlMs });
    },
  };
}
