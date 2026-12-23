// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ILMENITE_MODELS, MODEL_URLS, modelBytes, prefetchSiteModels, SITE_MODELS } from "../src/viewer/assets/modelFiles";
import { Simplex2 } from "../src/viewer/simplex";

const read = (path: string): string => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("site loading", () => {
  it("lists every model file, and as many per site as the viewer waits for", () => {
    const files = readdirSync(fileURLToPath(new URL("../src/assets/models", import.meta.url))).filter((file) => file.endsWith(".glb"));
    expect(new Set(Object.values(MODEL_URLS)).size).toBe(files.length);
    expect(read("../src/viewer/Viewer.ts")).toContain('site === "polar" ? 7 : 8');
    expect([SITE_MODELS.equatorial, SITE_MODELS.ridge, SITE_MODELS.polar].map((urls) => new Set(urls).size)).toEqual([8, 8, 7]);
    // The ilmenite plant brings its own two models and leaves the reactor and casting yard behind.
    expect(new Set(ILMENITE_MODELS).size).toBe(8);
    expect(ILMENITE_MODELS).toEqual(expect.arrayContaining([MODEL_URLS.ilmeniteBeneficiation, MODEL_URLS.ilmeniteReduction]));
    expect(ILMENITE_MODELS).not.toContain(MODEL_URLS.mreReactor);
    expect(ILMENITE_MODELS).not.toContain(MODEL_URLS.castingYard);
  });

  it("downloads a model once, and tries again after a failure", async () => {
    const fetch = vi.fn(async () => new Response(new Uint8Array([1, 2, 3])));
    vi.stubGlobal("fetch", fetch);
    prefetchSiteModels("polar");
    const [first, again] = await Promise.all([modelBytes(MODEL_URLS.receiverPlant), modelBytes(MODEL_URLS.receiverPlant)]);
    expect(first).toBe(again);
    expect(fetch).toHaveBeenCalledTimes(7);

    fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(modelBytes("/missing.glb")).rejects.toThrow("503");
    await expect(modelBytes("/missing.glb")).resolves.toHaveProperty("byteLength", 3);
  });

  it("keeps the 3D engine out of what the shell must load first", () => {
    for (const path of ["../src/App.tsx", "../src/main.tsx", "../src/viewer/assets/modelFiles.ts", "../src/viewer/bindings.ts"]) {
      expect(read(path)).not.toMatch(/^import (?!type).*(from "three|\/Scene"|\/Viewer"|loadModel)/m);
    }
  });

  it("draws the same terrain noise it always has", () => {
    const noise = new Simplex2(1969);
    let sum = 0;
    for (let i = 0; i < 500; i++) sum += noise.fbm(i * 0.37, i * -0.21, 4) * i;
    expect(sum).toBe(-1633.8136514548935);
  });
});
