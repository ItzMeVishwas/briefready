import { Vector3 } from "three";
import type { Theme } from "../theme/theme";

/**
 * Colours are written to the screen as they are, so they match the CSS palette. Only the soft ink is a little
 * stronger than on the page, because thin letters lose some of it in glass.
 */
const HEX = {
  dark: {
    /** The page behind the scene, which the glass has to know to bend it. */
    desk: "#080D1A",
    ink: "#F1F5F9", softInk: "#A3B1C6", sky: "#38BDF8",
    confirmed: "#34D399", unclear: "#FBBF24", invented: "#FB7185", gap: "#FB7185",
    /** The room polished surfaces reflect, and its lamps. */
    roomLow: "#060B16", roomHigh: "#1B3350", key: "#DDF1FC", strip: "#8AD6FB", pool: "#1B6FA3",
  },
  light: {
    desk: "#F1F4F9",
    ink: "#0B1322", sky: "#0369A1",
    softInk: "#3F4D65",
    confirmed: "#0A7A52", unclear: "#854A05", invented: "#A8123B", gap: "#A8123B",
    roomLow: "#C9DDEB", roomHigh: "#FFFFFF", key: "#6FA9CB", strip: "#1F6E9C", pool: "#8DBFDC",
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
