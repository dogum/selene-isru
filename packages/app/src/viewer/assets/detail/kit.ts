import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/** Metres, in the Blender generator's Z-up rest frame. */
export type Point = [number, number, number];

// sRGB base colour, roughness and metalness. Nearest sampled surface parameters
// allow all finishes on one moving rigid body to share a single draw.
const finishes = {
  ceramic: [0xf0eee5, 0.44, 0.07],
  steel: [0xc4cbd3, 0.31, 0.77],
  dark: [0x414a55, 0.43, 0.59],
  gold: [0xffbb4c, 0.34, 0.69],
  copper: [0xd58049, 0.34, 0.65],
  glass: [0x197499, 0.1, 0.32],
  blue: [0x224776, 0.25, 0.38],
  foil: [0xe2e5ef, 0.24, 0.75],
  red: [0xf04a1b, 0.4, 0.18],
  rubber: [0x191e23, 0.81, 0.01]
} as const;
export type Finish = keyof typeof finishes;
const keys = Object.keys(finishes) as Finish[];
const surface = new THREE.DataTexture(new Uint8Array(keys.flatMap(key => {
  const [, roughness, metalness] = finishes[key];
  return [255, Math.round(255 * roughness), Math.round(255 * metalness), 255];
})), keys.length, 1);
surface.needsUpdate = true;

export function disposeDetailPalette(): void {
  surface.dispose();
}

const up = new THREE.Vector3(0, 0, 1);
const blenderToGltf = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
const vec = (p: Point) => new THREE.Vector3(...p);
interface Batch {
  xyz: number[];
  normal: number[];
  rgb: number[];
  uv: number[];
  index: number[];
}

/**
 * Bake in the actual parent's bind frame, before any live valve, shield or
 * tracker overrides. Never flatten across control nodes. The temporary source
 * primitives are CPU-only and never enter the scene or the raycaster.
 */
export class DetailKit {
  private readonly batches = new Map<THREE.Object3D, Batch>();
  private readonly bind = new THREE.Matrix4();
  private parent: THREE.Object3D;

  constructor(private readonly scene: THREE.Group) {
    this.parent = scene;
    scene.updateWorldMatrix(true, true);
    this.mount();
  }

  mount(name?: string): void {
    const parent = name ? this.scene.getObjectByName(name) : this.scene;
    if (!parent) throw new Error(`Unknown hardware mount: ${name}`);
    this.parent = parent;
    this.bind.copy(parent.matrixWorld).invert().multiply(this.scene.matrixWorld).multiply(blenderToGltf);
  }

  private add(geometry: THREE.BufferGeometry, finish: Finish): void {
    let batch = this.batches.get(this.parent);
    if (!batch) {
      batch = { xyz: [], normal: [], rgb: [], uv: [], index: [] };
      this.batches.set(this.parent, batch);
    }
    geometry.applyMatrix4(this.bind);
    const { position, normal } = geometry.attributes;
    const base = batch.xyz.length / 3;
    const color = new THREE.Color(finishes[finish][0]);
    const u = (keys.indexOf(finish) + 0.5) / keys.length;
    for (let i = 0; i < position.count; i++) {
      batch.xyz.push(position.getX(i), position.getY(i), position.getZ(i));
      batch.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      batch.rgb.push(color.r, color.g, color.b);
      batch.uv.push(u, 0.5);
    }
    const index = geometry.index;
    for (let i = 0; i < (index?.count ?? position.count); i++) {
      batch.index.push(base + (index ? index.getX(i) : i));
    }
  }

  box(center: Point, size: Point, finish: Finish, bevel = 0, rotation: Point = [0, 0, 0]): void {
    const g = bevel > 0
      ? new RoundedBoxGeometry(...size, 1, Math.min(bevel, 0.46 * Math.min(...size)))
      : new THREE.BoxGeometry(...size);
    g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation, "ZYX")));
    this.add(g.translate(...center), finish);
  }

  rod(start: Point, end: Point, radius: number, finish: Finish, sides = 8): void {
    const delta = vec(end).sub(vec(start));
    const mid = vec(start).lerp(vec(end), 0.5);
    const g = new THREE.CylinderGeometry(radius, radius, delta.length(), sides);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()));
    this.add(g.translate(mid.x, mid.y, mid.z), finish);
  }

  ring(center: Point, axis: Point, major: number, minor: number, finish: Finish, segments = 20): void {
    const g = new THREE.TorusGeometry(major, minor, 6, segments);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, vec(axis).normalize()));
    this.add(g.translate(...center), finish);
  }

  hose(points: Point[], radius: number, finish: Finish): void {
    const curve = new THREE.CatmullRomCurve3(points.map(vec));
    this.add(new THREE.TubeGeometry(curve, 3 * (points.length - 1), radius, 6), finish);
  }

  ball(center: Point, radii: Point, finish: Finish): void {
    this.add(new THREE.SphereGeometry(1, 10, 7).scale(...radii).translate(...center), finish);
  }

  attach(range: number): void {
    const material = new THREE.MeshStandardMaterial({
      name: "Service hardware", vertexColors: true, roughness: 1, metalness: 1,
      roughnessMap: surface, metalnessMap: surface, envMapIntensity: 1.18
    });
    for (const [parent, batch] of this.batches) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(batch.xyz, 3));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(batch.normal, 3));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(batch.rgb, 3));
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(batch.uv, 2));
      geometry.setIndex(batch.index);
      geometry.computeBoundingBox();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `Service fittings / ${parent.name}`;
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      const level = new THREE.LOD();
      level.name = "Inspection detail";
      // Distance reference belongs at the hardware, even on tall or offset rigs.
      geometry.boundingBox!.getCenter(level.position);
      mesh.position.copy(level.position).negate();
      const far = new THREE.Group();
      far.visible = false;
      level.addLevel(mesh, 0);
      level.addLevel(far, range, 0.12);
      parent.add(level);
    }
    this.batches.clear();
  }
}
