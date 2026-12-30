/** Marks a control whose press counts even when the page's code has not arrived yet. */
const MARK = "data-early";
/** On the root element while such a press waits, so CSS can show that it was heard. */
const WAITING = "data-early-press";

type Early = Window & { __early?: string | null };

/**
 * On a slow connection the page can be read long before its code has arrived, and a button pressed then would do
 * nothing. This runs in the head and remembers the last press. The page takes it over with `takeEarlyPress`.
 */
export const earlyScript = `(function(){var w=window,d=document;w.__early=null;function on(id){if(w.__early===undefined||!id)return;w.__early=id;d.documentElement.setAttribute("${WAITING}",id)}d.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("[${MARK}]");on(b&&b.getAttribute("${MARK}"))},true);d.addEventListener("keydown",function(e){if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)&&e.target.tagName==="TEXTAREA")on("review")},true)})()`;

/** The press that is still waiting, once. From then on the page listens for itself. */
export function takeEarlyPress(): string | null {
  if (typeof window === "undefined") return null;
  const early = window as Early;
  const pressed = early.__early ?? null;
  early.__early = undefined;
  document.documentElement?.removeAttribute(WAITING);
  return pressed;
}
