import { Color, Vector3 } from "three";
import type { Theme } from "../theme/theme";

/** Colours are written to the screen as they are, so they match the CSS palette exactly. */
const HEX = {
  dark: {
    /** The page behind the scene, which the glass has to know to bend it. */
    desk: "#080D1A",
    raw: "#CBD5E1", ink: "#F1F5F9", softInk: "#94A3B8", sky: "#38BDF8", thrown: "#F1F5F9",
    confirmed: "#34D399", unclear: "#FBBF24", invented: "#FB7185", gap: "#FB7185",
    sheetLow: "#101A30", sheetHigh: "#1D2C4A", spill: "#1C6A97", cut: "#7DD3FC", rail: "#33445F",
    /** The room polished surfaces reflect, and the glass itself: what it takes from light, and what it gathers. */
    roomLow: "#060B16", roomHigh: "#1B3350", key: "#DDF1FC", strip: "#8AD6FB", tint: "#A9DCF5", glow: "#2B9BD6", pool: "#1B6FA3", halo: "#164A73",
  },
  light: {
    desk: "#F1F4F9",
    raw: "#2B3850", ink: "#0B1322", softInk: "#4D5C75", sky: "#0369A1", thrown: "#0B1322",
    confirmed: "#0A7A52", unclear: "#854A05", invented: "#A8123B", gap: "#A8123B",
    sheetLow: "#F4F7FB", sheetHigh: "#FFFFFF", spill: "#A9D5EF", cut: "#8FBCD8", rail: "#C3CEDD",
    roomLow: "#C9DDEB", roomHigh: "#FFFFFF", key: "#6FA9CB", strip: "#1F6E9C", tint: "#C4E3F2", glow: "#5FB4DD", pool: "#8DBFDC", halo: "#BFDCEE",
  },
} satisfies Record<Theme, Record<string, string>>;

export type Tone = keyof (typeof HEX)["dark"];
export type Palette = Record<Tone, Vector3>;

const values = (hex: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

/**
 * Every material holds these same vectors, not copies. Repainting them changes the whole scene at once, so it
 * never has to be built again or lose its place when the theme changes.
 */
export function createPalette(theme: Theme): Palette {
  return Object.fromEntries(Object.entries(HEX[theme]).map(([tone, hex]) => [tone, new Vector3(...values(hex))])) as Palette;
}

export function repaint(palette: Palette, theme: Theme) {
  for (const tone of Object.keys(palette) as Tone[]) palette[tone].set(...values(HEX[theme][tone]));
}

/** For the built-in line materials, which convert colours on their own. */
export const lineColor = (theme: Theme, tone: Tone) => new Color(HEX[theme][tone]);
