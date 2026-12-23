import type { MeasuredRidge } from "../../lib/ridgeSites";
import { modelBytes, TERRAIN_URLS } from "../assets/modelFiles";

// The layout python/tools/ridge_sites.py writes; see its scene_file().
const NEAR_M = 240;
const GRID_STEP_M = 5;
const GRID_SIDE = (2 * NEAR_M) / GRID_STEP_M + 1;
const RINGS = 56;
const BEARINGS = 240;
const HEIGHT_STEP_M = 0.02;
const ANGLE_STEP_RAD = (0.002 * Math.PI) / 180;
const EYE_M = 10;
/** Where the scene's outer edge stands; the rings run from NEAR_M at true scale to 300 km here. */
const EDGE = 996;

/**
 * NASA's elevation around one ridge, in scene metres about the plant's level.
 * Inside 240 m it is to scale. Beyond, distance is compressed and each point is
 * set to the angle it is really seen at from a 10 m mast, so the skyline is true.
 */
export class MeasuredTerrain {
  private readonly data: Int16Array;

  constructor(bytes: ArrayBuffer) {
    const count = GRID_SIDE * GRID_SIDE + RINGS * BEARINGS;
    if (bytes.byteLength !== count * 2) {
      throw new Error(`terrain file is ${bytes.byteLength} bytes, not ${count * 2}`);
    }
    const view = new DataView(bytes);
    this.data = Int16Array.from({ length: count }, (_, i) => view.getInt16(2 * i, true));
  }

  height(x: number, z: number): number {
    const range = Math.hypot(x, z);
    return range > NEAR_M ? this.ring(x, z, range) : this.near(x, z);
  }

  /** Catmull-Rom through the 5 m samples, so facets do not show underfoot. */
  private near(x: number, z: number): number {
    const u = (x + NEAR_M) / GRID_STEP_M, v = (z + NEAR_M) / GRID_STEP_M;
    const i = Math.min(GRID_SIDE - 2, Math.floor(u)), j = Math.min(GRID_SIDE - 2, Math.floor(v));
    const row = (r: number): number => {
      const at = Math.min(GRID_SIDE - 1, Math.max(0, r)) * GRID_SIDE;
      const p = (c: number): number => this.data[at + Math.min(GRID_SIDE - 1, Math.max(0, c))]!;
      return cubic(p(i - 1), p(i), p(i + 1), p(i + 2), u - i);
    };
    return HEIGHT_STEP_M * cubic(row(j - 1), row(j), row(j + 1), row(j + 2), v - j);
  }

  private ring(x: number, z: number, range: number): number {
    const outward = Math.min(RINGS - 1, ((range - NEAR_M) / (EDGE - NEAR_M)) * (RINGS - 1));
    const bearing = ((Math.atan2(x, -z) / (2 * Math.PI) + 1) % 1) * BEARINGS;
    const i = Math.min(RINGS - 2, Math.floor(outward)), j = Math.floor(bearing);
    const at = (ring: number, b: number): number => this.data[GRID_SIDE * GRID_SIDE + ring * BEARINGS + (b % BEARINGS)]!;
    const mix = (ring: number): number => at(ring, j) + (at(ring, j + 1) - at(ring, j)) * (bearing - j);
    const angle = (mix(i) + (mix(i + 1) - mix(i)) * (outward - i)) * ANGLE_STEP_RAD;
    return EYE_M + range * Math.tan(angle);
  }
}

function cubic(a: number, b: number, c: number, d: number, t: number): number {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

const ready = new Map<MeasuredRidge, MeasuredTerrain | null>();

/** A ridge's terrain, null if it could not be read, undefined until `loadTerrain` settles. */
export function terrainFor(ridge: MeasuredRidge): MeasuredTerrain | null | undefined {
  return ready.get(ridge);
}

/**
 * What a scene for this ridge stands on now. A transition can finish before the
 * ridge's terrain arrives: `ridge` is then undefined, which matches no ridge, so
 * the scene is rebuilt when it does.
 */
export function groundToBuild(ridge: MeasuredRidge | null): {
  ridge: MeasuredRidge | null | undefined;
  terrain: MeasuredTerrain | null;
} {
  const terrain = ridge === null ? null : terrainFor(ridge);
  return terrain === undefined ? { ridge: undefined, terrain: null } : { ridge, terrain };
}

export async function loadTerrain(ridge: MeasuredRidge): Promise<void> {
  try {
    ready.set(ridge, new MeasuredTerrain(await modelBytes(TERRAIN_URLS[ridge])));
  } catch (error) {
    console.warn(`[selene] no measured terrain for ${ridge}`, error);
    ready.set(ridge, null);
  }
}
