import { Mesh, PlaneGeometry, ShaderMaterial } from "three";
import type { Bar, Shape, Words } from "./bars";
import { BARS } from "./bars";
import { CRISP } from "./crisp";
import type { Palette } from "./palette";

/** How deep behind the front face the words seem to stand. Glass makes what is in it look nearer than it is. */
const SEEMS = 0.11;

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying float vAlong;
  void main() {
    vUv = uv;
    vAlong = position.x;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D uWords;
  uniform float uRow;
  uniform float uHalf;
  uniform vec4 uState;
  uniform vec4 uMark;
  uniform vec3 uTone;
  uniform vec3 uInk;
  uniform vec3 uSoft;
  uniform vec3 uGap;
  varying vec2 vUv;
  varying float vAlong;
  ${CRISP}

  void main() {
    vec2 at = vec2(vUv.x, (uRow + vUv.y) / ${BARS}.0);
    float shown = 1.0 - smoothstep(-0.25, 0.25, vAlong - mix(-uHalf - 0.3, uHalf + 0.3, uState.y));
    vec3 ink = crisp(uWords, at).rgb;
    // The client's words slide in from the end where the light enters.
    float slid = at.x + (1.0 - uState.y) * 0.16;
    float said = crisp(uWords, vec2(slid, at.y)).g * step(slid, 1.0) * shown;
    float gap = ink.b * (1.0 - shown) * uMark.w;
    float solid = max(ink.r, max(said, gap)) * uState.w;
    if (solid < 0.004) discard;
    vec3 color = mix(uSoft, uInk, uState.x * 0.62) * ink.r + mix(uInk, uTone, (1.0 - uState.x) * 0.9) * said + uGap * gap;
    gl_FragColor = vec4(color * uState.w, solid);
  }
`;

/**
 * The words in one bar, as the reader sees them through its front. They are drawn apart from the glass, so they stay
 * as sharp as the screen on a machine that has to draw the glass itself more roughly. What the floor mirrors of them is
 * still traced with the glass.
 */
export class Engraving extends Mesh<PlaneGeometry, ShaderMaterial> {
  constructor(bar: Bar, index: number, { half }: Shape, words: Words, palette: Palette) {
    super(
      new PlaneGeometry(half.x * 2, half.y * 2).translate(0, 0, half.z - SEEMS),
      new ShaderMaterial({
        vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, premultipliedAlpha: true, depthWrite: false, depthTest: false,
        uniforms: {
          uWords: { value: words }, uRow: { value: BARS - 1 - index }, uHalf: { value: half.x },
          uState: { value: bar.state }, uMark: { value: bar.mark }, uTone: { value: bar.tone },
          uInk: { value: palette.ink }, uSoft: { value: palette.softInk }, uGap: { value: palette.gap },
        },
      }),
    );
    // After the bars and the floor, and before everything that flies in front of them.
    this.renderOrder = 3;
  }
}
