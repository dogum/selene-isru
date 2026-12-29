// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createSeededSiteDesign, siteAssetDefinition, type SiteEnvironment } from "@selene-isru/engine";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { MeasuredTerrain } from "../src/viewer/dioramas/measuredTerrain";
import { drapedRectangle, drapedRun, PlannerGround } from "../src/viewer/dioramas/plannerGround";

function measured(place: string): MeasuredTerrain {
  const file = readFileSync(`${process.cwd()}/src/assets/terrain/${place}.bin`);
  return new MeasuredTerrain(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
}

const GROUNDS: Array<[string, SiteEnvironment, MeasuredTerrain | null]> = [
  ["generated mare", "equatorial", null],
  ["crater", "polar", null],
  ["illustrated ridge", "ridge", null],
  ["Connecting Ridge", "ridge", measured("connecting-ridge")],
  ["Apollo 17", "equatorial", measured("apollo-17")]
];

/** What a ray from above meets, so the drawn triangles are the reference. */
function drawn(ground: PlannerGround, x: number, z: number): number {
  ground.mesh.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 400, z), new THREE.Vector3(0, -1, 0));
  return ray.intersectObject(ground.mesh, false)[0]!.point.y;
}

describe("planner ground (v0.61)", () => {
  it.each(GROUNDS)("levels each footprint of the reference design on the %s", (_, environment, terrain) => {
    const ground = new PlannerGround(environment, terrain, 200);
    const natural = ground.height(100, -100);
    const { assets } = createSeededSiteDesign(environment);
    expect(ground.grade(assets)).toBe(true);
    expect(ground.grade(assets)).toBe(false);
    for (const { kind, transform } of assets) {
      const { widthM, depthM } = siteAssetDefinition(kind)!.footprint;
      const level = ground.height(transform.xM, transform.zM);
      for (const a of [-0.5, -0.2, 0.3, 0.5]) {
        for (const b of [-0.5, 0.1, 0.5]) {
          // A close neighbour's shoulder can reach an edge, by less than 10 cm.
          expect(Math.abs(ground.height(transform.xM + a * widthM, transform.zM + b * depthM) - level), kind).toBeLessThan(0.1);
        }
      }
    }
    expect(ground.height(100, -100)).toBe(natural);
    for (const [x, z] of [[-30.3, -21.7], [12.4, 3.9], [61.2, -47.5]] as const) {
      expect(ground.height(x, z)).toBeCloseTo(drawn(ground, x, z), 3);
    }
    // Clearing the design gives the ground back.
    ground.grade([]);
    expect(ground.height(-30, -22)).toBeCloseTo(new PlannerGround(environment, terrain, 200).height(-30, -22), 5);
  });

  it("follows an asset that is moved and turned", () => {
    const ground = new PlannerGround("ridge", measured("connecting-ridge"), 200);
    const place = (xM: number, headingDeg: number) => ({ kind: "equatorial.cryo-farm", transform: { xM, zM: 40, headingDeg } });
    ground.grade([place(-40, 0)]);
    const before = ground.height(-40, 40), free = ground.height(40, 40);
    ground.grade([place(40, 45)]);
    expect(ground.height(-40, 40)).not.toBe(before);
    expect(ground.height(40, 40)).not.toBe(free);
    // The long side now runs along the turned axis: X east, Z south, heading clockwise from above.
    const { widthM } = siteAssetDefinition("equatorial.cryo-farm")!.footprint;
    const reach = (0.48 * widthM) / Math.SQRT2;
    expect(ground.height(40 + reach, 40 + reach)).toBeCloseTo(ground.height(40, 40), 2);
  });

  it("keeps draped lines, footprints, and routes just above the ground everywhere", () => {
    const ground = new PlannerGround("ridge", measured("connecting-ridge"), 200);
    const root = new THREE.Group();
    root.position.set(22, ground.height(22, -31), -31);
    root.rotation.y = -Math.PI / 6;
    const slab = new THREE.Mesh(drapedRectangle(24, 16));
    root.add(slab);
    ground.drape(slab, root, 0.08);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(drapedRun([[-90, 5], [90, 5]])));
    ground.drape(line, null, 0.1);
    root.updateMatrixWorld(true);
    for (const [object, lift] of [[slab, 0.08], [line, 0.1]] as const) {
      const points = object.geometry.getAttribute("position");
      for (let i = 0; i < points.count; i++) {
        const point = new THREE.Vector3().fromBufferAttribute(points, i).applyMatrix4(object.matrixWorld);
        expect(point.y - ground.height(point.x, point.z)).toBeCloseTo(lift, 4);
      }
    }
    const stops = [[-60, 1.4], [10, 0.7], [70, 1.4]].map(([x, lift]) => new THREE.Vector3(x!, ground.height(x!, 30) + lift!, 30));
    const path = ground.path(stops);
    expect(path[0]!.y).toBeCloseTo(stops[0]!.y, 9);
    expect(path.at(-1)!.y).toBeCloseTo(stops[2]!.y, 9);
    expect(Math.min(...path.map((point) => point.y - ground.height(point.x, point.z)))).toBeGreaterThan(0.69);
  });
});
