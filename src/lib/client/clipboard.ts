/** Text that is still being prepared is handed over at once, because Safari only allows a copy during the click itself. */
export async function writeClipboard(text: string | Promise<string>, html?: string) {
  try {
    if (html !== undefined && typeof text === "string" && typeof ClipboardItem === "function") {
      try {
        // An email takes the headings and lists, a plain text box takes the text.
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]);
        return;
      } catch {
        // Not every browser takes both, so the text goes alone.
      }
    }
    if (typeof text === "string") await navigator.clipboard.writeText(text);
    else await navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((t) => new Blob([t], { type: "text/plain" })) })]);
  } catch {
    // Older browsers and embedded pages block the clipboard API but may allow this.
    const area = document.createElement("textarea");
    area.value = await text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    if (!copied) throw new Error("copy blocked");
  }
}
