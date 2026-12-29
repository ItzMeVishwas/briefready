import { PerspectiveCamera, Scene } from "three";
import { DIMENSIONS } from "../dimensions";
import { Slab } from "./slab";
import type { StageScene } from "./stage";

/** The workspace backdrop: the landing page's glass, one slab for each part of a brief, standing far back. */
export function createDepthScene(): StageScene {
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 80);
  const slabs = DIMENSIONS.map((_, i) => {
    const slab = new Slab({ width: 0.12, height: 6.4, depth: 4 }, 0.9 - i * 0.09);
    slab.position.set(i * 2.6 - 7.8, 0, -i * 1.1);
    scene.add(slab);
    return slab;
  });
  return {
    scene,
    camera,
    duration: 0,
    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    update(_time, pointer) {
      camera.position.set(-2.5 + pointer.x * 0.5, 0.6 - pointer.y * 0.25, 19);
      camera.lookAt(0, 0.8, 0);
      slabs.forEach((slab, i) => {
        slab.rotation.y = -0.62 + i * 0.05;
        slab.light.set(pointer.x, pointer.y);
      });
      return false;
    },
  };
}
