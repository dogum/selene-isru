// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULTS, simulate } from "@selene-isru/engine";
import { CREW_CAP, surfaceCrewCount } from "../src/viewer/bindings";
import { CREW_URLS, ILMENITE_MODELS, SITE_MODELS } from "../src/viewer/assets/modelFiles";
import { SurfaceCrew, type CrewPlan } from "../src/viewer/dioramas/surfaceCrew";

const folder = new URL("../src/assets/crew/", import.meta.url);
const file = (name: string): Uint8Array => Uint8Array.from(readFileSync(new URL(name, folder)));
const names = readdirSync(folder).filter((name) => name.endsWith(".glb"));

/** Every model URL answers with its own file; textures need a browser, so the images are left out. */
function serve(fail = false): void {
  vi.stubGlobal("self", globalThis);
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const name = names.find((candidate) => String(url).includes(candidate.replace(".glb", "")));
    if (fail || name === undefined) return new Response(null, { status: 404 });
    return new Response(file(name).buffer as ArrayBuffer);
  }));
  vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation((_url, done) => {
    const texture = new THREE.Texture() as ReturnType<THREE.TextureLoader["load"]>;
    done?.(texture);
    return texture;
  });
  vi.spyOn(THREE.ImageBitmapLoader.prototype, "load").mockImplementation((_url, done) => done?.({} as ImageBitmap));
}

const PLAN: CrewPlan = {
  walk: [[0, 0], [6, 0], [6, 6], [0, 6]],
  posts: [[10, 0, 0], [12, 0, 0], [14, 0, 0]],
  rovers: [{ model: "openRover", spot: [0, 12, 0] }, { model: "pressurizedRover", spot: [12, 12, 0] }]
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("surface crew", () => {
  it("draws a pair at any site and more as the Moon Base camp grows", () => {
    const at = (patch: object) => surfaceCrewCount(simulate({ ...DEFAULTS, ...patch }));
    expect([at({}), at({ site: "polar" }), at({ site: "ridge", outpostLoadKw: 0 })]).toEqual([2, 2, 2]);
    expect(at({ site: "ridge", outpostLoadKw: 15 })).toBe(3);
    expect(at({ site: "ridge", outpostLoadKw: 200 })).toBe(CREW_CAP);
    // Everyone but the walker needs a post.
    for (const scene of ["equatorial", "ridge"]) {
      const source = readFileSync(new URL(`../src/viewer/dioramas/${scene}.ts`, import.meta.url), "utf8");
      const posts = /posts: \[(\[.*\])\]/.exec(source)?.[1];
      expect(posts?.match(/\[/g)).toHaveLength(CREW_CAP - 1);
    }
  });

  it("keeps the late models out of what a site waits for, and light enough to follow it", () => {
    expect(Object.keys(CREW_URLS)).toHaveLength(names.length);
    const waited = [...Object.values(SITE_MODELS).flat(), ...ILMENITE_MODELS];
    for (const url of Object.values(CREW_URLS)) expect(waited).not.toContain(url);
    for (const name of names) expect(file(name).byteLength, name).toBeLessThan(900 * 1024);
  });

  it("ships compressed models with the joints a walk needs", async () => {
    serve();
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    for (const name of names) {
      const bytes = file(name);
      const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + new DataView(bytes.buffer).getUint32(12, true))));
      expect(json.extensionsRequired, name).toContain("EXT_meshopt_compression");
      const { scene } = await loader.parseAsync(bytes.buffer as ArrayBuffer, "");
      const size = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.y, size.z), name).toBeGreaterThan(1.8);
      expect(Math.max(size.x, size.y, size.z), name).toBeLessThan(10);
      if (name !== "astronaut.glb") continue;
      expect(size.y).toBeGreaterThan(1.9);
      expect(size.y).toBeLessThan(2.2);
      for (const joint of ["Head", "LegL", "ShinL", "ArmL", "ForearmL", "LegR", "ShinR", "ArmR", "ForearmR"]) {
        expect(scene.getObjectByName(`Crew_${joint}`), joint).toBeDefined();
      }
    }
  });

  // Runs before the one below: a model that loaded once is remembered.
  it("leaves the site standing when the models cannot load, and skips them on Low", async () => {
    serve(true);
    const failed = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const crew = new SurfaceCrew(PLAN, () => 0);
    await crew.load(0);
    expect(fetch).not.toHaveBeenCalled();
    await crew.load(2);
    crew.setCount(4, true);
    crew.tick(1);
    expect(crew.group.children).toHaveLength(0);
    expect(failed).toHaveBeenCalledTimes(3);
  });

  it("walks one of the crew, stands the rest at their posts, and parks the camp's rover only at a camp", async () => {
    serve();
    const crew = new SurfaceCrew(PLAN, () => 3);
    crew.setCount(3, false);
    await crew.load(2);
    const people = crew.group.children.filter((child) => child.getObjectByName("Crew_Head"));
    expect(people.map((body) => body.visible)).toEqual([true, true, true, false]);
    expect(people[1]!.position.x).toBe(10);

    crew.tick(1);
    const [from, post] = [people[0]!.position.clone(), people[1]!.position.clone()];
    crew.tick(2);
    // Under a metre each second, on the ground, facing the way they go.
    const step = people[0]!.position.clone().sub(from);
    expect(Math.hypot(step.x, step.z)).toBeGreaterThan(0.6);
    expect(Math.hypot(step.x, step.z)).toBeLessThan(1);
    const facing = new THREE.Vector3(-1, 0, 0).applyQuaternion(people[0]!.quaternion);
    expect(facing.dot(step.setY(0).normalize())).toBeGreaterThan(0.95);
    expect(people[0]!.position.y).toBeGreaterThan(3.1);
    expect(people[0]!.position.y).toBeLessThan(3.3);
    expect(people[1]!.position).toEqual(post);

    const rovers = crew.group.children.filter((child) => !people.includes(child));
    expect(rovers.filter((rover) => rover.visible)).toHaveLength(1);
    crew.setCount(4, true);
    expect(rovers.every((rover) => rover.visible)).toBe(true);
    // With reduced motion nothing ticks again, so the newcomer is already at a post.
    expect(people[3]!.visible).toBe(true);
    expect([people[3]!.position.x, people[3]!.position.z]).toEqual(PLAN.posts[2]!.slice(0, 2));
    crew.dispose();
  });
});
