import { Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from "three";
import type { Palette } from "./palette";

const VERTEX = /* glsl */ `
  varying vec2 vPlace;
  void main() {
    vPlace = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** The document, in the colours of the theme: light spills onto it from the glass, and a soft sheen follows the pointer. */
const FRAGMENT = /* glsl */ `
  uniform vec2 uSize;
  uniform vec2 uLight;
  uniform float uOut;
  uniform vec3 uLow;
  uniform vec3 uHigh;
  uniform vec3 uSpill;
  uniform vec3 uCut;
  varying vec2 vPlace;

  float grain(vec2 p) {
    return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  }
  void main() {
    // The sheet slides out of the glass, so its far edge moves and the part inside the glass is the newest.
    float edge = uSize.x * uOut;
    if (vPlace.x > edge) discard;
    vec2 at = vec2(vPlace.x / uSize.x, vPlace.y / uSize.y + 0.5);
    vec3 color = mix(uLow, uHigh, smoothstep(0.0, 1.0, at.y));
    float sheen = at.x - 0.52 - uLight.x * 0.3 + (at.y - 0.5) * 0.35;
    color += 0.035 * exp(-sheen * sheen * 11.0);
    color = mix(color, uSpill, exp(-vPlace.x * 1.9) * 0.62);
    color += grain(vPlace * 90.0) * 0.012;
    // The far edge is cut, and catches a thin line of light.
    color = mix(color, uCut, smoothstep(0.05, 0.0, edge - vPlace.x) * 0.8);
    gl_FragColor = vec4(color, 1.0);
  }
`;

/** The finished brief, lying in the plane the text travels in. It starts in the middle of the glass, at x = 0. */
export class Sheet extends Mesh<PlaneGeometry, ShaderMaterial> {
  readonly light = new Vector2();
  readonly size = new Vector2(1, 1);

  constructor(palette: Palette) {
    super(
      new PlaneGeometry(1, 1).translate(0.5, 0, 0),
      new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false, transparent: true, uniforms: {} }),
    );
    this.material.uniforms = {
      uSize: { value: this.size }, uLight: { value: this.light }, uOut: { value: 1 },
      uLow: { value: palette.sheetLow }, uHigh: { value: palette.sheetHigh }, uSpill: { value: palette.spill }, uCut: { value: palette.cut },
    };
  }

  resize(width: number, top: number, bottom: number) {
    this.geometry.dispose();
    this.geometry = new PlaneGeometry(width, top - bottom).translate(width / 2, 0, 0);
    this.size.set(width, top - bottom);
    this.position.y = (top + bottom) / 2;
  }

  /** How far the sheet has come out of the glass, 0 to 1. */
  slide(out: number) {
    this.material.uniforms.uOut.value = out;
  }
}
