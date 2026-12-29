import * as THREE from "three";
import { loadModel } from "../assets/loadModel";
import { CREW_URLS, type CrewModel } from "../assets/modelFiles";
import { CREW_CAP } from "../bindings";
import type { DetailLevel } from "../assets/detail";
import { placeChassis } from "./plantHardware";
import { disposeObject } from "./shared";

type HeightSampler = (x: number, z: number) => number;
type Spot = readonly [x: number, z: number, yaw: number];

export interface CrewPlan {
  /** the first crew member walks this closed loop [scene m] */
  walk: ReadonlyArray<readonly [x: number, z: number]>;
  /** the others stand at these spots, facing `yaw` */
  posts: readonly Spot[];
  rovers: ReadonlyArray<{ model: "openRover" | "pressurizedRover"; spot: Spot }>;
}

/** Half wheelbase and half track of each rover [m]. */
const WHEELS = { openRover: [1.59, 1.03], pressurizedRover: [2.1, 1.75] } as const;
const WALK_SPEED = 0.85;
/** Ground covered per radian of the gait, so a planted boot does not slide [m]. */
const STEP = 0.27;
/** The suit's origin above its soles when it stands [m]. */
const SOLE = 0.175;

interface Limb { side: 1 | -1; leg: THREE.Object3D; shin: THREE.Object3D; arm: THREE.Object3D; forearm: THREE.Object3D }

class Astronaut {
  private readonly head: THREE.Object3D | undefined;
  private readonly limbs: Limb[];

  constructor(readonly body: THREE.Object3D, private readonly seed: number) {
    const part = (name: string): THREE.Object3D => {
      const node = body.getObjectByName(name);
      if (node === undefined) throw new Error(`The astronaut has no ${name}`);
      return node;
    };
    this.head = part("Crew_Head");
    this.limbs = ([[1, "L"], [-1, "R"]] as const).map(([side, s]) => ({
      side, leg: part(`Crew_Leg${s}`), shin: part(`Crew_Shin${s}`), arm: part(`Crew_Arm${s}`), forearm: part(`Crew_Forearm${s}`)
    }));
  }

  /** `yaw` is the bearing the visor faces; `phase` runs with distance walked, null when standing. */
  pose(x: number, ground: number, z: number, yaw: number, phase: number | null, t: number): void {
    const swing = phase === null ? 0 : Math.sin(phase);
    // The model faces -x.
    this.body.rotation.y = yaw + Math.PI;
    this.body.position.set(x, ground + SOLE + (phase === null ? 0 : 0.05 * swing * swing), z);
    if (this.head) this.head.rotation.y = 0.3 * Math.sin(t * 0.43 + this.seed) * (phase === null ? 1 : 0.4);
    for (const { side, leg, shin, arm, forearm } of this.limbs) {
      leg.rotation.z = phase === null ? 0 : side * swing * 0.44 - 0.07;
      shin.rotation.z = phase === null ? 0 : Math.max(0, -side * Math.cos(phase)) * 0.62;
      arm.rotation.set(-side * 0.12, 0, -0.1 - side * swing * 0.3);
      forearm.rotation.z = -0.44 + 0.05 * Math.sin(t * 0.61 + this.seed + side);
    }
  }
}

/** Crew on foot with their rovers. Models load after the plant's, so they never hold up the scene. */
export class SurfaceCrew {
  readonly group = new THREE.Group();
  private readonly path: THREE.CatmullRomCurve3;
  private readonly length: number;
  private readonly people: Astronaut[] = [];
  private readonly rovers = new Map<CrewModel, THREE.Object3D>();
  private readonly sources: THREE.Object3D[] = [];
  private count = 0;
  private camp = false;
  private disposed = false;
  private time = 0;

  constructor(private readonly plan: CrewPlan, private readonly sample: HeightSampler) {
    this.group.name = "Surface crew";
    this.path = new THREE.CatmullRomCurve3(plan.walk.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, "centripetal");
    this.length = this.path.getLength();
  }

  async load(detail: DetailLevel): Promise<void> {
    if (detail === 0) return;
    await Promise.all([
      this.fetch("astronaut").then((model) => {
        for (let i = 0; model !== null && i < CREW_CAP; i++) {
          const person = new Astronaut(i === 0 ? model : model.clone(true), i * 2.4);
          this.people.push(person);
          this.group.add(person.body);
        }
      }),
      ...this.plan.rovers.map(async ({ model, spot: [x, z, yaw] }) => {
        const rover = await this.fetch(model);
        if (rover === null) return;
        const wheels = WHEELS[model];
        placeChassis(rover, this.sample, x, z, yaw, wheels[0], wheels[1], 0.01);
        this.rovers.set(model, rover);
        this.group.add(rover);
      })
    ]);
    this.setCount(this.count, this.camp);
  }

  /** The model, or null when it fails to load or the scene has gone; the site reads without it. */
  private async fetch(name: CrewModel): Promise<THREE.Object3D | null> {
    const model = await loadCrewModel(name);
    if (model === null) return null;
    if (this.disposed) {
      disposeModel(model);
      return null;
    }
    this.sources.push(model);
    return model;
  }

  has(model: CrewModel): boolean {
    return this.rovers.has(model);
  }

  /** `camp` is whether a crew lives here, whose pressurized rover stands by. */
  setCount(count: number, camp: boolean): void {
    this.count = count;
    this.camp = camp;
    this.people.forEach((person, i) => {
      person.body.visible = i < count;
    });
    const pressurized = this.rovers.get("pressurizedRover");
    if (pressurized !== undefined) pressurized.visible = camp;
    // Reduced motion never ticks, so anyone just shown takes a post here.
    this.tick(this.time);
  }

  tick(t: number): void {
    this.time = t;
    this.people.slice(0, this.count).forEach((person, i) => {
      if (i === 0) {
        const walked = t * WALK_SPEED;
        const u = (walked / this.length) % 1;
        const p = this.path.getPointAt(u);
        const ahead = this.path.getTangentAt(u);
        person.pose(p.x, this.sample(p.x, p.z), p.z, -Math.atan2(ahead.z, ahead.x), walked / STEP, t);
      } else {
        const [x, z, yaw] = this.plan.posts[i - 1]!;
        person.pose(x, this.sample(x, z), z, yaw, null, t);
      }
    });
  }

  dispose(): void {
    this.disposed = true;
    for (const model of this.sources) disposeModel(model);
  }
}

/** One of the colony models, lit like the rest of the plant; null when it cannot be read. */
export async function loadCrewModel(name: CrewModel): Promise<THREE.Object3D | null> {
  try {
    const { scene } = await loadModel(CREW_URLS[name]);
    scene.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.castShadow = true;
      node.receiveShadow = true;
      if (node.material instanceof THREE.MeshStandardMaterial) node.material.envMapIntensity = 0.6;
    });
    return scene;
  } catch (error) {
    console.error(`[selene] failed to load the ${name} model`, error);
    return null;
  }
}

export function disposeModel(model: THREE.Object3D): void {
  model.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    for (const value of Object.values(node.material as THREE.Material)) if (value instanceof THREE.Texture) value.dispose();
  });
  disposeObject(model);
}
