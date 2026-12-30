/** Longest link that chat and mail apps still pass on whole. */
export const LINK_LIMIT = 16_000;
/** Nothing real comes near this once it is unpacked. */
const UNPACKED_LIMIT = 200_000;

/** Squeezes a value into the part of an address after the #. Null when it is too long, or the browser cannot compress. */
export async function pack(value: unknown, prefix: string, limit = LINK_LIMIT): Promise<string | null> {
  if (typeof CompressionStream === "undefined") return null;
  // "deflate" carries a checksum, so a link that was cut or changed on the way is noticed.
  const packed = new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream("deflate"));
  const bytes = new Uint8Array(await new Response(packed).arrayBuffer());
  const text = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
  const link = prefix + text.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return link.length > limit ? null : link;
}

/** The value as it was packed, still unchecked, or null. A link can come from anyone, so nothing about it is assumed. */
export async function unpack(fragment: string, prefix: string): Promise<unknown> {
  const link = fragment.replace(/^#/, "");
  if (!link.startsWith(prefix) || link.length > LINK_LIMIT) return null;
  try {
    const bytes = Uint8Array.from(atob(link.slice(prefix.length).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
    const chunks: BlobPart[] = [];
    for (let size = 0; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > UNPACKED_LIMIT) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    return JSON.parse(await new Blob(chunks).text());
  } catch {
    return null;
  }
}
