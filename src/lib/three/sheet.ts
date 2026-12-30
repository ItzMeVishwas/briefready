import { Mesh, ShaderMaterial, Vector2, type BufferGeometry } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Palette } from "./palette";
import { STUDIO, studioUniforms } from "./studio";

const VERTEX = /* glsl */ `
  uniform vec2 uMiddle;
  varying vec3 vPlace;
  varying float vAcross;
  varying vec3 vFacing;
  varying vec3 vDir;
  void main() {
    vPlace = position;
    vAcross = position.x + uMiddle.x;
    vFacing = normalize(mat3(modelMatrix) * normal);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vDir = world.xyz - cameraPosition;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/** The document, in the colours of the theme: light spills onto it from the glass, and a glint crosses it once it is finished. */
const FRAGMENT = /* glsl */ `
  uniform vec2 uSize;
  uniform float uGlint;
  uniform vec3 uLow;
  uniform vec3 uHigh;
  uniform vec3 uSpill;
  uniform vec3 uCut;
  varying vec3 vPlace;
  varying float vAcross;
  varying vec3 vFacing;
  varying vec3 vDir;
  ${STUDIO}

  float grain(vec2 p) {
    return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  }
  void main() {
    // It slides out from the middle of the glass. What has not come out yet is not there.
    if (vAcross < 0.0) discard;
    vec3 normal = normalize(vFacing);
    vec3 dir = normalize(vDir);
    vec2 at = vPlace.xy / uSize + 0.5;
    vec3 color = mix(uLow, uHigh, smoothstep(0.0, 1.0, at.y * 0.8 + at.x * 0.2));
    float sheen = at.x - 0.52 - uLight.x * 0.3 + (at.y - 0.5) * 0.35;
    color += 0.03 * exp(-sheen * sheen * 11.0);
    color = mix(color, uSpill, exp(-vAcross * 1.7) * 0.6);
    float glint = (at.x + at.y * 0.32) - uGlint * 1.9 + 0.25;
    color = mix(color, uCut, exp(-glint * glint * 90.0) * 0.30);
    // The rounded edges turn towards the lamps, so they are what shows how thick the sheet is.
    float turned = 1.0 - smoothstep(0.86, 0.995, dot(normal, -dir));
    color = mix(color, mix(uCut, studio(reflect(dir, normal)), 0.45), turned * 0.8);
    color += grain(vPlace.xy * 90.0) * 0.012;
    gl_FragColor = vec4(color, 1.0);
  }
`;

const THICK = 0.14;

/** The finished brief: a thin solid sheet whose face lies in the plane the text travels in. It comes out of the glass, at x = 0. */
export class Sheet extends Mesh<BufferGeometry, ShaderMaterial> {
  readonly size = new Vector2(1, 1);
  private readonly middle = new Vector2();

  constructor(palette: Palette, light: Vector2) {
    super(
      new RoundedBoxGeometry(1, 1, THICK, 3, 0.06),
      new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false, transparent: true, uniforms: {} }),
    );
    this.material.uniforms = {
      ...studioUniforms(palette, light),
      uSize: { value: this.size }, uMiddle: { value: this.middle }, uGlint: { value: 0 },
      uLow: { value: palette.sheetLow }, uHigh: { value: palette.sheetHigh }, uSpill: { value: palette.spill }, uCut: { value: palette.cut },
    };
    this.position.z = -THICK / 2;
  }

  resize(width: number, top: number, bottom: number) {
    this.geometry.dispose();
    this.geometry = new RoundedBoxGeometry(width, top - bottom, THICK, 3, 0.06);
    this.size.set(width, top - bottom);
    this.position.y = (top + bottom) / 2;
  }

  /** How far the sheet has come out of the glass, and how far a glint has crossed it, each 0 to 1. */
  slide(out: number, glint: number) {
    this.position.x = this.middle.x = this.size.x * (out - 0.5);
    this.material.uniforms.uGlint.value = glint;
  }
}
