import type { SimParams, SimResult } from "@selene-isru/engine";
import type * as THREE from "three";
import type { QualityProfile } from "../bindings";
import type { TweenManager } from "../tween";
import type { PlantHardware } from "./plantHardware";

/** Where a soil plant's oxygen process stands, and what it shares with the rest of the scene. */
export interface ProcessSite {
  /** centres of the two graded benches, at ground height */
  reactor: THREE.Vector3;
  yard: THREE.Vector3;
  /** the site's one batch of frames and trays; add to it before the scene draws it */
  hardware: PlantHardware;
  quality: QualityProfile;
  sampleHeight: (x: number, z: number) => number;
  /** called as each model arrives or fails */
  onReady: () => void;
}

/** The part of a soil plant that turns feed into oxygen, and what it does with the solids left over. */
export interface SoilProcess {
  readonly group: THREE.Group;
  /** named camera and selection targets, added to the diorama's own */
  readonly assets: Record<string, THREE.Object3D>;
  /** where the tank farm's feeder leaves the process [x, z] */
  readonly gridTap: [number, number];
  /** power traces of its own, which follow the grid load with the site's */
  feeders(): THREE.Mesh[];
  apply(result: SimResult, params: SimParams, tweens: TweenManager, ms: number): void;
  /** the day/night load, as a glow [0.2–2] */
  applyLoad(result: SimResult, params: SimParams, glow: number): void;
  /** work lights at the current grid glow */
  glow(glow: number): void;
  tick(t: number, reduced: boolean): void;
  dispose(): void;
}
