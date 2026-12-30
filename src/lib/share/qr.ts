/** Beyond this many characters the squares get so small that a phone camera struggles with them on a screen. */
export const QR_LIMIT = 1_400;
/** The empty edge a camera needs around a code, in squares. */
const QUIET = 4;

export interface QrCode {
  /** Squares along one side, with the empty edge. */
  size: number;
  /** The dark squares as one SVG path. */
  path: string;
}

/** A link as a QR code, made in the browser. Null when it is too long to be read off a screen. */
export async function qrOf(link: string): Promise<QrCode | null> {
  if (link.length > QR_LIMIT) return null;
  const { encode } = await import("uqr");
  const { data, size } = encode(link, { ecc: "L", border: QUIET });
  let path = "";
  data.forEach((row, y) => {
    // Neighbours in a row are one shape, so no hairline shows between them.
    for (let x = 0; x < size; x++) {
      if (!row[x]) continue;
      let end = x;
      while (row[end + 1]) end++;
      path += `M${x} ${y}h${end - x + 1}v1h-${end - x + 1}z`;
      x = end;
    }
  });
  return { size, path };
}
