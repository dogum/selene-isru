import * as THREE from "three";
import { Simplex2 } from "../simplex";
import { makeLander, makeScuffedRegolith, materialMaps, pbrMat } from "./shared";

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
  sampleHeight: (x: number, z: number) => number;
}

const PROFILE = 9;
const noise = new Simplex2(34);

function regolithMat(): THREE.MeshStandardMaterial {
  const { normalMap, roughnessMap } = materialMaps("regolith");
  return pbrMat(0x7b7771, {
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
    this.mesh = new THREE.Mesh(geo, regolithMat());
    this.mesh.name = "Regolith berm";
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

export interface SiteWorksOptions {
  /** landing-zone centres, nearest first; the first may be an existing pad */
  zones: readonly THREE.Vector3[];
  zoneRadius: number;
  /** zones that already have a surface and lander of their own */
  existingPads?: number;
  /** what the berms shield */
  toward: THREE.Vector3;
  habitat: MoundOptions;
  sampleHeight: (x: number, z: number) => number;
}

/**
 * The plant's site preparation: landing zones behind their ejecta berms, and
 * the habitat's regolith cover. Built on first use, so a case without site
 * works costs nothing.
 */
export class SiteWorks {
  readonly group = new THREE.Group();
  private readonly zones: Array<{ group: THREE.Group; berm: Berm }> = [];
  private mound: THREE.Mesh | null = null;
  private thickness = 0;

  constructor(private readonly opts: SiteWorksOptions) {
    this.group.name = "Site preparation";
  }

  apply(zoneCount: number, bermHeight: number, coverThickness: number): void {
    for (let i = 0; i < this.opts.zones.length; i++) {
      if (i < zoneCount) {
        const zone = (this.zones[i] ??= this.buildZone(i));
        zone.berm.setHeight(bermHeight);
      }
      const built = this.zones[i];
      if (built !== undefined) built.group.visible = i < zoneCount;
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
    if (i >= (this.opts.existingPads ?? 0)) {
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
