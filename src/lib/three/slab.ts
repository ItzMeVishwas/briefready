import { Matrix4, Mesh, ShaderMaterial, Vector2, Vector3, Vector4, type BufferGeometry, type Texture } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Palette } from "./palette";
import { STUDIO, studioUniforms } from "./studio";

export const MAX_CONTACTS = 6;

const VERTEX = /* glsl */ `
  varying vec3 vPlace;
  varying vec3 vFacing;
  varying vec3 vRay;
  void main() {
    vPlace = position;
    vFacing = normal;
    vRay = position - (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * A block of glass, traced ray by ray. A ray enters, bends, and crosses the block. Everything the scene has to show
 * lies in one plane through the middle of it, so where the ray meets that plane is exact, and the colour there is read
 * from a picture of the scene without its glass. Red, green and blue bend by different amounts, as they do in glass.
 * Text leaves a line of light in the block where it crosses.
 */
const FRAGMENT = /* glsl */ `
  uniform mat4 modelMatrix;
  uniform mat4 uPlane;
  uniform float uLift;
  uniform sampler2D uBehind;
  uniform vec3 uHalf;
  uniform float uMirror;
  uniform vec3 uDesk;
  uniform vec3 uTint;
  uniform vec3 uGlow;
  uniform vec4 uContacts[${MAX_CONTACTS}];
  uniform vec3 uTones[${MAX_CONTACTS}];
  varying vec3 vPlace;
  varying vec3 vFacing;
  varying vec3 vRay;
  ${STUDIO}

  vec3 room(vec3 place, vec3 dir) {
    // The lamps are near, so a flat face shows a different part of them at each end.
    return studio(normalize(mat3(modelMatrix) * dir + place * vec3(0.05, 0.075, 0.12)));
  }
  vec3 seen(vec3 at, vec3 otherwise) {
    vec4 clip = uPlane * vec4(at.x, at.y + uLift, at.z, 1.0);
    vec4 found = textureLod(uBehind, clip.xy / clip.w * 0.5 + 0.5, uMirror * 2.0);
    return found.rgb + otherwise * (1.0 - found.a);
  }
  vec3 through(vec3 start, vec3 dir, vec3 normal, float bend, out vec3 met, out float path, out float rim) {
    vec3 ray = refract(dir, normal, 1.0 / bend);
    vec3 reach = (sign(ray) * uHalf - start) / (ray + sign(ray) * 1e-5);
    float leaves = min(reach.x, min(reach.y, reach.z));
    float crosses = -start.z / ray.z;
    vec3 end = start + ray * leaves;
    vec3 near = abs(end / uHalf);
    // How close the ray leaves to a cut edge. Light collects there.
    vec3 gap = (1.0 - near) * uHalf;
    float second = gap.x + gap.y + gap.z - min(gap.x, min(gap.y, gap.z)) - max(gap.x, max(gap.y, gap.z));
    rim = exp(-second * 9.0);
    path = leaves;
    vec3 wall = normalize(sign(end) * pow(near, vec3(26.0)));
    vec3 away = refract(ray, -wall, bend);
    vec3 color;
    if (crosses > 0.0 && crosses < leaves) {
      met = start + ray * crosses;
      color = seen(met, mix(uDesk, room(end, ray), 0.12 + rim * 0.5));
    } else if (dot(away, away) > 0.5) {
      float later = -end.z / away.z;
      vec3 beyond = mix(uDesk, room(end, away), 0.14 + rim * 0.4);
      met = end;
      color = later > 0.0 ? seen(end + away * later, beyond) : beyond;
    } else {
      // Too shallow to get out, so it bounces off the inside.
      away = reflect(ray, -wall);
      vec3 back = end + away * (-end.z / away.z);
      bool inside = end.z * away.z < 0.0 && all(lessThan(abs(back), uHalf));
      met = inside ? back : end;
      color = inside ? seen(back, mix(uDesk, room(end, away), 0.4)) : mix(uDesk, room(end, away), 0.6);
    }
    return color;
  }

  void main() {
    vec3 normal = normalize(vFacing);
    vec3 dir = normalize(vRay);
    vec3 met;
    vec3 aside;
    float path;
    float rim;
    float skip;
    vec3 color = through(vPlace, dir, normal, 1.46, met, path, rim);
    color.r = through(vPlace, dir, normal, 1.435, aside, skip, skip).r;
    color.b = through(vPlace, dir, normal, 1.495, aside, skip, skip).b;

    color *= pow(uTint, vec3(0.35 + path * 0.42));
    color = mix(color, uGlow, clamp(rim * 0.42 + 0.05 * path, 0.0, 0.7));
    for (int i = 0; i < ${MAX_CONTACTS}; i++) {
      float gap = met.y + uLift - uContacts[i].x;
      float lit = (exp(-gap * gap * 46.0) * 0.8 + 0.3 * exp(-gap * gap * 3.4)) * uContacts[i].y;
      color = mix(color, uTones[i], clamp(lit, 0.0, 0.8));
    }

    float facing = max(0.0, -dot(normal, dir));
    float bevel = smoothstep(0.002, 0.16, 1.0 - max(abs(normal.x), max(abs(normal.y), abs(normal.z))));
    float shine = 0.06 + 0.94 * pow(1.0 - facing, 4.0);
    color = mix(color, room(vPlace, reflect(dir, normal)), clamp(shine + bevel * 0.78 + 0.12, 0.0, 0.96));

    float alpha = 1.0;
    if (uMirror > 0.0) alpha = uMirror * exp(-(vPlace.y + uHalf.y) * 2.2);
    gl_FragColor = vec4(color, alpha);
  }
`;

/** What every polished surface shares: the picture of the scene without its glass, and how to look a place up in it. */
export interface Behind {
  picture: { value: Texture | null };
  /** From a place in the scene to its place on the canvas. */
  plane: Matrix4;
}

const RADIUS = 0.1;

/** The gate, and its reflection in the floor. Both are drawn over whatever crosses the middle of the block. */
export class Slab extends Mesh<BufferGeometry, ShaderMaterial> {
  readonly contacts: Vector4[];
  readonly tones: Vector3[];
  readonly light: Vector2;
  readonly mirror: Mesh<BufferGeometry, ShaderMaterial>;
  /** Half of its width, height and depth. */
  readonly half: Vector3;
  private readonly lift: { value: number };
  private readonly width: number;
  private readonly depth: number;

  constructor(width: number, depth: number, palette: Palette, behind: Behind, light: Vector2) {
    const contacts = Array.from({ length: MAX_CONTACTS }, () => new Vector4());
    const tones = Array.from({ length: MAX_CONTACTS }, () => new Vector3());
    const half = new Vector3();
    const lift = { value: 0 };
    const glass = (mirror: number) =>
      new ShaderMaterial({
        vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, depthTest: false,
        uniforms: {
          ...studioUniforms(palette, light),
          uPlane: { value: behind.plane }, uLift: lift, uBehind: behind.picture, uHalf: { value: half }, uMirror: { value: mirror },
          uDesk: { value: palette.desk }, uTint: { value: palette.tint }, uGlow: { value: palette.glow },
          uContacts: { value: contacts }, uTones: { value: tones },
        },
      });
    const shape = new RoundedBoxGeometry(width, 1, depth, 5, RADIUS);
    super(shape, glass(0));
    this.width = width;
    this.depth = depth;
    this.lift = lift;
    this.contacts = contacts;
    this.tones = tones;
    this.half = half;
    this.light = light;
    this.renderOrder = 20;
    this.mirror = new Mesh(shape, glass(0.42));
    this.mirror.renderOrder = -1;
  }

  /** Stands it from `bottom` to `top`, with its reflection hanging below the floor. */
  stand(bottom: number, top: number, floor: number) {
    this.geometry.dispose();
    const shape = new RoundedBoxGeometry(this.width, top - bottom, this.depth, 5, RADIUS);
    this.geometry = this.mirror.geometry = shape;
    this.half.set(this.width / 2, (top - bottom) / 2, this.depth / 2);
    this.position.y = this.lift.value = (top + bottom) / 2;
    this.mirror.position.y = 2 * floor - this.position.y;
    this.mirror.scale.y = -1;
  }
}
