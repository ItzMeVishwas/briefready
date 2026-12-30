import type { Vector3 } from "three";
import type { Palette } from "./palette";

/**
 * The room the scene stands in: a few large lamps, as in a photo studio. Nothing here is drawn on its own. Polished
 * surfaces look it up by direction, which is what makes them read as glass. `uKey` and `uStrip` are lamps on the dark
 * side, and dark screens on the light side, because glass in a white room is only visible through what is not white.
 */
export const STUDIO = /* glsl */ `
  uniform vec3 uRoomLow;
  uniform vec3 uRoomHigh;
  uniform vec3 uKey;
  uniform vec3 uStrip;
  uniform vec2 uLight;

  float lamp(vec2 at, vec2 middle, vec2 size, float soft) {
    vec2 away = abs(at - middle) - size;
    return (1.0 - smoothstep(-soft, soft, away.x)) * (1.0 - smoothstep(-soft, soft, away.y));
  }
  vec3 studio(vec3 dir) {
    float up = asin(clamp(dir.y, -1.0, 1.0));
    // Slanted, so an edge of a lamp crosses a flat face at an angle.
    vec2 at = vec2(atan(dir.x, dir.z) + up * 0.42 + uLight.x * 0.16, up + uLight.y * 0.06);
    vec3 color = mix(uRoomLow, uRoomHigh, smoothstep(-0.7, 0.9, dir.y));
    color = mix(color, uKey, lamp(at, vec2(-0.75, 0.2), vec2(0.34, 0.8), 0.1) * 0.95);
    color = mix(color, uKey, lamp(at, vec2(2.44, 0.1), vec2(0.13, 0.62), 0.07) * 0.8);
    color = mix(color, uStrip, lamp(at, vec2(2.86, 0.0), vec2(0.035, 0.9), 0.03));
    color = mix(color, uStrip, lamp(at, vec2(0.62, 0.1), vec2(0.05, 0.9), 0.04));
    color = mix(color, uStrip, lamp(at, vec2(-2.5, 0.1), vec2(0.12, 0.7), 0.08) * 0.8);
    return color;
  }
`;

export const studioUniforms = (palette: Palette, light: object) => ({
  uRoomLow: { value: palette.roomLow as Vector3 }, uRoomHigh: { value: palette.roomHigh }, uKey: { value: palette.key }, uStrip: { value: palette.strip },
  uLight: { value: light },
});
