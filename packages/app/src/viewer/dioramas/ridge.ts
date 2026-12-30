import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { SimParams, SimResult, TimeseriesPoint } from "@selene-isru/engine";
import {
  campModuleCount,
  clamp01,
  ridgeArrayCount,
  RIDGE_ARRAY_CAP,
  type QualityProfile
} from "../bindings";
import { enableBloom } from "../layers";
import { Simplex2 } from "../simplex";
import type { TweenManager } from "../tween";
import type { MeasuredTerrain } from "./measuredTerrain";
import { EquatorialDiorama, onMeasuredGround, type SoilSiteLayout } from "./equatorial";
import { flatMat, makeContactShadow, materialMaps, roundedBox } from "./shared";

const HABITAT = new THREE.Vector3(18, 0, 16);
const CAMP = new THREE.Vector3(32, 0, 18);
const ROVER = new THREE.Vector3(43.5, 0, 25);
const relief = new Simplex2(2032);
const { smoothstep } = THREE.MathUtils;

/** Where the crest breaks toward the shadowed crater, north of the plant [scene m]. */
function crestEdge(x: number): number {
  return -42 + 5 * relief.fbm(x * 0.024, 4.2, 3);
}

/** A broad ridge top: the crater wall drops away to the north, a gentler flank to the south. */
export function ridgeRelief(x: number, z: number, h: number): number {
  const over = crestEdge(x) - z;
  if (over > 0) {
    const slump = relief.fbm(x * 0.021, z * 0.03, 4, 2.1, 0.55);
    const wall = smoothstep(over + 9 * slump * smoothstep(over, 4, 30), 0, 76);
    const terraces = Math.sin(over * 0.34 + 2.4 * slump) * 0.9 * wall * (1 - wall);
    h += 1.1 * Math.exp(-(((over - 2) / 4) ** 2)) - 36 * wall + 4 * terraces + 3.2 * slump * wall;
  }
  const flank = smoothstep(z, 48, 118);
  return h - 15 * flank + 3 * flank * relief.fbm(x * 0.03, z * 0.03, 3);
}

const LAYOUT: SoilSiteLayout = {
  relief: ridgeRelief,
  zones: [new THREE.Vector3(56, 0, -20), new THREE.Vector3(58, 0, 6)],
  lander: "crewLander",
  reactors: [
    { x: -53, z: -19, turn: 0, tray: [[-46.6, -19.6], [-43, -20.6], [-38.8, -21.4]] },
    { x: -69, z: -14, turn: 0.3, tray: [[-62.6, -16], [-61, -17.4], [-59.4, -18.6]] },
    { x: -66, z: 4, turn: 0.1, tray: [[-66.6, -0.4], [-67.4, -5], [-68, -9.6]] }
  ],
  crew: {
    walk: [[23.5, 24], [27.4, 26.4], [33, 28.6], [37.6, 27.2], [32, 25.9], [26, 23.4]],
    posts: [[25.4, 21.9, -0.3], [38.8, 24.4, 0.1], [22, 22.8, -1.9]],
    rovers: [
      { model: "openRover", spot: [25.6, 29.6, -0.5] },
      { model: "pressurizedRover", spot: [ROVER.x, ROVER.z, -0.6] }
    ]
  },
  benches: [
    { position: CAMP, radius: 13, level: HABITAT },
    { position: ROVER, radius: 5 }
  ]
};

/** Array spots along the crest, nearest the power hub first. */
const ARRAY_SPOTS = Array.from({ length: RIDGE_ARRAY_CAP }, (_, i) => {
  const x = -64 + i * 10.6;
  return new THREE.Vector3(x, 0, -34.5 + 1.6 * Math.sin(i * 2.1));
}).sort((a, b) => Math.abs(a.x + 30) - Math.abs(b.x + 30));

/** The Moon Base: the soil-oxygen plant and a crew camp in low Sun on a south polar ridge. */
export class RidgeDiorama extends EquatorialDiorama {
  private readonly arrays: VerticalArrays;
  private readonly camp: CrewCamp;

  /** Without measured terrain the ridge is an illustration of one. */
  constructor(quality: QualityProfile, onAssetReady: () => void = () => undefined, terrain: MeasuredTerrain | null = null) {
    super(quality, onAssetReady, onMeasuredGround(LAYOUT, terrain));
    this.arrays = new VerticalArrays(
      ARRAY_SPOTS.map((spot) => new THREE.Vector3(spot.x, this.sampleTriangles(spot.x, spot.z) - 0.12, spot.z))
    );
    this.camp = new CrewCamp(this.sampleTriangles);
    this.group.add(this.arrays.group, this.camp.group);
  }

  override apply(result: SimResult, params: SimParams, tweens: TweenManager, reduced: boolean): void {
    super.apply(result, params, tweens, reduced);
    this.arrays.set(ridgeArrayCount(result), 1);
    this.camp.setCount(campModuleCount(result));
  }

  override applyTime(point: TimeseriesPoint, params: SimParams, result: SimResult, cycleHours: number): void {
    super.applyTime(point, params, result, cycleHours);
    this.arrays.set(ridgeArrayCount(result), point.illumination);
  }

  faceSun(azimuthRad: number): void {
    this.arrays.face(azimuthRad);
  }

  /** The crest arrays stand for the solar field here, not the hub's low trackers. */
  protected override racksShown(): boolean {
    return false;
  }

  override async loadCrew(): Promise<void> {
    await super.loadCrew();
    if (this.crew.has("pressurizedRover")) this.camp.plainRover.visible = false;
  }

  override dispose(): void {
    this.arrays.dispose();
    super.dispose();
  }
}

/** Tall arrays on masts that turn with the Sun as it circles the horizon. */
class VerticalArrays {
  readonly group = new THREE.Group();
  private readonly frames: THREE.InstancedMesh;
  private readonly blankets: THREE.InstancedMesh;
  private readonly cells: THREE.MeshStandardMaterial;

  constructor(private readonly spots: readonly THREE.Vector3[]) {
    const strut = (from: THREE.Vector3, to: THREE.Vector3, radius: number): THREE.BufferGeometry => {
      const along = to.clone().sub(from);
      const geometry = new THREE.CylinderGeometry(radius, radius, along.length(), 7);
      geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
      return geometry.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    };
    const parts = [strut(new THREE.Vector3(0, 0.3, 0), new THREE.Vector3(0, 12.4, 0), 0.1)];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      parts.push(strut(new THREE.Vector3(Math.cos(a) * 1.8, 0, Math.sin(a) * 1.8), new THREE.Vector3(0, 2.3, 0), 0.07));
    }
    // Spreaders hold each blanket at its head and foot.
    for (const y of [2.75, 7.5, 12.25]) {
      parts.push(strut(new THREE.Vector3(-2.35, y, 0), new THREE.Vector3(2.35, y, 0), 0.055));
    }
    this.frames = new THREE.InstancedMesh(
      merged(parts),
      flatMat(0xb9bdc4, { ...materialMaps("metal"), metalness: 0.65, roughness: 0.42, envMapIntensity: 0.7 }),
      spots.length
    );
    const panels: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        panels.push(new THREE.BoxGeometry(2.08, 1.46, 0.045).translate(side * 1.22, 3.52 + i * 1.6, 0));
      }
    }
    this.cells = flatMat(0x9fb4e6, {
      ...materialMaps("panel"),
      metalness: 0.12,
      roughness: 0.34,
      envMapIntensity: 0.5,
      normalScale: 0.3,
      emissive: 0x1c459c,
      emissiveIntensity: 0.3
    });
    this.blankets = new THREE.InstancedMesh(merged(panels), this.cells, spots.length);
    for (const mesh of [this.frames, this.blankets]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.count = 0;
      this.group.add(mesh);
    }
    this.face(0);
  }

  set(count: number, illumination: number): void {
    this.frames.count = count;
    this.blankets.count = count;
    this.cells.emissiveIntensity = 0.08 + 0.26 * clamp01(illumination);
  }

  face(azimuth: number): void {
    // Turn each blanket's normal (+z) to the Sun's bearing.
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 - azimuth);
    const matrix = new THREE.Matrix4();
    const size = new THREE.Vector3(1, 1, 1);
    this.spots.forEach((spot, i) => {
      matrix.compose(spot, turn, size);
      this.frames.setMatrixAt(i, matrix);
      this.blankets.setMatrixAt(i, matrix);
    });
    for (const mesh of [this.frames, this.blankets]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.boundingSphere === null) {
        // Bound every spot, whatever the count and bearing.
        mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(-5, 5, -34), 76);
      }
    }
  }

  dispose(): void {
    this.frames.dispose();
    this.blankets.dispose();
  }
}

/** Modules around a node beside the main habitat, added as the camp's load grows. */
class CrewCamp {
  readonly group = new THREE.Group();
  private readonly modules: THREE.Group[] = [];
  private readonly base = new THREE.Group();
  /** stands in for the crew's rover until its model loads, and on Low graphics */
  readonly plainRover: THREE.Group;

  constructor(sample: (x: number, z: number) => number) {
    const ground = sample(CAMP.x, CAMP.z);
    this.group.position.set(CAMP.x, ground, CAMP.z);
    const { normalMap, roughnessMap } = materialMaps("regolith");
    const shell = flatMat(0xe8e9ea, { normalMap: materialMaps("metal").normalMap, metalness: 0.04, roughness: 0.58, envMapIntensity: 0.55, normalScale: 0.22 });
    const fabric = flatMat(0xeeeae1, { normalMap, roughnessMap, metalness: 0, roughness: 0.86, envMapIntensity: 0.45, normalScale: 0.18 });
    const trim = flatMat(0x51565f, { ...materialMaps("metal"), metalness: 0.55, roughness: 0.5, envMapIntensity: 0.5 });
    const glow = flatMat(0xffd9a0, { emissive: 0xffc27a, emissiveIntensity: 2.1, roughness: 0.4 });
    const add = (parent: THREE.Group, parts: THREE.BufferGeometry[], material: THREE.Material): void => {
      if (parts.length === 0) return;
      const mesh = new THREE.Mesh(merged(parts), material);
      mesh.castShadow = material !== glow;
      mesh.receiveShadow = true;
      if (material === glow) enableBloom(mesh);
      parent.add(mesh);
    };
    const tunnel = (from: [number, number], to: [number, number]): THREE.BufferGeometry[] => {
      const dx = to[0] - from[0], dz = to[1] - from[1];
      const length = Math.hypot(dx, dz);
      const turn = -Math.atan2(dz, dx);
      const x = (from[0] + to[0]) / 2, z = (from[1] + to[1]) / 2;
      const parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.72, 0.72, length, 18).rotateZ(Math.PI / 2).rotateY(turn).translate(x, 1.35, z)];
      for (let s = 0.45; s < length; s += 0.55) {
        const t = s / length;
        parts.push(new THREE.TorusGeometry(0.73, 0.055, 6, 20).rotateY(Math.PI / 2 + turn).translate(from[0] + dx * t, 1.35, from[1] + dz * t));
      }
      return parts;
    };

    // Node: a six-port hub joined to the habitat by a pressurized tunnel.
    const HUB: [number, number] = [-2.5, 0];
    add(this.base, [
      new THREE.CylinderGeometry(1.35, 1.35, 2.5, 26).translate(HUB[0], 1.55, HUB[1]),
      new THREE.SphereGeometry(1.35, 26, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.42, 1).translate(HUB[0], 2.8, HUB[1])
    ], shell);
    add(this.base, [
      ...tunnel([HABITAT.x + 4.4 - CAMP.x, HABITAT.z - CAMP.z], HUB),
      new THREE.CylinderGeometry(0.05, 0.05, 5.4, 6).translate(HUB[0], 5.9, HUB[1]),
      new THREE.SphereGeometry(0.85, 20, 8, 0, Math.PI * 2, 0, Math.PI / 3).rotateX(-Math.PI / 2.6).translate(HUB[0], 7.4, HUB[1] - 0.3)
    ], trim);
    add(this.base, [new THREE.SphereGeometry(0.11, 10, 8).translate(HUB[0], 8.65, HUB[1])], glow);

    const rigid = (x: number, z: number, along: "x" | "z", link: THREE.BufferGeometry[]): THREE.Group => {
      const module = new THREE.Group();
      const orient = (g: THREE.BufferGeometry): THREE.BufferGeometry => (along === "z" ? g.rotateY(Math.PI / 2) : g).translate(x, 0, z);
      const y = 1.9;
      add(module, [
        orient(new THREE.CapsuleGeometry(1.55, 4.1, 8, 30).rotateZ(Math.PI / 2).translate(0, y, 0))
      ], shell);
      const bands = [-2, -0.7, 0.7, 2].map((s) => orient(new THREE.TorusGeometry(1.56, 0.06, 6, 34).rotateY(Math.PI / 2).translate(s, y, 0)));
      const feet = [-1.7, 1.7].flatMap((s) => [-1, 1].map((side) => orient(roundedBox(0.34, 0.95, 0.34, 0.05, 1).toNonIndexed().translate(s, 0.42, side * 1.05))));
      add(module, [...bands, ...feet, ...link], trim);
      add(module, [-1.35, 0, 1.35].flatMap((s) => [-1, 1].map((side) =>
        orient(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 16).rotateX(Math.PI / 2).translate(s, y + 0.32, side * 1.51)))), glow);
      return module;
    };
    const inflatable = (x: number, z: number, link: THREE.BufferGeometry[]): THREE.Group => {
      const module = new THREE.Group();
      const profile = [
        [0, 0.5], [1.55, 0.5], [2.15, 1.05], [2.42, 2.2], [2.42, 3.6], [2.12, 4.85], [1.35, 5.7], [0.55, 6.02], [0, 6.05]
      ].map(([r, h]) => new THREE.Vector2(r, h));
      add(module, [new THREE.LatheGeometry(new THREE.SplineCurve(profile).getPoints(40), 40).translate(x, 0, z)], fabric);
      add(module, [
        new THREE.CylinderGeometry(1.75, 1.9, 0.5, 28).translate(x, 0.27, z),
        new THREE.CylinderGeometry(0.62, 0.62, 0.35, 20).translate(x, 6.12, z),
        ...[1.35, 2.35, 3.45, 4.5].map((h) => new THREE.TorusGeometry(h > 4 ? 2.24 : h < 2 ? 2.25 : 2.44, 0.05, 6, 44).rotateX(Math.PI / 2).translate(x, h, z)),
        ...link
      ], trim);
      add(module, Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        return new THREE.CylinderGeometry(0.23, 0.23, 0.1, 14).rotateZ(Math.PI / 2).rotateY(-a).translate(x + Math.cos(a) * 2.41, 2.9, z + Math.sin(a) * 2.41);
      }), glow);
      return module;
    };
    this.modules.push(
      inflatable(-2.5, 6.6, tunnel(HUB, [-2.5, 4.4])),
      rigid(4, 0, "x", tunnel(HUB, [0.6, 0])),
      rigid(-2.5, -6.8, "z", tunnel(HUB, [-2.5, -3.4])),
      inflatable(4.6, 6.8, tunnel([4, 1.4], [4.5, 4.6])),
      rigid(4.6, -6.8, "x", tunnel([-1.1, -6.8], [1.1, -6.8]))
    );
    this.plainRover = this.rover(add, { shell, trim, glow }, sample, ground);
    this.base.add(this.plainRover);
    const lamp = new THREE.PointLight(0xffcf96, 46, 24, 1.8);
    lamp.position.set(1, 5.5, 3.6);
    this.base.add(lamp);
    const shadow = makeContactShadow(9.5, 9, 0.2);
    shadow.position.set(0.8, 0.03, 0);
    this.base.add(shadow);
    this.group.add(this.base, ...this.modules);
    this.setCount(0);
  }

  setCount(count: number): void {
    this.base.visible = count > 0;
    this.modules.forEach((module, i) => {
      module.visible = i < count;
    });
  }

  /** The crew's pressurized rover, parked by the camp. */
  private rover(
    add: (parent: THREE.Group, parts: THREE.BufferGeometry[], material: THREE.Material) => void,
    mats: { shell: THREE.Material; trim: THREE.Material; glow: THREE.Material },
    sample: (x: number, z: number) => number,
    ground: number
  ): THREE.Group {
    const rover = new THREE.Group();
    rover.position.set(ROVER.x - CAMP.x, sample(ROVER.x, ROVER.z) - ground, ROVER.z - CAMP.z);
    rover.rotation.y = -0.6;
    add(rover, [new THREE.CapsuleGeometry(1.05, 2.5, 8, 24).rotateZ(Math.PI / 2).translate(0, 2.05, 0)], mats.shell);
    const wheels = [-1.75, 0, 1.75].flatMap((x) => [-1.15, 1.15].map((z) =>
      new THREE.CylinderGeometry(0.62, 0.62, 0.42, 22).rotateX(Math.PI / 2).translate(x, 0.62, z)));
    add(rover, [
      ...wheels,
      roundedBox(4.4, 0.3, 1.7, 0.06, 1).toNonIndexed().translate(0, 0.98, 0),
      roundedBox(1.7, 0.16, 1.5, 0.05, 1).toNonIndexed().translate(-0.7, 3.1, 0)
    ], mats.trim);
    add(rover, [
      roundedBox(0.12, 0.5, 1.15, 0.05, 1).toNonIndexed().rotateZ(0.3).translate(2.16, 2.36, 0),
      ...[-0.6, 0.6].map((z) => new THREE.SphereGeometry(0.12, 10, 8).translate(2.22, 1.5, z))
    ], mats.glow);
    return rover;
  }
}

/** Merge parts that mix indexed and plain geometries. */
function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const plain = parts.map((part) => (part.index === null ? part : part.toNonIndexed()));
  for (const part of plain) {
    // Rounded boxes carry a second UV set the primitives lack.
    for (const name of Object.keys(part.attributes)) {
      if (!["position", "normal", "uv"].includes(name)) part.deleteAttribute(name);
    }
  }
  const geometry = mergeGeometries(plain, false);
  for (const part of new Set([...parts, ...plain])) part.dispose();
  if (geometry === null) throw new Error("Moon Base parts do not share attributes");
  return geometry;
}
