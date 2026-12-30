/**
 * Reads a texture of letters without softening them. A texture drawn smaller than it is gets blurred by its smaller
 * copies. This takes four places inside one pixel, each from a sharper copy, so letters keep their edges and still
 * do not flicker while the camera moves.
 */
export const CRISP = /* glsl */ `
  vec4 crisp(sampler2D map, vec2 at) {
    vec2 across = dFdx(at);
    vec2 down = dFdy(at);
    return 0.25 * (
      texture2D(map, at + across * 0.125 + down * 0.375, -1.0) +
      texture2D(map, at - across * 0.125 - down * 0.375, -1.0) +
      texture2D(map, at + across * 0.375 - down * 0.125, -1.0) +
      texture2D(map, at - across * 0.375 + down * 0.125, -1.0)
    );
  }
`;
