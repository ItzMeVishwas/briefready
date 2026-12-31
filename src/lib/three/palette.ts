import { Vector3 } from "three";
import type { Theme } from "../theme/theme";

/**
 * Colours are written to the screen as they are, so they match the CSS palette. Only the soft ink is a little
 * stronger than on the page, because thin letters lose some of it in glass.
 */
const HEX = {
  dark: {
    /** The page behind the scene, which the glass has to know to bend it. */
    desk: "#0A1129",
    ink: "#FBF7EC", softInk: "#CCD5EE", sky: "#8FAAF0",
    confirmed: "#4FD0A4", unclear: "#FCC34A", invented: "#FF8FA0", gap: "#FF8FA0",
    /** The room polished surfaces reflect, and its lamps. */
    roomLow: "#070D22", roomHigh: "#273970", key: "#F7EFDB", strip: "#B4C8FF", pool: "#24409A",
  },
  light: {
    desk: "#E7EEFA",
    ink: "#0A1433", sky: "#3A5DC9",
    softInk: "#29376A",
    confirmed: "#0A8659", unclear: "#7C4303", invented: "#A8123B", gap: "#A8123B",
    roomLow: "#B4C5EE", roomHigh: "#FFFFFF", key: "#FFFFFF", strip: "#2C52BD", pool: "#9FB5EC",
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
