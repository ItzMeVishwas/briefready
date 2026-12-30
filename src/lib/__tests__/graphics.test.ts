import { describe, expect, it } from "vitest";
import { drawnBySoftware } from "@/lib/three/graphics";

describe("drawnBySoftware", () => {
  it.each([
    "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)",
    "Google SwiftShader",
    "llvmpipe (LLVM 15.0.7, 256 bits)",
    "Mesa OffScreen",
    "softpipe",
    "ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "Apple Software Renderer",
  ])("keeps the scene still on %s", (renderer) => expect(drawnBySoftware(renderer)).toBe(true));

  it.each([
    "ANGLE (AMD, AMD Radeon 780M Graphics (0x000015BF) Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "ANGLE (NVIDIA, NVIDIA GeForce RTX 4050 Laptop GPU (0x000028A1) Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)",
    "Apple GPU",
    "Adreno (TM) 619",
    "Mali-G57 MC2",
    "PowerVR B-Series BXM-8-256",
    "Mesa Intel(R) Xe Graphics (TGL GT2)",
    "Radeon R9 200 Series, or similar",
    // A browser that will not say gets the scene. Hiding it by mistake costs more than a slow first second.
    "", "WebKit WebGL", "Mozilla",
  ])("draws it on %s", (renderer) => expect(drawnBySoftware(renderer)).toBe(false));
});
