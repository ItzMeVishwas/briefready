export type Theme = "dark" | "light";

export const THEME_KEY = "briefready:theme";
/** The page background, for the browser's own bar around the page. */
export const BAR: Record<Theme, string> = { dark: "#080D1A", light: "#F1F4F9" };

/** Dark is the default. Only a visitor's own choice of light changes that. */
export const readTheme = (saved: string | null): Theme => (saved === "light" ? "light" : "dark");

/** Runs in the head, before anything is painted, so a saved light theme never flashes dark first. */
export const themeScript = `(function(){try{if(localStorage.getItem(${JSON.stringify(THEME_KEY)})==="light"){document.documentElement.setAttribute("data-theme","light");var m=document.querySelector("meta[name=theme-color]");if(m)m.setAttribute("content",${JSON.stringify(BAR.light)})}}catch(e){}})()`;
