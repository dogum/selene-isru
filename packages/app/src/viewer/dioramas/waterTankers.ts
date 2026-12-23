import * as THREE from "three";
import { TANKER_CAP, tankerPlace, type TankerSchedule } from "../bindings";
import { EquatorialEquipmentAsset } from "../assets/EquatorialEquipmentAsset";
import type { DetailLevel } from "../assets/detail";
import { placeChassis } from "./plantHardware";

type HeightSampler = (x: number, z: number) => number;

const LANE = 1.75;
const SLOT = 3.7;
const SCALE = 0.86;

/** Spherical ice tank on its saddle, in the hauler bed's place. */
function iceTank(): THREE.Group {
  const tank = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0xe6e8ea, roughness: 0.42, metalness: 0.25, envMapIntensity: 0.6 });
  const frame = new THREE.MeshStandardMaterial({ color: 0x3e4853, roughness: 0.6, metalness: 0.5 });
  const band = new THREE.MeshStandardMaterial({ color: 0x2f9fc4, roughness: 0.45, metalness: 0.3, emissive: 0x1a6f8e, emissiveIntensity: 0.5 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    tank.add(mesh);
    return mesh;
  };
  add(new THREE.SphereGeometry(1.02, 36, 24), shell, 0, 0, 0);
  add(new THREE.TorusGeometry(1.03, 0.055, 10, 48), band, 0, 0, 0).rotation.x = Math.PI / 2;
  for (const x of [-0.62, 0.62]) {
    const radius = Math.sqrt(1.02 ** 2 - x ** 2) + 0.03;
    add(new THREE.TorusGeometry(radius, 0.05, 8, 40), frame, x, 0, 0).rotation.y = Math.PI / 2;
  }
  add(new THREE.BoxGeometry(2.2, 0.16, 1.7), frame, 0, -1.04, 0);
  for (const x of [-0.8, 0.8]) for (const z of [-0.66, 0.66]) add(new THREE.BoxGeometry(0.13, 0.75, 0.13), frame, x, -0.7, z);
  // Fill port and its valve box.
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.28, 18), frame, 0, 1.1, 0);
  add(new THREE.BoxGeometry(0.36, 0.42, 0.5), frame, -1.12, -0.6, 0);
  return tank;
}

/**
 * The water tankers and their road: hauler chassis carrying ice tanks, driving
 * between the extractor and the ridge plant. The route is a scene route; its
 * length and slope are not the model's.
 */
export class WaterTankers {
  readonly group = new THREE.Group();
  readonly lead: THREE.Group;
  private asset: EquatorialEquipmentAsset;
  private vehicles: THREE.Group[] = [];
  private path: THREE.CatmullRomCurve3;
  private schedule: TankerSchedule | null = null;

  constructor(route: THREE.Vector3[], private sample: HeightSampler, detail: DetailLevel, onReady: () => void) {
    this.path = new THREE.CatmullRomCurve3(route, false, "centripetal");
    this.path.arcLengthDivisions = 300;
    this.asset = new EquatorialEquipmentAsset("hauler", () => {
      this.fit();
      onReady();
    }, detail);
    this.lead = this.asset.group;
    this.lead.name = "Water tanker WT-01";
    for (let i = 0; i < TANKER_CAP; i++) {
      const vehicle = i === 0 ? this.lead : new THREE.Group();
      vehicle.userData.assetKey = "tanker";
      vehicle.scale.setScalar(SCALE);
      vehicle.visible = false;
      this.vehicles.push(vehicle);
      this.group.add(vehicle);
    }
  }

  private fit(): void {
    const model = this.lead.children[0];
    if (model === undefined) return;
    const bed = this.asset.node("Hauler_BedPivot");
    if (bed !== null) bed.visible = false;
    const tank = iceTank();
    tank.position.set(-0.62, 2.32, 0);
    model.add(tank);
    for (const vehicle of this.vehicles.slice(1)) vehicle.add(model.clone(true));
  }

  setSchedule(schedule: TankerSchedule | null): void {
    this.schedule = schedule;
    this.vehicles.forEach((vehicle, i) => {
      vehicle.visible = schedule !== null && i < schedule.count;
    });
    this.place(0);
  }

  place(t: number): void {
    const schedule = this.schedule;
    if (schedule === null) return;
    for (let i = 0; i < schedule.count; i++) {
      const { along, uphill } = tankerPlace(schedule, i, t);
      const p = this.path.getPointAt(along);
      const tangent = this.path.getTangentAt(along);
      // Two lanes on the road, a parking slot of its own at each end.
      const road = THREE.MathUtils.smoothstep(Math.min(along, 1 - along), 0, 0.1);
      const slot = (i - (schedule.count - 1) / 2) * SLOT;
      const side = THREE.MathUtils.lerp(slot, uphill ? LANE : -LANE, road);
      placeChassis(this.vehicles[i]!, this.sample,
        p.x - tangent.z * side, p.z + tangent.x * side,
        -Math.atan2(tangent.z, tangent.x), 1.55 * SCALE, 1.18 * SCALE, 0.045);
    }
  }

  dispose(): void {
    this.asset.dispose();
  }
}
