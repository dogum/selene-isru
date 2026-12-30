import * as THREE from "three";
import { Simplex2 } from "../simplex";

// Illustrative, deterministic topography. The outer mountains are scenery,
// outside the planner's 240 m square and its elevation / placement contract.
const fractures = new Simplex2(1428);
const relief = new Simplex2(1106);
const albedo = new Simplex2(1972);
const { smoothstep, lerp, clamp } = THREE.MathUtils;

// Keep local clearance around the three tower bases and the power station.
// Blend across the shoulders rather than leveling the entire northern wall.
function installationMask(x: number, z: number): number {
  if (z > -34 || Math.abs(x) > 44) return 0;
  const sideTower = Math.hypot(Math.abs(x) - 18, z + 60.2);
  const midTower = Math.hypot(x, z + 57);
  const station = Math.hypot(x - 29.8, z + 48.6);
  return 1 - Math.min(
    smoothstep(Math.min(sideTower, midTower), 3.6, 9.1),
    smoothstep(station, 8.5, 13.6)
  );
}

/** Ground kept level for the ridge plant and its habitat on the western rim. */
export const RIDGE_PLANT_XZ = [-49.5, -28.5] as const;
export const RIDGE_HABITAT_XZ = [-57.5, -2] as const;

function ridgePlantMask(x: number, z: number): number {
  const plant = Math.hypot(x - RIDGE_PLANT_XZ[0], z - RIDGE_PLANT_XZ[1]);
  const camp = Math.hypot(x - RIDGE_HABITAT_XZ[0], z - RIDGE_HABITAT_XZ[1]);
  return 1 - smoothstep(Math.min(plant, camp), 9, 14.5);
}

/** Warp the radial coordinate before carving. Both the mesh and the grounded
 * assets use this profile. Leave the floor and the northern service benches level. */
export function polarRelief(x: number, z: number, ridgePlant = false): number {
  const r = Math.hypot(x, z);
  if (r <= 30 || r >= 84) return r;
  const wall = smoothstep(r, 30, 41) * (1 - smoothstep(r, 65, 84));
  const bench = ridgePlant ? Math.max(installationMask(x, z), ridgePlantMask(x, z)) : installationMask(x, z);
  const talus = fractures.fbm(x * 0.072, z * 0.072, 4, 2.11, 0.57);
  const spurs = relief.fbm(x * 0.035, z * 0.035, 3);
  return r + wall * (1 - bench) * (4.6 * spurs + 3.6 * talus);
}

/** Slumped rim sectors between the fixed northern installation pads. */
export function rimRelief(x: number, z: number, ridgePlant = false): number {
  const radius = Math.hypot(x, z);
  if (radius < 36 || radius > 83) return 9;
  const ridges = relief.fbm(x * 0.034, z * 0.034, 4, 2.06, 0.58);
  const facets = fractures.noise(x * 0.185, z * 0.185);
  const service = ridgePlant ? Math.max(installationMask(x, z), ridgePlantMask(x, z)) : installationMask(x, z);
  return 9 + (1 - service) * (5.2 * ridges + 0.91 * facets);
}

/** Paint metres in world space so sides and corners of the apron line up.
 * The same UVs feed all material maps. A low-frequency warp avoids a repeated
 * square lattice at oblique angles without adding another texture sampler. */
export function surfaceColors(
  geometry: THREE.BufferGeometry,
  impacts: ReadonlyArray<{ x: number; z: number; radius: number }> = []
): void {
  const pos = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const colors = new Float32Array(pos.count * 3);
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = pos.getY(i);
    const range = Math.sqrt(x * x + z * z);
    const far = smoothstep(range, 145, 385);
    const dust = albedo.noise(x * 0.039, z * 0.039);
    const flow = fractures.noise(x * 0.064, z * 0.064);
    const grit = relief.noise(x * 0.38 + flow, z * 0.38 + dust);
    const band = albedo.noise(x * 0.078 + y * 0.61, z * 0.047 - y * 0.26);
    const slope = 1 - Math.max(0, normal.getY(i));
    const exposure = smoothstep(slope, 0.01, 0.28);
    const strata = exposure * (0.34 * band + 0.17 * grit - 0.18);
    let tint = 0.77 + 0.12 * dust + 0.10 * flow + 0.08 * grit + strata;
    // Pale, asymmetric impact fans become thinner and broken away from the lip.
    for (const crater of impacts) {
      const dx = x - crater.x, dz = z - crater.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 6.25 * crater.radius * crater.radius) continue;
      const r = Math.sqrt(d2) / crater.radius + 0.054 * grit;
      const streak = albedo.noise(dx / (1 + r), dz / (1 + r));
      tint += 0.24 * bell(r - 1, 0.23) - 0.21 * bell(r, 0.73) +
        (0.10 + 0.21 * streak) * bell(r - 1.28, 0.52);
    }
    const cold = clamp(far * 0.87 + exposure * 0.65, 0, 1);
    // Coarse talus mottling is still legible once the close regolith grain
    // has been filtered away. Cooler dark bands collect in the rock faces.
    const marbling = far * (0.21 * band + 0.19 * grit - 0.17 * exposure);
    // A real mountain range is highland rock, about twice as bright as the mare at its foot.
    const massif = far * smoothstep(y / Math.max(1, range), 0.08, 0.2);
    const value = clamp(tint + marbling, 0.16, 1.22) * (1 - 0.26 * far) * (1 + 0.55 * massif);
    colors[3 * i] = value * (1 - 0.22 * cold);
    colors[3 * i + 1] = value * (0.994 + 0.012 * dust);
    colors[3 * i + 2] = value * (0.99 + 0.24 * cold);
    // Increase the physical texture scale in the far field to preserve
    // relief at grazing angles. Use one continuous projection at the join.
    const scale = (1 + Math.max(0, range - 145) / 170) ** -0.65 / 240;
    // On a mountainside the texture runs up the slope, or it would smear into streaks.
    const climb = 1 + (far * Math.max(0, y)) / Math.max(1, range);
    uv[2 * i] = 0.5 + (x * climb + dust * 1.12 + flow * 0.36) * scale;
    uv[2 * i + 1] = 0.5 - (z * climb + flow * 0.85 + dust * 0.42) * scale;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

function bell(offset: number, width: number): number {
  const distance = offset / width;
  return Math.exp(-distance * distance);
}

/** Faulted slopes across several irregular, discontinuous ridges. Frequencies
 * decrease with range, so the distant relief stays resolvable at low tiers. */
function rangeHeight(x: number, z: number, radius: number): number {
  const warp = relief.noise(x * 0.004, z * 0.004);
  const fault = relief.fbm(x * 0.005 + 0.38 * warp, z * 0.005, 3, 2.04, 0.47);
  const scar = fractures.fbm(x * 0.012, z * 0.012 + 0.42 * fault, 3);
  const talus = 0.5 - Math.abs(scar);
  const ridge = fractures.noise(x * 0.0024, z * 0.0024);
  const inner = bell(radius - 307 + 64 * ridge + 31 * fault, 64);
  const outer = bell(radius - 702 - 126 * warp + 51 * fault, 153);
  const foothill = bell(radius - 202 - 28 * warp, 48);
  const outcrop = relief.noise(x * 0.033 + warp, z * 0.033 + scar);
  const profile = 0.64 + 0.49 * fault + 0.3 * talus + 0.09 * outcrop;
  const massif = 0.94 + 0.46 * fractures.noise(1.7 * x / radius, 1.7 * z / radius);
  return 3.2 * fault + 1.8 * scar + 0.65 * outcrop +
    foothill * (2.6 + 4 * profile) +
    inner * (17 + 9 * warp + 7 * ridge) * profile +
    outer * (51 - 18 * ridge + 9 * warp) * profile * massif;
}

/** Extend the exact square boundary into concentric mountain belts. Each
 * tier uses one additional draw. The first band joins two grid edges to each
 * mountain edge. Logarithmic spacing keeps triangles compact at every range. */
export function makeHorizonGeometry(
  ground: THREE.PlaneGeometry,
  /** measured ground beyond the square; without it the ranges are illustrative */
  measured?: (x: number, z: number) => number
): THREE.BufferGeometry {
  const sides = ground.parameters.widthSegments;
  const columns = 2 * sides;
  const rings = Math.max(10, Math.round(sides * 0.27));
  const startRow = 2 * columns;
  const count = startRow + rings * columns;
  const points = new Float32Array(count * 3);
  const ArrayType = count > 65535 ? Uint32Array : Uint16Array;
  const indices = new ArrayType((3 + 2 * (rings - 1)) * columns * 3);
  const source = ground.getAttribute("position");
  const sourceNormal = ground.getAttribute("normal");
  const edge = new Uint32Array(startRow);
  const stride = sides + 1;
  for (let i = 0; i < sides; i++) {
    edge[i] = i;
    edge[i + sides] = sides + i * stride;
    edge[i + 2 * sides] = sides * stride + sides - i;
    edge[i + 3 * sides] = (sides - i) * stride;
  }
  for (let i = 0; i < startRow; i++) {
    const id = edge[i];
    points[3 * i] = source.getX(id);
    points[3 * i + 1] = source.getY(id);
    points[3 * i + 2] = source.getZ(id);
  }
  let cursor = 0;
  function tri(a: number, b: number, c: number): void {
    indices[cursor++] = a;
    indices[cursor++] = b;
    indices[cursor++] = c;
  }
  for (let i = 0; i < columns; i++) {
    const px = points[6 * i], pz = points[6 * i + 2], py = points[6 * i + 1];
    const base = Math.hypot(px, pz);
    const angle = Math.atan2(pz, px);
    const next = (i + 1) % columns;
    for (let j = 0; j < rings; j++) {
      const phase = (j + 1) / rings;
      const jitter = j > 0 && j < rings - 1;
      const t = phase + (jitter ? 0.21 * fractures.noise(0.83 * i, j * 0.67) / rings : 0);
      const a = angle + (jitter ? 0.86 * relief.noise(i * 0.73, j * 0.96) / columns : 0);
      const r = base * (996 / base) ** t;
      const x = r * Math.cos(a), z = r * Math.sin(a);
      const y = measured?.(x, z) ?? lerp(py, rangeHeight(x, z, r), smoothstep(r - base, 0, 46)) - 24 * smoothstep(r, 867, 996);
      const u = startRow + j * columns + i;
      const v = startRow + j * columns + next;
      points[u * 3] = x;
      points[u * 3 + 1] = y;
      points[u * 3 + 2] = z;
      if (j === 0) {
        tri(2 * i, 2 * i + 1, u);
        tri(2 * i + 1, 2 * next, v);
        tri(2 * i + 1, v, u);
      } else {
        tri(u - columns, v - columns, u);
        tri(v - columns, v, u);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(points, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  const normal = geo.getAttribute("normal");
  for (let i = 0; i < startRow; i++) {
    const id = edge[i];
    normal.setXYZ(i, sourceNormal.getX(id), sourceNormal.getY(id), sourceNormal.getZ(id));
  }
  surfaceColors(geo);
  // Match any near-field crater tint that reaches the join.
  const groundTint = ground.getAttribute("color");
  const tint = geo.getAttribute("color");
  for (let i = 0; groundTint && i < startRow; i++) {
    const id = edge[i];
    tint.setXYZ(i, groundTint.getX(id), groundTint.getY(id), groundTint.getZ(id));
  }
  return geo;
}

/** Project basalt vertices onto intersecting fracture planes. Retain hard
 * edges and darken contact faces where the slab sinks into the soil. */
export function fractureGeometry(seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.getAttribute("position");
  const uv = geo.getAttribute("uv");
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const face = Math.min(y, 0.76 - 0.11 * x + 0.21 * z, 0.84 + x * 0.61 + 0.16 * z);
    const side = Math.min(x, 0.71 + 0.32 * y + 0.33 * z);
    const grain = fractures.noise(x * 2.4 + z, y * 2.6 + seed);
    const size = 0.54 * (1 + grain * 0.16);
    pos.setXYZ(i, size * side, size * face * 0.84 - 0.064, size * z * 0.79);
    const value = 0.38 + 0.56 * smoothstep(face, -0.24, 0.53) + 0.15 * grain;
    colors.set([value * 0.96, value * 0.98, value * 1.04], 3 * i);
    uv.setXY(i, uv.getX(i) * 0.07, uv.getY(i) * 0.07);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

type Elevation = (x: number, z: number) => number;

/** PlaneGeometry uses the top-right / bottom-left diagonal in each cell.
 * Interpolate on that specific triangle for flakes smaller than a grid cell. */
export function facetHeight(sample: Elevation, segments: number): Elevation {
  const step = 240 / segments;
  const cache = new Map<number, number>();
  const h = (i: number, j: number): number => {
    const key = j * (segments + 1) + i;
    let y = cache.get(key);
    if (y === undefined) {
      y = sample(Math.fround(i * step - 120), Math.fround(j * step - 120));
      cache.set(key, y);
    }
    return y;
  };
  return (x: number, z: number) => {
    const u = (x + 120) / step, v = (z + 120) / step;
    const i = clamp(Math.floor(u), 0, segments - 1);
    const j = clamp(Math.floor(v), 0, segments - 1);
    const a = u - i, b = v - j;
    return a + b < 1
      ? h(i, j) * (1 - a - b) + h(i + 1, j) * a + h(i, j + 1) * b
      : h(i + 1, j + 1) * (a + b - 1) + h(i, j + 1) * (1 - a) + h(i + 1, j) * (1 - b);
  };
}

/** Broken rock chips embedded at the actual triangle height. Each patch is
 * fused into a single static surface draw instead of individual scene nodes. */
export function makeEjecta(
  random: () => number,
  sample: Elevation,
  scatter: {
    count: number;
    radiusX: number;
    radiusZ: number;
    center?: THREE.Vector3;
    exclude?: (x: number, z: number) => boolean;
  }
): THREE.BufferGeometry {
  const count = scatter.count * 9;
  const points = new Float32Array(count * 6 * 3);
  const colors = new Float32Array(points.length);
  const uv = new Float32Array(count * 6 * 2);
  const faces = new Uint16Array(count * 8 * 3);
  const centerX = scatter.center?.x ?? 0, centerZ = scatter.center?.z ?? 0;
  let size = 0;
  for (let i = 0; i < scatter.count; i++) {
    const theta = random() * Math.PI * 2;
    const r = Math.sqrt(random());
    const x = centerX + r * Math.cos(theta) * scatter.radiusX;
    const z = centerZ + r * Math.sin(theta) * scatter.radiusZ;
    const direction = random() * Math.PI * 2;
    for (let j = 0; j < 9; j++) {
      const angle = direction + (random() - 0.5) * 1.5;
      const range = random() ** 2 * 6.6;
      const px = x + Math.cos(angle) * range, pz = z + Math.sin(angle) * range;
      if (Math.abs(px) >= 119 || Math.abs(pz) >= 119 || scatter.exclude?.(px, pz)) continue;
      const d = (0.046 + 0.21 * random() ** 3) / (1 + range * 0.15);
      const y = sample(px, pz);
      const start = 6 * size;
      const shade = 0.44 + 0.74 * random();
      for (let k = 0; k < 6; k++) {
        const v = start + k;
        const a = k * Math.PI / 2 + angle + 0.4 * random();
        const ox = (k < 4 ? 1 : 0.23) * d * Math.cos(a);
        const oz = (k < 4 ? 0.76 : 0.12) * d * Math.sin(a);
        const oy = d * (k === 4 ? 0.46 + 0.52 * random() : k === 5 ? -0.88 : (random() - 0.47) * 0.47);
        points[3 * v] = px + ox;
        points[3 * v + 1] = y + oy;
        points[3 * v + 2] = pz + oz;
        colors.fill(shade * (k === 4 ? 1.25 : 0.58), 3 * v, 3 * v + 3);
        uv[2 * v] = ox * 0.14;
        uv[2 * v + 1] = oz * -0.14;
        if (k < 4) {
          const next = start + (k + 1) % 4;
          faces.set([next, v, start + 4, v, next, start + 5], 24 * size + k * 6);
        }
      }
      size++;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(points.subarray(0, size * 18), 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors.subarray(0, size * 18), 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv.subarray(0, size * 12), 2));
  geo.setIndex(new THREE.BufferAttribute(faces.subarray(0, size * 24), 1));
  geo.computeVertexNormals();
  return geo;
}
