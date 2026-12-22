import * as THREE from "three";
import { Simplex2 } from "../simplex";
import { materialMaps, pbrMat } from "./shared";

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
    const { normalMap, roughnessMap } = materialMaps("regolith");
    this.mesh = new THREE.Mesh(geo, pbrMat(0x7b7771, {
      normalMap, roughnessMap, roughness: 1, metalness: 0, normalScale: 0.5, envMapIntensity: 0.14
    }));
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
