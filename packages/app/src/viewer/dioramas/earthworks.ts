import type { PadMethod } from "@selene-isru/engine";
import * as THREE from "three";
import { Simplex2 } from "../simplex";
import { surfaceColors } from "./geology";
import { copyUvToAo, flatMat, impacts, makeLander, makeScuffedRegolith, materialMaps, pbrMat, roundedBox } from "./shared";

export interface BermOptions {
  /** centre of the ring in scene coordinates */
  center: THREE.Vector3;
  radiusX: number;
  radiusZ: number;
  /** arc covered [rad], measured from +x toward +z; a gap leaves room for a road or feeder */
  from?: number;
  to?: number;
  /** half of the toe-to-toe width at height 1, as a multiple of the height */
  spread?: number;
  rotation?: number;
  /** segments along the crest */
  segments?: number;
  /** grade the crest is held above where the ground falls away; omit to follow the ground */
  level?: number;
  /** the terrain's own material, for a rise that was always there rather than heaped up */
  natural?: THREE.Material;
  sampleHeight: (x: number, z: number) => number;
}

const PROFILE = 9;
const noise = new Simplex2(34);

function regolithMat(color = 0x7b7771): THREE.MeshStandardMaterial {
  const { normalMap, roughnessMap } = materialMaps("regolith");
  return pbrMat(color, {
    normalMap, roughnessMap, roughness: 1, metalness: 0, normalScale: 0.5, envMapIntensity: 0.14
  });
}

/**
 * Dumped regolith heaped in an arc and draped on the terrain. `setHeight`
 * reshapes the one mesh in place, so a berm that follows a model result costs a
 * vertex update rather than a rebuild.
 */
export class Berm {
  readonly mesh: THREE.Mesh;
  private readonly rows: number;
  private height = -1;

  constructor(private readonly opts: BermOptions) {
    this.rows = (opts.segments ?? 72) + 1;
    const count = this.rows * PROFILE;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    const index: number[] = [];
    for (let i = 0; i < this.rows - 1; i++) {
      for (let j = 0; j < PROFILE - 1; j++) {
        const a = i * PROFILE + j;
        index.push(a, a + PROFILE, a + 1, a + 1, a + PROFILE, a + PROFILE + 1);
      }
    }
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, opts.natural ?? regolithMat());
    this.mesh.name = opts.natural ? "Natural rise" : "Regolith berm";
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.setHeight(1);
  }

  setHeight(height: number): void {
    if (height === this.height) return;
    this.height = height;
    const { center, radiusX, radiusZ, sampleHeight } = this.opts;
    const from = this.opts.from ?? 0;
    const to = this.opts.to ?? Math.PI * 2;
    const closed = to - from >= Math.PI * 2 - 1e-6;
    const spin = this.opts.rotation ?? 0;
    const half = height * (this.opts.spread ?? 1.35);
    const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const uv = this.mesh.geometry.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < this.rows; i++) {
      const u = i / (this.rows - 1);
      const a = from + (to - from) * u;
      // The open ends run out at the angle of repose.
      const end = closed ? 1 : THREE.MathUtils.smoothstep(Math.min(u, 1 - u) * (this.rows - 1), 0, 5);
      const nx = Math.cos(a), nz = Math.sin(a);
      const lump = 1 + 0.13 * noise.noise(nx * 3.1 + center.x, nz * 3.1 + center.z);
      for (let j = 0; j < PROFILE; j++) {
        const v = (j / (PROFILE - 1)) * 2 - 1;
        const across = v * half * lump * (0.35 + 0.65 * end);
        const lx = nx * radiusX + nx * across;
        const lz = nz * radiusZ + nz * across;
        const x = center.x + lx * Math.cos(spin) + lz * Math.sin(spin);
        const z = center.z - lx * Math.sin(spin) + lz * Math.cos(spin);
        const grain = 0.07 * height * noise.noise(x * 0.9, z * 0.9);
        const ground = sampleHeight(x, z);
        const base = Math.max(ground, this.opts.level ?? ground);
        const y = ground + (1 - v * v) * (base - ground + height * lump + grain) * end;
        // Toes sink a little, so no edge floats over a terrain facet.
        pos.setXYZ(i * PROFILE + j, x, Math.abs(v) === 1 ? y - 0.12 : y, z);
        // The terrain plane's own mapping, so the grain matches across the toe.
        uv.setXY(i * PROFILE + j, x / 240 + 0.5, 0.5 - z / 240);
      }
    }
    pos.needsUpdate = true;
    uv.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    if (this.opts.natural) {
      surfaceColors(this.mesh.geometry, impacts);
      copyUvToAo(this.mesh.geometry);
    }
    this.mesh.geometry.computeBoundingSphere();
  }
}

/** Cast billets on skids: a row of low stacks, rows of five in each, alternate layers turned across each other. */
const BILLETS_PER_STACK = 15;
const STACK_SPACING_M = 2.3;

export class BilletStack {
  readonly group = new THREE.Group();
  private readonly billets: THREE.InstancedMesh;
  private readonly skids: THREE.Group[] = [];

  /** The first stack's place; the rest stand along +x, each on its own ground. */
  constructor(cap: number, detail: number, x: number, z: number, sampleHeight: (x: number, z: number) => number) {
    this.group.position.set(x, 0, z);
    const ground = (stack: number): number => sampleHeight(x + stack * STACK_SPACING_M, z);
    this.billets = new THREE.InstancedMesh(
      roundedBox(1.7, 0.2, 0.26, 0.035, 1),
      flatMat(0xb4b6ba, { roughness: 0.5, metalness: 0.55, envMapIntensity: 1 }),
      cap
    );
    const m = new THREE.Matrix4();
    const turned = new THREE.Matrix4().makeRotationY(Math.PI / 2);
    for (let i = 0; i < cap; i++) {
      const stack = Math.floor(i / BILLETS_PER_STACK);
      const layer = Math.floor((i % BILLETS_PER_STACK) / 5);
      const across = ((i % 5) - 2) * 0.35;
      m.makeTranslation(0, 0.24 + layer * 0.205, across);
      if (layer % 2 === 1) m.premultiply(turned);
      m.elements[12] += stack * STACK_SPACING_M;
      m.elements[13] += ground(stack);
      this.billets.setMatrixAt(i, m);
    }
    this.billets.computeBoundingSphere();
    this.billets.castShadow = this.billets.receiveShadow = true;
    const skidMat = flatMat(0x3c4046, { roughness: 0.7, metalness: 0.5 });
    for (let stack = 0; stack < cap / BILLETS_PER_STACK; stack++) {
      const skid = new THREE.Group();
      for (const side of [-0.6, 0.6]) {
        const runner = new THREE.Mesh(roundedBox(0.16, 0.14, 1.9, 0.03, 1), skidMat);
        runner.position.set(side, 0.07, 0);
        runner.castShadow = detail > 1;
        skid.add(runner);
      }
      skid.position.set(stack * STACK_SPACING_M, ground(stack), 0);
      this.skids.push(skid);
      this.group.add(skid);
    }
    this.group.add(this.billets);
    this.setCount(0);
  }

  setCount(count: number): void {
    this.billets.count = Math.round(count);
    this.group.visible = this.billets.count > 0;
    this.skids.forEach((skid, stack) => (skid.visible = stack * BILLETS_PER_STACK < this.billets.count));
  }

  dispose(): void {
    this.billets.dispose();
  }
}

const HEAP_RINGS = 14;
const HEAP_SPOKES = 48;

/** Loose solids dropped from a stacker: a cone at its angle of repose, draped on the ground and reshaped in place. */
export class Heap {
  /** Stands under the crest: the viewer points labels and flow arrows at an asset's origin, and picks and outlines groups. */
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh;
  private height = -1;

  constructor(
    private readonly center: THREE.Vector3,
    private readonly slope: number,
    private readonly sampleHeight: (x: number, z: number) => number
  ) {
    const count = (HEAP_RINGS + 1) * (HEAP_SPOKES + 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    const index: number[] = [];
    for (let i = 0; i < HEAP_RINGS; i++) {
      for (let j = 0; j < HEAP_SPOKES; j++) {
        const a = i * (HEAP_SPOKES + 1) + j;
        index.push(a, a + 1, a + HEAP_SPOKES + 1, a + 1, a + HEAP_SPOKES + 2, a + HEAP_SPOKES + 1);
      }
    }
    geo.setIndex(index);
    // Sized and sorted: finer and a shade darker than the ground it stands on.
    this.mesh = new THREE.Mesh(geo, regolithMat(0x625e58));
    this.mesh.name = "Tailings heap";
    this.group.position.copy(center);
    this.group.add(this.mesh);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.setHeight(1);
  }

  setHeight(height: number): void {
    if (height === this.height) return;
    this.height = height;
    this.mesh.visible = height > 0;
    if (!this.mesh.visible) return;
    const { center, slope } = this;
    const position = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const uv = this.mesh.geometry.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i <= HEAP_RINGS; i++) {
      const s = i / HEAP_RINGS;
      for (let j = 0; j <= HEAP_SPOKES; j++) {
        const a = (j / HEAP_SPOKES) * Math.PI * 2;
        // Lobes where the pile has slumped, growing toward the toe.
        const lobe = 1 + 0.12 * s * noise.noise(Math.cos(a) * 1.7 + center.x, Math.sin(a) * 1.7 + center.z);
        const reach = (height / slope) * s * lobe;
        const x = center.x + Math.cos(a) * reach;
        const z = center.z + Math.sin(a) * reach;
        const grain = 0.045 * height * noise.noise(x * 1.4, z * 1.4) * (1 - s);
        // A dropped cone's point is rounded, and its toe sinks so no edge floats over a terrain facet.
        const crown = height * (1 - Math.hypot(s, 0.09)) / (1 - 0.09);
        const y = this.sampleHeight(x, z) + (i === HEAP_RINGS ? -0.12 : Math.max(0, crown) + grain);
        position.setXYZ(i * (HEAP_SPOKES + 1) + j, x - center.x, y - center.y, z - center.z);
        uv.setXY(i * (HEAP_SPOKES + 1) + j, x / 240 + 0.5, 0.5 - z / 240);
      }
    }
    position.needsUpdate = true;
    uv.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.mesh.geometry.computeBoundingSphere();
  }
}

export interface MoundOptions {
  center: THREE.Vector3;
  /** half-length and half-width of the shell it covers, and the shell's top above `center` */
  halfX: number;
  halfZ: number;
  top: number;
  /** direction of the airlock left clear [rad], from +x toward +z */
  door: number;
}

const RINGS = 16;
const SPOKES = 72;

/** Raw regolith heaped over a pressure shell, notched where the airlock comes out. */
function moundGeometry(opts: MoundOptions, thickness: number, sampleHeight: (x: number, z: number) => number): THREE.BufferGeometry {
  const count = (RINGS + 1) * (SPOKES + 1);
  const position = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const { center, halfX, halfZ, top, door } = opts;
  for (let i = 0; i <= RINGS; i++) {
    const s = i / RINGS;
    for (let j = 0; j <= SPOKES; j++) {
      const a = (j / SPOKES) * Math.PI * 2;
      const away = Math.atan2(Math.sin(a - door), Math.cos(a - door));
      const lump = 1 + 0.05 * noise.noise(Math.cos(a) * 2.1 + center.x, Math.sin(a) * 2.1 + center.z);
      const reach = s * lump * (1 - 0.3 * Math.exp(-((away / 0.42) ** 2)));
      const x = center.x + Math.cos(a) * reach * (halfX + thickness * 1.5);
      const z = center.z + Math.sin(a) * reach * (halfZ + thickness * 1.5);
      const rise = (top + thickness) * (1 - s ** 3.2) ** 0.8 * (1 + 0.04 * noise.noise(x * 0.5, z * 0.5) * (1 - s));
      // Full height stands on the graded floor; the toe meets the ground it reaches.
      const y = (center.y * (1 - s) + sampleHeight(x, z) * s) + rise - (i === RINGS ? 0.12 : 0);
      const k = i * (SPOKES + 1) + j;
      position.set([x, y, z], k * 3);
      uv.set([x / 240 + 0.5, 0.5 - z / 240], k * 2);
    }
  }
  const index: number[] = [];
  for (let i = 0; i < RINGS; i++) {
    for (let j = 0; j < SPOKES; j++) {
      const a = i * (SPOKES + 1) + j;
      const b = a + SPOKES + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** A flat ring laid just above the ground it follows. */
function ringGeometry(center: THREE.Vector3, inner: number, outer: number, lift: number, sampleHeight: (x: number, z: number) => number): THREE.BufferGeometry {
  const geo = new THREE.RingGeometry(inner, outer, 72, 6);
  geo.rotateX(-Math.PI / 2);
  const at = geo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i) + center.x;
    const z = at.getZ(i) + center.z;
    // The outermost edge dips into the ground so the slab has no floating rim.
    const edge = Math.hypot(at.getX(i), at.getZ(i)) > outer * 0.995 ? 0.3 : 0;
    at.setXYZ(i, x, sampleHeight(x, z) + lift - edge, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** A reusable pad: a glassy sintered disc inside a ring that is sintered, polymer-bound, or gravel. */
class LandingPad {
  readonly group = new THREE.Group();
  private readonly ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly gravel: THREE.InstancedMesh;
  private readonly passes: THREE.Group;

  constructor(center: THREE.Vector3, radius: number, sampleHeight: (x: number, z: number) => number, seed: number) {
    this.group.name = "Reusable landing pad";
    const inner = radius * 0.46;
    const { normalMap, roughnessMap } = materialMaps("regolith");
    const surface = (color: number, roughness: number): THREE.MeshStandardMaterial =>
      pbrMat(color, { normalMap, roughnessMap, roughness, metalness: 0.05, normalScale: 0.25, envMapIntensity: 0.35 });
    const disc = new THREE.Mesh(ringGeometry(center, 0, inner, 0.2, sampleHeight), surface(0x3b3734, 0.5));
    this.ring = new THREE.Mesh(ringGeometry(center, inner, radius, 0.13, sampleHeight), surface(0x55504b, 0.7));
    disc.receiveShadow = true;
    this.ring.receiveShadow = true;
    // Seams left between passes of the sintering rover.
    this.passes = new THREE.Group();
    for (const r of [0.6, 0.73, 0.86]) {
      this.passes.add(new THREE.Mesh(ringGeometry(center, radius * r, radius * r + 0.09, 0.15, sampleHeight), pbrMat(0x2f2c2a, { roughness: 0.9 })));
    }
    const count = 420;
    this.gravel = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.17, 0), pbrMat(0x605c58, { roughness: 1, metalness: 0 }), count);
    this.gravel.castShadow = true;
    const place = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      // Golden-angle spacing covers the ring evenly; the noise breaks the pattern.
      const a = i * 2.39996 + seed;
      const wobble = noise.noise(i * 0.37, seed);
      const r = Math.sqrt(inner ** 2 + ((i + 0.5) / count) * (radius ** 2 - inner ** 2)) + wobble * 0.25;
      const x = center.x + Math.cos(a) * r;
      const z = center.z + Math.sin(a) * r;
      place.position.set(x, sampleHeight(x, z) + 0.14, z);
      place.rotation.set(wobble * 3, a, wobble * 2);
      place.scale.setScalar(0.75 + 0.5 * Math.abs(wobble));
      place.updateMatrix();
      this.gravel.setMatrixAt(i, place.matrix);
    }
    this.group.add(disc, this.ring, this.passes, this.gravel);
  }

  setMethod(method: PadMethod): void {
    this.ring.material.color.setHex(method === "sintered" ? 0x55504b : method === "polymer" ? 0x6b5a48 : 0x716c67);
    this.passes.visible = method === "sintered";
    this.gravel.visible = method === "gravel";
  }
}

/** Offset from the centreline as a multiple of the half width, and height over the graded bed [scene m]. */
const ROAD_PROFILE = [[-1.42, -0.16], [-1.18, 0.15], [-1, 0.03], [-0.5, 0.05], [0, 0.06], [0.5, 0.05], [1, 0.03], [1.18, 0.15], [1.42, -0.16]] as const;
const ROAD_HALF_WIDTH = 1.75;

/** A graded, compacted soil road between low windrows, laid along `route` on the terrain. */
export function makeHaulRoad(route: ReadonlyArray<readonly [number, number]>, sampleHeight: (x: number, z: number) => number): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(route.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const rows = Math.ceil(curve.getLength() / 0.45) + 1;
  const stations = Array.from({ length: rows }, (_, i) => {
    const at = curve.getPointAt(i / (rows - 1));
    const along = curve.getTangentAt(i / (rows - 1));
    const side = [-along.z, along.x] as const;
    // The grader cuts to one level across the lane: high enough that no ground shows through.
    const bed = Math.max(...ROAD_PROFILE.slice(2, 7).map(([u]) => sampleHeight(at.x + side[0] * u * ROAD_HALF_WIDTH, at.z + side[1] * u * ROAD_HALF_WIDTH)));
    return { at, side, bed };
  });
  const position: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [];
  stations.forEach(({ at, side }, i) => {
    const near = stations.slice(Math.max(0, i - 2), i + 3);
    const level = Math.max(stations[i]!.bed, near.reduce((sum, station) => sum + station.bed, 0) / near.length);
    // Both ends run out onto the ground.
    const end = THREE.MathUtils.smoothstep(Math.min(i, rows - 1 - i), 0, 4);
    ROAD_PROFILE.forEach(([u, rise], j) => {
      const lump = Math.abs(u) > 1 ? 1 + 0.35 * noise.noise(at.x * 0.8 + u * 9, at.z * 0.8) : 1;
      const x = at.x + side[0] * u * ROAD_HALF_WIDTH * (Math.abs(u) > 1 ? 0.94 + 0.06 * lump : 1);
      const z = at.z + side[1] * u * ROAD_HALF_WIDTH * (Math.abs(u) > 1 ? 0.94 + 0.06 * lump : 1);
      const toe = Math.abs(u) > 1.3;
      position.push(x, toe ? sampleHeight(x, z) + rise : THREE.MathUtils.lerp(sampleHeight(x, z) - 0.02, level + rise * lump, end), z);
      uv.push(x / 240 + 0.5, 0.5 - z / 240);
      // Rolled soil is smoother and darker than the loose windrows; wheels darken it again.
      const shade = Math.abs(u) > 1 ? 1 : Math.abs(u) === 0.5 ? 0.6 : 0.72;
      color.push(shade, shade, shade);
      if (i < rows - 1 && j < ROAD_PROFILE.length - 1) {
        const a = i * ROAD_PROFILE.length + j;
        index.push(a, a + 1, a + ROAD_PROFILE.length, a + 1, a + ROAD_PROFILE.length + 1, a + ROAD_PROFILE.length);
      }
    });
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mat = regolithMat();
  mat.vertexColors = true;
  const road = new THREE.Mesh(geo, mat);
  road.name = "Haul road";
  road.receiveShadow = true;
  return road;
}

export interface SiteWorksOptions {
  /** landing-zone centres, nearest first; the first may be an existing pad */
  zones: readonly THREE.Vector3[];
  zoneRadius: number;
  /** index of a zone that already has a surface and lander of its own */
  existingPad?: number;
  /** the order reusable pads take the zones in */
  padOrder: readonly number[];
  /** what the berms shield */
  toward: THREE.Vector3;
  habitat: MoundOptions;
  /** centreline of the haul route, mine to plant to tailings [scene x, z] */
  haulRoute: ReadonlyArray<readonly [number, number]>;
  sampleHeight: (x: number, z: number) => number;
}

/**
 * The plant's site preparation: landing zones behind their ejecta berms, and
 * the habitat's regolith cover. Built on first use, so a case without site
 * works costs nothing.
 */
export class SiteWorks {
  readonly group = new THREE.Group();
  private readonly zones: Array<{ group: THREE.Group; berm: Berm } | undefined> = [];
  private readonly pads: Array<LandingPad | undefined> = [];
  private mound: THREE.Mesh | null = null;
  private road: THREE.Mesh | null = null;
  private thickness = 0;

  constructor(private readonly opts: SiteWorksOptions) {
    this.group.name = "Site preparation";
  }

  apply(works: { zones: number; bermHeight: number; cover: number; pads: number; padMethod: PadMethod; road: boolean }): void {
    const { bermHeight, cover: coverThickness, padMethod } = works;
    const surfaced = new Set(this.opts.padOrder.slice(0, works.pads));
    let bare = works.zones;
    for (let i = 0; i < this.opts.zones.length; i++) {
      const pad = surfaced.has(i);
      const zone = !pad && bare > 0;
      if (zone) {
        bare -= 1;
        (this.zones[i] ??= this.buildZone(i)).berm.setHeight(bermHeight);
      }
      if (pad) (this.pads[i] ??= this.buildPad(i)).setMethod(padMethod);
      const builtZone = this.zones[i];
      if (builtZone !== undefined) builtZone.group.visible = zone;
      const builtPad = this.pads[i];
      if (builtPad !== undefined) builtPad.group.visible = pad;
    }
    if (coverThickness > 0 && coverThickness !== this.thickness) {
      const geometry = moundGeometry(this.opts.habitat, coverThickness, this.opts.sampleHeight);
      if (this.mound === null) {
        this.mound = new THREE.Mesh(geometry, regolithMat());
        this.mound.name = "Habitat regolith cover";
        this.mound.castShadow = true;
        this.mound.receiveShadow = true;
        this.group.add(this.mound);
      } else {
        this.mound.geometry.dispose();
        this.mound.geometry = geometry;
      }
      this.thickness = coverThickness;
    }
    if (this.mound !== null) this.mound.visible = coverThickness > 0;
    if (works.road && this.road === null) {
      this.road = makeHaulRoad(this.opts.haulRoute, this.opts.sampleHeight);
      this.group.add(this.road);
    }
    if (this.road !== null) this.road.visible = works.road;
  }

  private buildPad(i: number): LandingPad {
    const center = this.opts.zones[i]!;
    const pad = new LandingPad(center, this.opts.zoneRadius * 1.15, this.opts.sampleHeight, 31 + i);
    if (i !== this.opts.existingPad) {
      const lander = makeLander();
      lander.position.set(center.x, this.opts.sampleHeight(center.x, center.z) + 0.2, center.z);
      lander.rotation.y = i * 1.7;
      pad.group.add(lander);
    }
    this.group.add(pad.group);
    return pad;
  }

  private buildZone(i: number): { group: THREE.Group; berm: Berm } {
    const { zones, zoneRadius, toward, sampleHeight } = this.opts;
    const center = zones[i]!;
    const group = new THREE.Group();
    const facing = Math.atan2(toward.z - center.z, toward.x - center.x);
    const reach = zoneRadius + 2.6;
    const berm = new Berm({
      center, radiusX: reach, radiusZ: reach, from: facing - 1.05, to: facing + 1.05, segments: 48, sampleHeight
    });
    group.add(berm.mesh);
    if (i !== this.opts.existingPad) {
      // The cut's rim, and the raked floor inside it.
      const rim = new Berm({ center, radiusX: zoneRadius, radiusZ: zoneRadius, segments: 56, spread: 2.2, sampleHeight });
      rim.setHeight(0.34);
      const floor = makeScuffedRegolith(zoneRadius * 1.9, zoneRadius * 1.9, 71 + i, 0.5);
      floor.position.set(center.x, sampleHeight(center.x, center.z) + 0.09, center.z);
      const lander = makeLander();
      lander.position.set(center.x, sampleHeight(center.x, center.z), center.z);
      lander.rotation.y = i * 1.7;
      group.add(rim.mesh, floor, lander);
    }
    this.group.add(group);
    return { group, berm };
  }
}
