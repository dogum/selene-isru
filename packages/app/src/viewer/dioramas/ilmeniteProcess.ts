import type { SimParams, SimResult } from "@selene-isru/engine";
import * as THREE from "three";
import { EquatorialEquipmentAsset } from "../assets/EquatorialEquipmentAsset";
import {
  bedThermalLoad,
  beltLoadFraction,
  electrolyzerStackCount,
  ELECTROLYZER_STACK_CAP,
  gridGlowIntensity,
  HEAP_SLOPE,
  METAL_BILLET_CAP,
  metalBilletCount,
  processReactorActivity,
  SCENE_COLORS,
  TAILINGS_HEAP_CAP_M,
  tailingsHeapHeight
} from "../bindings";
import type { TweenManager } from "../tween";
import { BilletStack, Heap } from "./earthworks";
import { flatMat, makeContactShadow, materialMaps } from "./shared";
import type { ProcessSite, SoilProcess } from "./soilProcess";

/** Lumps drawn on each conveyor at full load. */
const BELT_CAP = 46;
/** Share of a lump's trip spent falling from the stacker's head. */
const FALL = 0.12;

interface Belt {
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** where a lump lands once it leaves the head; null when a hopper catches it there */
  drop: THREE.Vector3 | null;
  lumps: THREE.InstancedMesh;
}

/**
 * Hydrogen reduction of ilmenite: a separation plant beside the haul road, a belt
 * of concentrate to the reduction plant, and a stacker heaping up the tailings.
 */
export class IlmeniteProcess implements SoilProcess {
  readonly group = new THREE.Group();
  readonly assets: Record<string, THREE.Object3D> = {};
  readonly gridTap: [number, number];

  private readonly separator: EquatorialEquipmentAsset;
  private readonly reduction: EquatorialEquipmentAsset;
  private readonly heap: Heap;
  private readonly billets: BilletStack;
  private readonly concentrate: Belt;
  private readonly tailings: Belt;
  private readonly traces: THREE.Mesh[];
  private activity = 0.25;
  private bedHeat = 0.5;
  private gridGlow = 0.4;
  private conversion = 0;
  private stacks = 1;
  private milling = false;

  constructor({ reactor, yard, hardware, quality, sampleHeight, onReady }: ProcessSite) {
    this.gridTap = [reactor.x + 4.9, reactor.z + 0.2];
    const ready = (): void => {
      this.showState();
      this.pose(0);
      onReady();
    };
    const stand = (key: "separator" | "reactor", at: THREE.Vector3, width: number, depth: number): EquatorialEquipmentAsset => {
      const asset = new EquatorialEquipmentAsset(key, ready, quality.detailLevel);
      asset.group.position.set(at.x, at.y + 0.015, at.z);
      const shadow = makeContactShadow(width * 0.62, depth * 0.62, 0.3);
      shadow.position.set(at.x, at.y + 0.025, at.z);
      this.group.add(asset.group, shadow);
      this.assets[key] = asset.group;
      hardware.plinth(at, width, depth);
      return asset;
    };
    this.separator = stand("separator", reactor, 10.4, 9.2);
    this.reduction = stand("reactor", yard, 10.4, 7.8);

    // Both conveyors start at a boot on the separation slab.
    const heapAt = new THREE.Vector3(reactor.x - 0.5, 0, yard.z + 0.4);
    heapAt.y = sampleHeight(heapAt.x, heapAt.z);
    const lumps = (color: number): THREE.InstancedMesh => {
      const { normalMap, roughnessMap } = materialMaps("regolith");
      const mesh = new THREE.InstancedMesh(
        new THREE.IcosahedronGeometry(0.17, 0),
        flatMat(color, { normalMap, roughnessMap, roughness: 0.95, metalness: 0, envMapIntensity: 0.16 }),
        BELT_CAP
      );
      mesh.count = 0;
      mesh.castShadow = quality.detailLevel > 1;
      // The lumps cross the whole run, so their bounds are the run's.
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    this.concentrate = {
      from: new THREE.Vector3(reactor.x + 4.25, reactor.y + 1.0, reactor.z + 2.35),
      to: new THREE.Vector3(yard.x - 4.0, yard.y + 2.15, yard.z - 2.35),
      drop: null,
      lumps: lumps(0x37323a)
    };
    const head = heapAt.clone().setY(heapAt.y + TAILINGS_HEAP_CAP_M + 0.9);
    this.tailings = {
      from: new THREE.Vector3(reactor.x + 0.65, reactor.y + 1.0, reactor.z + 3.75),
      to: head.clone().add(new THREE.Vector3(0.1, 0, -0.9)),
      drop: heapAt.clone(),
      lumps: lumps(0x8d877f)
    };
    hardware.conveyor(this.concentrate.from, this.concentrate.to);
    hardware.conveyor(this.tailings.from, this.tailings.to);

    this.heap = new Heap(heapAt, HEAP_SLOPE, sampleHeight);
    this.billets = new BilletStack(METAL_BILLET_CAP, quality.detailLevel, yard.x - 2, yard.z + 5.6, sampleHeight);
    this.group.add(this.billets.group);
    this.assets.tailings = this.heap.group;
    this.assets.tailings.userData.assetKey = "tailings";
    this.group.add(this.assets.tailings);

    // Power runs on to the reactor and electrolyzer; the oxygen line goes back to the tank farm.
    this.traces = [
      hardware.feeder([[reactor.x + 5.5, reactor.z + 1.2], [-10.2, 5.4], [-5.6, 8.4], [yard.x + 0.5, yard.z - 3.8]], SCENE_COLORS.melt)
    ];
    const oxygen = hardware.feeder([[yard.x + 4.6, yard.z - 4.2], [1.6, 3], [2.6, -6], [2, -13.7]], SCENE_COLORS.cryo);
    (oxygen.material as THREE.MeshBasicMaterial).opacity = 0.5;
    this.group.add(oxygen);
    this.pose(0);
  }

  feeders(): THREE.Mesh[] {
    return this.traces;
  }

  apply(result: SimResult, params: SimParams, tweens: TweenManager, ms: number): void {
    const { ilmenite } = result;
    this.applyLoad(result, params, gridGlowIntensity(result.energy.gridPowerW));
    this.conversion = ilmenite?.conversion ?? 0;
    this.stacks = electrolyzerStackCount(ilmenite?.waterKgPerDay ?? 0);
    this.milling = (ilmenite?.basaltFedKgPerDay ?? 0) > 0;
    this.concentrate.lumps.count = Math.round(BELT_CAP * beltLoadFraction(ilmenite?.concentrateKgPerDay ?? 0));
    this.tailings.lumps.count = Math.round(BELT_CAP * beltLoadFraction(ilmenite?.tailingsKgPerDay ?? 0));
    tweens.add("eq.heap", this.heapHeight, tailingsHeapHeight(result, params), ms, (v) => {
      this.heapHeight = v;
      this.heap.setHeight(v);
    });
    this.billets.setCount(metalBilletCount(result));
    this.showState();
  }

  private heapHeight = 1;

  applyLoad(result: SimResult, params: SimParams, glow: number): void {
    this.activity = processReactorActivity(result);
    this.bedHeat = bedThermalLoad(params.TIlmReactor);
    this.gridGlow = glow;
  }

  glow(glow: number): void {
    this.gridGlow = glow;
    this.light(1);
  }

  tick(t: number, reduced: boolean): void {
    if (reduced) return;
    this.pose(t);
    this.light(0.92 + 0.08 * Math.sin(t * Math.PI));
  }

  dispose(): void {
    this.separator.dispose();
    this.reduction.dispose();
    this.billets.dispose();
    this.concentrate.lumps.dispose();
    this.tailings.lumps.dispose();
  }

  /** What the case decides: a mill for a rock feed, stacks for the water made, and the gauge. */
  private showState(): void {
    const mill = this.separator?.node("ILM_MillRoot");
    if (mill) mill.visible = this.milling;
    for (let i = 1; i <= ELECTROLYZER_STACK_CAP; i++) {
      const stack = this.reduction?.node(`ILM_Stack_0${i}`);
      if (stack) stack.visible = i <= this.stacks;
    }
    // From empty at seven o'clock to complete at five.
    const needle = this.reduction?.node("ILM_GaugeNeedle");
    if (needle) needle.rotation.z = (0.5 - this.conversion) * 1.67 * Math.PI;
    this.light(1);
  }

  private light(pulse: number): void {
    for (const material of this.reduction?.materials("ILM_HotMelt") ?? []) {
      material.emissiveIntensity = (0.7 + this.bedHeat * 2.4 + this.gridGlow * 0.3) * pulse;
    }
    for (const asset of [this.separator, this.reduction]) {
      for (const material of asset?.materials("ILM_StatusLight") ?? []) {
        material.emissiveIntensity = 1.3 + this.activity * 2;
      }
    }
  }

  private pose(t: number): void {
    const spin = (asset: EquatorialEquipmentAsset | undefined, name: string, rate: number): void => {
      const node = asset?.node(name);
      if (node) node.rotation.x = t * rate;
    };
    spin(this.separator, "ILM_SeparatorDrum", 1.1);
    spin(this.separator, "ILM_MillShell", 0.8);
    spin(this.reduction, "ILM_BlowerFan", 9);
    const screens = this.separator?.node("ILM_ScreenDeck");
    if (screens) {
      screens.userData.restY ??= screens.position.y;
      screens.position.y = (screens.userData.restY as number) + 0.025 * Math.sin(t * 19);
    }
    this.moveBelt(this.concentrate, t);
    this.moveBelt(this.tailings, t);
  }

  private moveBelt({ from, to, drop, lumps }: Belt, t: number): void {
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const matrix = new THREE.Matrix4();
    const speed = 1.5 / from.distanceTo(to);
    const landing = drop === null ? null : new THREE.Vector3(drop.x, drop.y + this.heapHeight * 0.92, drop.z);
    for (let i = 0; i < lumps.count; i++) {
      const u = (t * speed + i / Math.max(1, lumps.count)) % 1;
      const ride = landing === null ? 1 : 1 - FALL;
      if (landing === null || u < ride) {
        p.lerpVectors(from, to, u / ride);
        p.y += 0.02;
        p.z += Math.sin(i * 12.9) * 0.12;
        p.x += Math.sin(i * 7.3) * 0.12;
      } else {
        const fall = (u - ride) / FALL;
        p.lerpVectors(to, landing, fall);
        p.y = to.y + (landing.y - to.y) * fall * fall;
      }
      q.setFromEuler(new THREE.Euler(i * 1.7, i * 2.3, i));
      const size = 0.75 + 0.4 * Math.abs(Math.sin(i * 5.1));
      lumps.setMatrixAt(i, matrix.compose(p, q, scale.set(size * 1.25, size * 0.8, size)));
    }
    lumps.instanceMatrix.needsUpdate = true;
  }
}
