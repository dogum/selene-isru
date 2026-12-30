import * as THREE from "three";
import { extraReactorCount, reactorRadiatorScale } from "../bindings";
import { PolarEquipmentAsset } from "../assets/PolarEquipmentAsset";
import type { DetailLevel } from "../assets/detail";
import { PlantHardware } from "./plantHardware";
import { flatMat, makeContactShadow } from "./shared";
import type { SimResult } from "@selene-isru/engine";

type HeightSampler = (x: number, z: number) => number;

/** A place for one more reactor, and the tray route from it to the power station. */
export interface ReactorSpot {
  x: number;
  z: number;
  /** [rad] about vertical */
  turn: number;
  tray: Array<[number, number]>;
}

const DECK = { width: 12.5, depth: 8 };

/**
 * The reactors past the first, spares included. Each stands on its own footing
 * and feeds the station by tray. Their model loads only when a case has them,
 * after the site's own equipment.
 */
export class ReactorRow {
  readonly group = new THREE.Group();
  private readonly units: THREE.Group[];
  private model: PolarEquipmentAsset | null = null;
  private fitted = false;
  private open = false;
  private count = 0;
  private radiatorScale = 1;

  constructor(spots: readonly ReactorSpot[], sample: HeightSampler, private detail: DetailLevel, color: number, private onReady: () => void) {
    this.group.name = "More reactors";
    this.units = spots.map((spot) => this.site(spot, sample, color));
    this.group.add(...this.units);
  }

  /** The footing is level with the highest ground under it and skirts down to the lowest. */
  private site(spot: ReactorSpot, sample: HeightSampler, color: number): THREE.Group {
    const unit = new THREE.Group();
    unit.visible = false;
    unit.userData.assetKey = "station";
    let low = Infinity;
    let high = -Infinity;
    const cos = Math.cos(spot.turn);
    const sin = Math.sin(spot.turn);
    for (let i = 0; i <= 12; i++) {
      for (let j = 0; j <= 8; j++) {
        const u = (i / 12 - 0.5) * DECK.width;
        const v = (j / 8 - 0.5) * DECK.depth;
        const h = sample(spot.x + u * cos + v * sin, spot.z - u * sin + v * cos);
        low = Math.min(low, h);
        high = Math.max(high, h);
      }
    }
    const top = high + 0.12;
    const bottom = low - 0.25;
    const footing = new THREE.Mesh(
      new THREE.BoxGeometry(DECK.width - 0.2, top - bottom, DECK.depth - 0.2),
      flatMat(0x49484a, { roughness: 0.8 })
    );
    footing.position.y = (bottom - top) / 2;
    footing.castShadow = true;
    footing.receiveShadow = true;
    const stand = new THREE.Group();
    stand.name = "Stand";
    stand.position.set(spot.x, top, spot.z);
    stand.rotation.y = spot.turn;
    const shadow = makeContactShadow(8, 6, 0.28);
    shadow.position.y = 0.02;
    stand.add(footing, shadow);
    const hardware = new PlantHardware(sample, this.detail);
    const line = hardware.feeder(spot.tray, color);
    unit.add(stand, line, hardware.mesh());
    return unit;
  }

  setPlan(result: SimResult): void {
    this.count = Math.min(this.units.length, extraReactorCount(result));
    this.radiatorScale = reactorRadiatorScale(result);
    this.show();
    // onReady applies the case again, so call it only for a fetch started here.
    if (this.open && this.count > 0 && this.model === null) void this.load().then(() => this.onReady());
  }

  /** Fetches the reactor if this case needs it; from then on later cases fetch it themselves. */
  load(): Promise<void> {
    this.open = true;
    if (this.count === 0 || this.model !== null) return Promise.resolve();
    return new Promise((resolve) => {
      this.model = new PolarEquipmentAsset("station", () => {
        this.fit();
        resolve();
      }, this.detail);
    });
  }

  private fit(): void {
    const model = this.model?.group.children[0];
    if (model === undefined) return;
    this.units.forEach((unit, i) => unit.getObjectByName("Stand")!.add(i === 0 ? model : model.clone(true)));
    this.fitted = true;
    this.show();
  }

  private show(): void {
    this.units.forEach((unit, i) => {
      unit.visible = this.fitted && i < this.count;
      const wings = unit.getObjectByName("PolarNuclear_RadiatorRoot");
      if (wings !== undefined) wings.scale.x = this.radiatorScale;
    });
  }

  dispose(): void {
    this.model?.dispose();
    for (const unit of this.units) {
      unit.traverse((part) => {
        if (part instanceof THREE.InstancedMesh) part.dispose();
      });
    }
  }
}
