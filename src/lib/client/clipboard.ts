/** Text that is still being prepared is handed over at once, because Safari only allows a copy during the click itself. */
export async function writeClipboard(text: string | Promise<string>) {
  try {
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
