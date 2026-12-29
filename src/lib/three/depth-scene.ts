import { PerspectiveCamera, Scene, Vector3 } from "three";
import { DIMENSIONS } from "../dimensions";
import { Slab } from "./slab";
import type { StageScene } from "./stage";

const SKY = new Vector3(0.22, 0.74, 0.97);
const ROSE = new Vector3(0.98, 0.44, 0.52);
/** How long one sweep takes, and how much later each pane lights than the one before it. */
const SWEEP = 1.1;
const LAG = 0.09;

export interface BackdropScene extends StageScene {
  /** A line of light rises once through every pane: sky for a finished review, rose for a stopped attack. */
  sweep: (tone: "done" | "stopped") => void;
}

/** The workspace backdrop: the landing page's glass, one slab for each part of a brief, standing far back. */
export function createDepthScene(): BackdropScene {
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 80);
  const slabs = DIMENSIONS.map((_, i) => {
    const slab = new Slab({ width: 0.12, height: 6.4, depth: 4 }, 0.9 - i * 0.09);
    slab.position.set(i * 2.6 - 7.8, 0, -i * 1.1);
    scene.add(slab);
    return slab;
  });
  const end = SWEEP + slabs.length * LAG;
  let clock = end;
  return {
    scene,
    camera,
    duration: 0,
    sweep(tone) {
      clock = 0;
      for (const slab of slabs) slab.tones[0].copy(tone === "done" ? SKY : ROSE);
    },
    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    update(_time, pointer, _scroll, step) {
      camera.position.set(-2.5 + pointer.x * 0.5, 0.6 - pointer.y * 0.25, 19);
      camera.lookAt(0, 0.8, 0);
      clock = Math.min(end, clock + step);
      slabs.forEach((slab, i) => {
        slab.rotation.y = -0.62 + i * 0.05;
        slab.light.set(pointer.x, pointer.y);
        const at = Math.min(1, Math.max(0, (clock - i * LAG) / SWEEP));
        slab.contacts[0].set(at * 7.4 - 3.7, Math.sin(at * Math.PI) * 1.6, 0, 0);
      });
      return clock < end;
    },
  };
}
