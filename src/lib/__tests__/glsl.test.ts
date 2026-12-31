import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Words that WebGL keeps for itself. A shader that names a value after one of them does not run at all, and nothing says so before the page is open. */
const KEPT = ("active asm atomic_uint attribute buffer cast class coherent common enum extern external filter fixed goto half hvec2 hvec3 hvec4 image1D image2D image3D "
  + "inline input interface long namespace noinline noperspective output partition patch precise public readonly resource restrict sample sampler1D sampler3DRect shared short "
  + "sizeof static subroutine superp template this typedef union unsigned using varying volatile writeonly").split(" ");
const TYPES = "float|int|uint|bool|[biu]?vec[234]|mat[234]|void";
const folder = join(process.cwd(), "src/lib/three");

const shaders = readdirSync(folder).flatMap((file) =>
  [...readFileSync(join(folder, file), "utf8").matchAll(/\/\* glsl \*\/ `([^`]*)`/g)].map((found, i) => ({ name: `${file} ${i + 1}`, code: found[1].replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "") })));

const namesIn = (code: string) => [...code.matchAll(new RegExp(`\\b(?:${TYPES})\\s+(\\w+)`, "g"))].map((found) => found[1]);

describe("the shaders", () => {
  it("are found, with the names they give", () => {
    expect(shaders.length).toBeGreaterThan(5);
    expect(namesIn("float cast = 1.0; vec3 tone;")).toEqual(["cast", "tone"]);
  });

  it.each(shaders)("name nothing after a word that WebGL keeps for itself: $name", ({ code }) => {
    expect(namesIn(code).filter((name) => KEPT.includes(name))).toEqual([]);
  });
});
