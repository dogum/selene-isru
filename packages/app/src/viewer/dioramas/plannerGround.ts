import type { SiteDesignDocument, SiteEnvironment } from "@selene-isru/engine";
import { siteAssetDefinition } from "@selene-isru/engine";
import * as THREE from "three";
import { EQUATORIAL_LAYOUT, onMeasuredGround } from "./equatorial";
import type { MeasuredTerrain } from "./measuredTerrain";
import { ridgeRelief } from "./ridge";
import { makeTerrain, type TerrainOpts } from "./shared";

const HALF = 120;
/** Level ground kept around a footprint, wider than one terrain cell so its edge stays flat [scene m]. */
const APRON = 1.5;
/** Width of the slope from a bench back to natural ground [scene m]. */
const SHOULDER = 3;
/** Spacing of draped points, close to a terrain cell [scene m]. */
const DRAPE_STEP = 1.2;

type Placed = Pick<SiteDesignDocument["assets"][number], "kind" | "transform">;

interface Bench {
  x: number;
  z: number;
  cos: number;
  sin: number;
  halfWidth: number;
  halfDepth: number;
}

function terrainFor(environment: SiteEnvironment, measured: MeasuredTerrain | null, segments: number): TerrainOpts {
  if (measured !== null) {
    const { relief, noiseAmp, horizon } = onMeasuredGround(EQUATORIAL_LAYOUT, measured);
    return { carve: relief, noiseAmp, horizon, segments };
  }
  if (environment === "ridge") return { carve: ridgeRelief, segments };
  return environment === "polar"
    ? { noiseAmp: 0.72, noiseScale: 0.012, segments }
    : { noiseAmp: 0.5, noiseScale: 0.01, segments };
}

const TINT: Record<SiteEnvironment, { color: number; emissive: number; glow: number }> = {
  equatorial: { color: 0xb7afa4, emissive: 0x0d0b09, glow: 0.08 },
  ridge: { color: 0xb4b2ae, emissive: 0x101316, glow: 0.12 },
  polar: { color: 0x747b82, emissive: 0x18222a, glow: 0.42 }
};

/**
 * The planner's ground: natural terrain, with a level bench cut and filled
 * under each placed footprint. Heights are read from the drawn triangles, so
 * whatever is draped on them is never cut by them.
 */
export class PlannerGround {
  readonly mesh: THREE.Mesh;
  private readonly natural: Float32Array;
  private readonly position: THREE.BufferAttribute;
  private readonly segments: number;
  private readonly step: number;
  private graded = "";

  constructor(environment: SiteEnvironment, measured: MeasuredTerrain | null, segments: number) {
    this.segments = segments;
    this.step = (2 * HALF) / segments;
    this.mesh = makeTerrain(terrainFor(environment, measured, segments));
    this.position = this.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    this.natural = Float32Array.from({ length: this.position.count }, (_, i) => this.position.getY(i));
    const material = this.mesh.material as THREE.MeshStandardMaterial;
    const { color, emissive, glow } = TINT[environment];
    material.color.setHex(color);
    material.emissive.setHex(emissive);
    material.emissiveIntensity = glow;
  }

  /** Height of the drawn ground; past its edge, of the edge. */
  height(x: number, z: number): number {
    return this.read(x, z, (i) => this.position.getY(i));
  }

  /** Levels a bench under every asset. False when none has moved since the last call. */
  grade(assets: readonly Placed[]): boolean {
    const key = JSON.stringify(assets.map(({ kind, transform }) => [kind, transform.xM, transform.zM, transform.headingDeg]));
    if (key === this.graded) return false;
    this.graded = key;
    const weight = new Float32Array(this.natural.length);
    const level = new Float32Array(this.natural.length);
    const cover = new Float32Array(this.natural.length);
    for (const asset of assets) {
      const bench = benchFor(asset);
      const y = this.meanHeight(bench);
      const reach = Math.hypot(bench.halfWidth, bench.halfDepth) + APRON + SHOULDER;
      const cell = (value: number, round: (v: number) => number): number =>
        Math.min(this.segments, Math.max(0, round((value + HALF) / this.step)));
      for (let j = cell(bench.z - reach, Math.floor); j <= cell(bench.z + reach, Math.ceil); j++) {
        for (let i = cell(bench.x - reach, Math.floor); i <= cell(bench.x + reach, Math.ceil); i++) {
          const away = distanceTo(bench, i * this.step - HALF, j * this.step - HALF);
          const share = 1 - THREE.MathUtils.smoothstep(away, APRON, APRON + SHOULDER);
          if (share <= 0) continue;
          // Between two benches the nearer one's level wins.
          const at = j * (this.segments + 1) + i, near = share / (away + 0.01);
          weight[at]! += near;
          level[at]! += near * y;
          cover[at] = Math.max(cover[at]!, share);
        }
      }
    }
    for (let i = 0; i < this.natural.length; i++) {
      const share = cover[i]!;
      this.position.setY(i, share > 0 ? this.natural[i]! + share * (level[i]! / weight[i]! - this.natural[i]!) : this.natural[i]!);
    }
    this.position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.mesh.geometry.computeBoundingSphere();
    return true;
  }

  /** Lays a mesh or line on the ground. `lift` is its height above it; its own X and Z are kept. */
  drape(object: THREE.Mesh | THREE.Line, root: THREE.Object3D | null, lift: number): void {
    const points = object.geometry.getAttribute("position") as THREE.BufferAttribute;
    const cos = Math.cos(root?.rotation.y ?? 0), sin = Math.sin(root?.rotation.y ?? 0);
    const at = root?.position ?? new THREE.Vector3();
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), z = points.getZ(i);
      points.setY(i, this.height(at.x + cos * x + sin * z, at.z - sin * x + cos * z) - at.y + lift);
    }
    points.needsUpdate = true;
    object.geometry.computeBoundingSphere();
  }

  /** The path between stops laid over the ground, each stop keeping its own height above it. */
  path(stops: readonly THREE.Vector3[]): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    for (let i = 1; i < stops.length; i++) {
      const from = stops[i - 1]!, to = stops[i]!;
      const lift = [from, to].map((stop) => stop.y - this.height(stop.x, stop.z)) as [number, number];
      const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / DRAPE_STEP));
      for (let k = i === 1 ? 0 : 1; k <= steps; k++) {
        const point = from.clone().lerp(to, k / steps);
        point.y = this.height(point.x, point.z) + lift[0] + (lift[1] - lift[0]) * (k / steps);
        out.push(point);
      }
    }
    return out;
  }

  /** Cut and fill in balance: the bench sits at the mean height of the ground it covers. */
  private meanHeight(bench: Bench): number {
    let sum = 0;
    for (let a = -2; a <= 2; a++) {
      for (let b = -2; b <= 2; b++) {
        const lx = (a / 2) * bench.halfWidth, lz = (b / 2) * bench.halfDepth;
        sum += this.read(
          bench.x + bench.cos * lx - bench.sin * lz,
          bench.z + bench.sin * lx + bench.cos * lz,
          (i) => this.natural[i]!
        );
      }
    }
    return sum / 25;
  }

  /** On the triangle PlaneGeometry draws, split along the cell's top-right to bottom-left diagonal. */
  private read(x: number, z: number, at: (index: number) => number): number {
    const u = THREE.MathUtils.clamp((x + HALF) / this.step, 0, this.segments);
    const v = THREE.MathUtils.clamp((z + HALF) / this.step, 0, this.segments);
    const i = Math.min(this.segments - 1, Math.floor(u)), j = Math.min(this.segments - 1, Math.floor(v));
    const a = u - i, b = v - j, row = this.segments + 1, k = j * row + i;
    return a + b < 1
      ? at(k) * (1 - a - b) + at(k + 1) * a + at(k + row) * b
      : at(k + row + 1) * (a + b - 1) + at(k + row) * (1 - a) + at(k + 1) * (1 - b);
  }
}

function benchFor({ kind, transform }: Placed): Bench {
  const footprint = siteAssetDefinition(kind)?.footprint;
  const heading = THREE.MathUtils.degToRad(transform.headingDeg);
  return {
    x: transform.xM,
    z: transform.zM,
    cos: Math.cos(heading),
    sin: Math.sin(heading),
    halfWidth: (footprint?.widthM ?? 8) / 2,
    halfDepth: (footprint?.depthM ?? 8) / 2
  };
}

/** From a point to a bench's footprint, zero inside it. */
function distanceTo(bench: Bench, x: number, z: number): number {
  const dx = x - bench.x, dz = z - bench.z;
  return Math.hypot(
    Math.max(0, Math.abs(dx * bench.cos + dz * bench.sin) - bench.halfWidth),
    Math.max(0, Math.abs(dz * bench.cos - dx * bench.sin) - bench.halfDepth)
  );
}

/** A flat rectangle with enough points to follow the ground once draped. */
export function drapedRectangle(width: number, depth: number): THREE.PlaneGeometry {
  return new THREE.PlaneGeometry(width, depth, Math.ceil(width / DRAPE_STEP), Math.ceil(depth / DRAPE_STEP)).rotateX(-Math.PI / 2);
}

/** Points along straight runs, close enough together to be draped. */
export function drapedRun(corners: ReadonlyArray<readonly [number, number]>): THREE.Vector3[] {
  return corners.flatMap(([x, z], i) => {
    const next = corners[i + 1];
    if (next === undefined) return [new THREE.Vector3(x, 0, z)];
    const steps = Math.max(1, Math.ceil(Math.hypot(next[0] - x, next[1] - z) / DRAPE_STEP));
    return Array.from({ length: steps }, (_, k) =>
      new THREE.Vector3(x + ((next[0] - x) * k) / steps, 0, z + ((next[1] - z) * k) / steps));
  });
}
