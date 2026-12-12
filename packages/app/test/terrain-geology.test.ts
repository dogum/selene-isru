import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import {
  disposeObject, makeCraterStrata, makeRockScatter, makeTerrain
} from "../src/viewer/dioramas/shared";
import {
  facetHeight, makeHorizonGeometry, polarRelief, rimRelief, surfaceColors
} from "../src/viewer/dioramas/geology";

// Geometry tests need no canvas, GPU or equipment downloads.
vi.mock("../src/viewer/textures", () => ({ getMaterialTextures: () => ({}) }));

function patch(sides: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(240, 240, sides, sides);
  geo.rotateX(-Math.PI / 2);
  const p = geo.getAttribute("position");
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  surfaceColors(geo);
  return geo;
}

function height(x: number, z: number): number {
  return Math.sin(x * 0.41) * Math.cos(z * 0.73);
}

describe("Lunar ground and scenic perimeter", () => {
  it("joins every edge vertex with matching normals, tint and texture coordinates", () => {
    const sides = 24;
    const g = patch(sides);
    const horizon = makeHorizonGeometry(g);
    const vertex = (geo: THREE.BufferGeometry, i: number) =>
      ["position", "normal", "color", "uv"].flatMap((name) => {
        const attr = geo.getAttribute(name);
        return Array.from(attr.array.slice(i * attr.itemSize, (i + 1) * attr.itemSize));
      });
    const boundary = new Set<string>();
    for (let i = 0; i < g.getAttribute("position").count; i++) {
      const x = i % (sides + 1), z = Math.floor(i / (sides + 1));
      if (x === 0 || x === sides || z === 0 || z === sides) boundary.add(vertex(g, i).join());
    }
    for (let i = 0; i < 4 * sides; i++) {
      expect(boundary.delete(vertex(horizon, i).join())).toBe(true);
    }
    expect(boundary.size).toBe(0);
    horizon.dispose();
    g.dispose();
  });

  it.each([120, 200, 256, 300])("keeps every face upward at %i subdivisions", (sides) => {
    const g = patch(sides);
    const h = makeHorizonGeometry(g);
    const p = h.getAttribute("position"), indices = h.getIndex()!.array;
    let minArea = Infinity;
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i], b = indices[i + 1], c = indices[i + 2];
      const x = p.getX(a), z = p.getZ(a);
      minArea = Math.min(minArea,
        (p.getZ(b) - z) * (p.getX(c) - x) - (p.getX(b) - x) * (p.getZ(c) - z));
    }
    expect(minArea).toBeGreaterThan(0);
    expect(indices.length / 3).toBeLessThan(100000);
    h.dispose();
    g.dispose();
  });

  it("anchors chips on either side of the same triangle diagonal used by the planner", () => {
    const g = patch(40);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
    const sample = facetHeight(height, 40);
    for (const [x, z] of [[0.4, 0.1], [5.2, 4.6], [-63.5, 20], [90.4, -15.2]]) {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 4, z), new THREE.Vector3(0, -1, 0));
      expect(sample(x, z)).toBeCloseTo(ray.intersectObject(mesh)[0].point.y, 5);
    }
    g.dispose();
    mesh.material.dispose();
  });

  it("preserves the polar floor and tower and station reference heights", () => {
    for (const [x, z] of [[-17, 5], [0, -57], [-18, -60.2], [18, -60.2], [29.8, -48.6]]) {
      expect(polarRelief(x, z)).toBe(Math.hypot(x, z));
      expect(rimRelief(x, z)).toBe(9);
    }
  });

  it("embeds outcrops on a steep bank and releases their instancing resources", () => {
    const sample = facetHeight((x, z) => 1.3 * Math.hypot(x, z) + 0.21 * height(x, z), 120);
    const group = makeCraterStrata([37, 41, 45, 49, 53], sample);
    const slabs = group.getObjectByName("Rim strata") as THREE.InstancedMesh;
    const vertices = slabs.geometry.getAttribute("position");
    const matrix = new THREE.Matrix4(), v = new THREE.Vector3();
    for (let i = 0; i < slabs.count; i++) {
      slabs.getMatrixAt(i, matrix);
      let lo = Infinity, hi = -Infinity;
      for (let j = 0; j < vertices.count; j++) {
        v.fromBufferAttribute(vertices, j).applyMatrix4(matrix);
        const gap = v.y - sample(v.x, v.z);
        lo = Math.min(lo, gap);
        hi = Math.max(hi, gap);
      }
      expect(lo).toBeLessThan(0);
      expect(hi).toBeGreaterThan(0);
    }
    const release = vi.fn();
    slabs.addEventListener("dispose", release);
    disposeObject(group);
    expect(release).toHaveBeenCalledOnce();
  });

  it("excludes graded benches and keeps scenery out of site picking", () => {
    const rocks = makeRockScatter({
      count: 42, radiusX: 29, radiusZ: 17, segments: 120, sampleHeight: height,
      exclude: (x, z) => Math.hypot(x, z) < 7
    });
    const chips = rocks.getObjectByName("Impact ejecta") as THREE.Mesh;
    const p = chips.geometry.getAttribute("position");
    let closest = Infinity;
    for (let i = 0; i < p.count; i++) closest = Math.min(closest, Math.hypot(p.getX(i), p.getZ(i)));
    expect(closest).toBeGreaterThan(6.7);
    expect(rocks.count).toBe(42);
    const ground = makeTerrain({ segments: 24 });
    const ray = new THREE.Raycaster(new THREE.Vector3(220, 160, 0), new THREE.Vector3(0, -1, 0));
    expect(ray.intersectObject(ground, true)).toHaveLength(0);
    ray.ray.origin.x = 50;
    expect(ray.intersectObject(ground, false).length).toBeGreaterThan(0);
    disposeObject(ground);
    disposeObject(rocks);
  });
});
