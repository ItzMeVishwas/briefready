import { Group, Mesh, PlaneGeometry, ShaderMaterial } from "three";
import type { Palette } from "./palette";
import type { Behind } from "./slab";

const VERTEX = /* glsl */ `
  varying vec2 vPlace;
  void main() {
    vPlace = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** The scene upside down, read from the picture of it, softer and fainter the further it is from the floor. */
const MIRROR = /* glsl */ `
  uniform mat4 uPlane;
  uniform sampler2D uBehind;
  uniform float uFloor;
  uniform float uStrength;
  varying vec2 vPlace;
  void main() {
    float below = uFloor - vPlace.y;
    vec4 clip = uPlane * vec4(vPlace.x, uFloor + below, 0.0, 1.0);
    vec2 at = clip.xy / clip.w * 0.5 + 0.5;
    float soft = 0.4 + below * 1.7;
    vec4 found = textureLod(uBehind, at, soft) * 0.4 + 0.3 * (textureLod(uBehind, at + vec2(0.0, 0.006 * soft), soft) + textureLod(uBehind, at - vec2(0.0, 0.006 * soft), soft));
    gl_FragColor = vec4(found.rgb / max(found.a, 0.001), found.a * uStrength * exp(-below * 2.1));
  }
`;

/** Light that falls through the glass onto the floor. */
const POOL = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  varying vec2 vPlace;
  void main() {
    vec2 at = vPlace * vec2(0.42, 0.30);
    float ring = exp(-dot(at, at) * 1.6);
    float core = exp(-pow(vPlace.x * 1.5, 2.0) - pow(vPlace.y * 0.52, 2.0));
    gl_FragColor = vec4(uColor, (ring * 0.45 + core * 0.55) * uStrength);
  }
`;

const REACH = { below: 3.4, across: 30 };

/** A lamp behind the scene, so the glass has something to bend and stands clear of the page. */
const HALO = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  varying vec2 vPlace;
  void main() {
    float far = length(vPlace * 2.0);
    gl_FragColor = vec4(uColor, pow(max(0.0, 1.0 - far), 1.7) * uStrength);
  }
`;

export class Halo extends Mesh<PlaneGeometry, ShaderMaterial> {
  constructor(palette: Palette) {
    super(
      new PlaneGeometry(1, 1),
      new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: HALO, transparent: true, depthTest: false, depthWrite: false, uniforms: { uColor: { value: palette.halo }, uStrength: { value: 0.62 } } }),
    );
    this.renderOrder = -4;
  }

  fit(width: number, middle: number, half: number) {
    this.scale.set(width * 2.1, half * 2.5, 1);
    this.position.set(width * 0.12, middle, -0.2);
  }
}

/** A polished floor under the scene. It is only ever seen by what it gives back. */
export class Floor extends Group {
  private readonly mirror: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly pool: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor(palette: Palette, behind: Behind) {
    super();
    const flat = { vertexShader: VERTEX, transparent: true, depthTest: false, depthWrite: false };
    this.mirror = new Mesh(
      new PlaneGeometry(REACH.across, REACH.below),
      new ShaderMaterial({ ...flat, fragmentShader: MIRROR, uniforms: { uPlane: { value: behind.plane }, uBehind: behind.picture, uFloor: { value: 0 }, uStrength: { value: 0.36 } } }),
    );
    this.pool = new Mesh(
      new PlaneGeometry(16, 14),
      new ShaderMaterial({ ...flat, fragmentShader: POOL, uniforms: { uColor: { value: palette.pool }, uStrength: { value: 0.5 } } }),
    );
    this.pool.rotation.x = -Math.PI / 2;
    this.pool.renderOrder = -3;
    this.mirror.renderOrder = -2;
    this.add(this.pool, this.mirror);
  }

  set level(floor: number) {
    // The plane is moved in its own space, so its places are places in the scene.
    this.mirror.geometry.dispose();
    this.mirror.geometry = new PlaneGeometry(REACH.across, REACH.below).translate(0, floor - REACH.below / 2, 0);
    this.mirror.material.uniforms.uFloor.value = floor;
    this.pool.position.y = floor;
  }
}
