import * as THREE from "three";
import type { SimParams, SimResult, TimeseriesPoint } from "@selene-isru/engine";
import {
  beamRadius,
  boiloffWispRate,
  excavatorLoopPeriodS,
  gridGlowFromPower,
  isDaylight,
  loadScale,
  powerLineOpacity,
  radiatorWingScale,
  habitatCoverThickness,
  landingBermHeight,
  landingPadCount,
  landingZoneCount,
  reactorBermHeight,
  receiverGlow,
  reserveFillFraction,
  shieldSectionCount,
  tankCount,
  tankFillFraction,
  tentGlowIntensity,
  RECEIVER_GLOW_DARK,
  SCENE_COLORS,
  type QualityProfile
} from "../bindings";
import type { TweenManager } from "../tween";
import {
  disposeObject,
  makeContactShadow,
  makeCraterStrata,
  makeRockScatter,
  makeScuffedRegolith,
  makeTerrain,
  makeTerrainHeightSampler
} from "./shared";
import { Berm, SiteWorks } from "./earthworks";
import { facetHeight, polarRelief, rimRelief } from "./geology";
import { PlantHardware, placeChassis } from "./plantHardware";
import { CryoVapor, DustBurst, PlantParticles } from "./plantParticles";
import { enableBloom } from "../layers";
import type { Diorama } from "./types";
import {
  PolarEquipmentAsset,
  type PolarEquipmentKey
} from "../assets/PolarEquipmentAsset";

const FLOOR_Y = -10;
const ICE_LOOP = new THREE.Vector3(-15.5, 0, -10);
const ICE_RX = 4.5;
const ICE_RZ = 3;
const RIM_R = 57;
const RECEIVER_POS = new THREE.Vector3(0, 0, -6);
const VENT_Z = [1.5, -1.35, 1.2] as const;
const TENTS_POS = new THREE.Vector3(5, 0, 4.5);
const TANKS_POS = new THREE.Vector3(20, 0, 5);
const HABITAT_POS = new THREE.Vector3(-17, 0, 5);
const STATION_POS = new THREE.Vector3(Math.sin(0.55) * RIM_R, 0, -Math.cos(0.55) * RIM_R);
const TOWER_WORLD_POSITIONS = [
  new THREE.Vector3(-18, 0, -RIM_R - 3.2),
  new THREE.Vector3(0, 0, -RIM_R),
  new THREE.Vector3(18, 0, -RIM_R - 3.2)
] as const;

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Crater profile: cold floor, terraced wall, raised rim, natural exterior. */
function craterCarve(x: number, z: number, h: number): number {
  const r = polarRelief(x, z);
  const rise = smoothstep(34, 52, r);
  const rim = rimRelief(x, z) * Math.exp(-((r - RIM_R) ** 2) / 42);
  const floor = FLOOR_Y + h * 0.16;
  const wallRelief = h * (0.1 + 0.22 * rise);
  const terraces = Math.sin(r * 0.92) * 0.34 * smoothstep(35, 41, r) * (1 - smoothstep(53, 59, r));
  const inner = floor + wallRelief + terraces;
  let height = inner + (8 - inner) * rise + rim;
  height += (h - height) * smoothstep(64, 86, r);
  return height;
}

export class PolarDiorama implements Diorama {
  readonly group = new THREE.Group();
  readonly assets: Record<string, THREE.Object3D> = {};

  private equipment: Record<PolarEquipmentKey, PolarEquipmentAsset>;
  private excavator: PolarEquipmentAsset;
  private tents: PolarEquipmentAsset;
  private receiver: PolarEquipmentAsset;
  private tanks: PolarEquipmentAsset;
  private towers: PolarEquipmentAsset;
  private station: PolarEquipmentAsset;
  private habitat: PolarEquipmentAsset;
  private beam: THREE.Mesh;
  private beamMat: THREE.MeshBasicMaterial;
  private beamCore: THREE.Mesh;
  private beamCoreMat: THREE.MeshBasicMaterial;
  private splash: THREE.Mesh;
  private splashMat: THREE.MeshBasicMaterial;
  private lines: THREE.Mesh[] = [];
  private hardware: THREE.InstancedMesh;
  private reactorBerm: Berm;
  private siteWorks: SiteWorks;
  private tentWisps = new PlantParticles(3, SCENE_COLORS.cryo);
  private dust: DustBurst;
  private cryoVapor: CryoVapor;
  private sampleTerrain: (x: number, z: number) => number;
  private sampleTriangles: (x: number, z: number) => number;

  private loopPeriod = 60;
  private beamTargetOpacity = 0;
  private lastDustPass = -1;
  private architecture: "solar" | "nuclear" | null = null;
  private tankCountState = 1;
  private tankFillState = 1;
  private tentGlow = 0.3;
  private receiverGlow = 0.2;
  private gridGlow = 0.2;
  private radiatorScale = 1;
  private shieldSections = 1;
  private sabatierEnabled = false;
  private solarDaylight = true;
  private solarPhase = 0;

  constructor(quality: QualityProfile, onAssetReady: () => void = () => undefined) {
    const detail = quality.detailLevel;

    const baseSampler = makeTerrainHeightSampler({ carve: craterCarve, noiseAmp: 1.6 });
    const gradeSpecs = [
      { position: RECEIVER_POS, radius: 8.0 },
      { position: TENTS_POS, radius: 8.4 },
      { position: TANKS_POS, radius: 8.5 },
      { position: HABITAT_POS, radius: 7.8 },
      { position: STATION_POS, radius: 8.5 },
      ...TOWER_WORLD_POSITIONS.map((position) => ({ position, radius: 3.6 }))
    ];
    const grades = gradeSpecs.map(({ position, radius }) => ({
      position,
      radius,
      y: baseSampler(position.x, position.z)
    }));
    const terrainOpts = {
      noiseAmp: 1.6,
      segments: quality.terrainSegments,
      carve: (x: number, z: number, h: number): number => {
        let height = craterCarve(x, z, h);
        for (const grade of grades) {
          const distance = Math.hypot(x - grade.position.x, z - grade.position.z);
          if (distance < grade.radius) {
            const blend = THREE.MathUtils.smoothstep(grade.radius - distance, 0, 1.8);
            height = THREE.MathUtils.lerp(height, grade.y, blend);
          }
        }
        return height;
      }
    };
    this.sampleTerrain = makeTerrainHeightSampler(terrainOpts);
    this.sampleTriangles = facetHeight(this.sampleTerrain, quality.terrainSegments);
    const groundAt = (position: THREE.Vector3): number => this.sampleTerrain(position.x, position.z);

    const terrain = makeTerrain(terrainOpts);
    const terrainMaterial = terrain.material as THREE.MeshStandardMaterial;
    terrainMaterial.emissive.setHex(0x20272d);
    terrainMaterial.emissiveIntensity = 0.08;
    this.group.add(terrain);
    // A cold, non-directional bounce keeps the permanently shadowed floor
    // legible without pretending it is sunlit.
    this.group.add(new THREE.HemisphereLight(0x9da5ab, 0x383532, 0.22));
    const floorScuff = makeScuffedRegolith(48, 34, 91, 0.3);
    floorScuff.position.set(3, groundAt(RECEIVER_POS) + 0.08, -2);
    this.group.add(floorScuff);
    this.group.add(makeCraterStrata([37, 41, 45, 49, 53].slice(0, 3 + detail), this.sampleTriangles));
    this.group.add(
      makeRockScatter({
        segments: quality.terrainSegments,
        count: Math.round(quality.rockCap * 0.5),
        center: new THREE.Vector3(2, FLOOR_Y + 0.16, -1),
        radiusX: 32,
        radiusZ: 22,
        seed: 91,
        color: 0x686866,
        sampleHeight: this.sampleTerrain,
        exclude: (x, z) =>
          grades.some((grade) => Math.hypot(x - grade.position.x, z - grade.position.z) < grade.radius + 1.2) ||
          (Math.abs(x - ICE_LOOP.x) < 9 && Math.abs(z - ICE_LOOP.z) < 8) ||
          (z > -6 && z < 2 && x > -13 && x < 18)
      })
    );

    const equipmentReady = (): void => {
      this.bindLoadedEquipment();
      onAssetReady();
    };

    this.towers = new PolarEquipmentAsset("towers", equipmentReady, quality.detailLevel);
    this.towers.group.position.set(0, groundAt(TOWER_WORLD_POSITIONS[1]) + 0.015, -RIM_R);
    this.group.add(this.towers.group);
    this.assets.towers = this.towers.group;

    const crownWorld = new THREE.Vector3(0, groundAt(TOWER_WORLD_POSITIONS[1]) + 14.3, -RIM_R);
    const receiverGround = groundAt(RECEIVER_POS);
    // Receiver_Aperture lies on the dish axis, offset from the skid origin.
    const beamTarget = new THREE.Vector3(RECEIVER_POS.x - 2.4, receiverGround + 3.64, RECEIVER_POS.z + 1.2);
    const beamVec = new THREE.Vector3().subVectors(beamTarget, crownWorld);
    const beamLen = beamVec.length();
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0xaeefff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.55, beamLen, 32, 4, true), this.beamMat);
    this.beam.position.copy(crownWorld).addScaledVector(beamVec, 0.5);
    this.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), beamVec.clone().normalize());
    this.beam.visible = false;
    enableBloom(this.beam);
    this.beamCoreMat = new THREE.MeshBasicMaterial({
      color: 0xf1fdff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.beamCore = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, beamLen, 16, 1, true), this.beamCoreMat);
    this.beam.add(this.beamCore);
    enableBloom(this.beamCore);
    this.group.add(this.beam);
    this.assets.beam = this.beam;

    this.splashMat = new THREE.MeshBasicMaterial({
      color: SCENE_COLORS.cryo,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.splash = new THREE.Mesh(new THREE.RingGeometry(1.28, 1.68, 56), this.splashMat);
    this.splash.rotation.x = -Math.PI / 2;
    this.splash.position.set(beamTarget.x, receiverGround + 1.02, beamTarget.z);
    this.splash.visible = false;
    enableBloom(this.splash);
    this.group.add(this.splash);

    this.receiver = new PolarEquipmentAsset("receiver", equipmentReady, quality.detailLevel);
    this.receiver.group.position.set(RECEIVER_POS.x, receiverGround + 0.015, RECEIVER_POS.z);
    this.group.add(this.receiver.group);
    this.assets.receiver = this.receiver.group;

    this.tents = new PolarEquipmentAsset("tents", equipmentReady, quality.detailLevel);
    this.tents.group.position.set(TENTS_POS.x, groundAt(TENTS_POS) + 0.015, TENTS_POS.z);
    this.group.add(this.tents.group);
    this.assets.tents = this.tents.group;

    this.excavator = new PolarEquipmentAsset("excavator", equipmentReady, quality.detailLevel);
    this.positionExcavator(0);
    this.group.add(this.excavator.group);
    this.assets.excavator = this.excavator.group;

    this.station = new PolarEquipmentAsset("station", equipmentReady, quality.detailLevel);
    this.station.group.position.set(STATION_POS.x, groundAt(STATION_POS) + 0.015, STATION_POS.z);
    this.station.group.rotation.y = -0.55;
    this.group.add(this.station.group);
    this.assets.station = this.station.group;

    this.tanks = new PolarEquipmentAsset("tanks", equipmentReady, quality.detailLevel);
    this.tanks.group.position.set(TANKS_POS.x, groundAt(TANKS_POS) + 0.015, TANKS_POS.z);
    this.group.add(this.tanks.group);
    this.assets.tanks = this.tanks.group;

    this.habitat = new PolarEquipmentAsset("habitat", equipmentReady, quality.detailLevel);
    this.habitat.group.position.set(HABITAT_POS.x, groundAt(HABITAT_POS) + 0.015, HABITAT_POS.z);
    this.group.add(this.habitat.group);
    this.assets.habitat = this.habitat.group;

    const shadows: Array<[THREE.Vector3, number, number]> = [
      [RECEIVER_POS, 7, 6], [TENTS_POS, 7, 5], [TANKS_POS, 12, 7], [HABITAT_POS, 6, 5], [STATION_POS, 8, 6]
    ];
    for (const [position, width, depth] of shadows) {
      const shadow = makeContactShadow(width, depth, 0.28);
      shadow.position.set(position.x, groundAt(position) + 0.025, position.z);
      this.group.add(shadow);
    }

    this.cryoVapor = new CryoVapor(Math.max(10, Math.round(quality.effectCap * 0.18)), true);
    this.cryoVapor.position.copy(this.tanks.group.position);
    this.group.add(this.cryoVapor);
    this.dust = new DustBurst(Math.max(10, Math.round(quality.effectCap * 0.2)), true);
    this.group.add(this.dust);

    this.tentWisps.position.copy(this.tents.group.position);
    enableBloom(this.tentWisps);
    this.group.add(this.tentWisps);

    const floorLight = new THREE.PointLight(SCENE_COLORS.cryo, 48, 44, 1.8);
    floorLight.position.set(RECEIVER_POS.x, receiverGround + 6, RECEIVER_POS.z + 2);
    this.group.add(floorLight);
    const campLight = new THREE.PointLight(SCENE_COLORS.cryo, 20, 28, 1.8);
    campLight.position.set(TENTS_POS.x, groundAt(TENTS_POS) + 4, TENTS_POS.z);
    this.group.add(campLight);
    const crownLight = new THREE.PointLight(SCENE_COLORS.solar, 42, 58, 1.6);
    crownLight.position.copy(crownWorld).add(new THREE.Vector3(0, 1, 3));
    this.group.add(crownLight);

    // Terminate at foundation edges. The trunks avoid the processor, tents,
    // tank branches and moving excavator instead of passing through them.
    const hardware = new PlantHardware(this.sampleTriangles, detail);
    hardware.plinth(RECEIVER_POS, 13.2, 10.2);
    hardware.plinth(TENTS_POS, 12.8, 8.4);
    hardware.plinth(TANKS_POS, 13.6, 8.4);
    hardware.plinth(STATION_POS, 12.5, 8);
    hardware.plinth(HABITAT_POS, 12.2, 8.8);
    this.lines.push(
      hardware.feeder([[0.2, RECEIVER_POS.z + 5.1], [0.2, TENTS_POS.z - 4.2]], SCENE_COLORS.cryo),
      hardware.feeder([
        [RECEIVER_POS.x + 6.6, -4.2], [10.4, -4.2], [13.9, -2.2], [TANKS_POS.x - 5, TANKS_POS.z - 4.2]
      ], SCENE_COLORS.cryo),
      hardware.feeder([
        [RECEIVER_POS.x - 6.6, -3.15], [-8.25, -2.6], [-9.5, 1.15], [HABITAT_POS.x + 6.1, 2.2]
      ], SCENE_COLORS.cryo)
    );
    this.hardware = hardware.mesh();
    this.group.add(this.hardware);
    for (const line of this.lines) {
      this.group.add(line);
    }

    this.reactorBerm = new Berm({
      center: STATION_POS, radiusX: 9.4, radiusZ: 7, rotation: -0.55, level: groundAt(STATION_POS),
      from: Math.PI * 0.62, to: Math.PI * 2.38, sampleHeight: this.sampleTriangles
    });
    this.reactorBerm.mesh.visible = false;
    this.group.add(this.reactorBerm.mesh);
    this.siteWorks = new SiteWorks({
      zones: [new THREE.Vector3(20, 0, -17), new THREE.Vector3(-1, 0, -26), new THREE.Vector3(3, 0, 21)],
      zoneRadius: 5.6, padOrder: [1, 0, 2], toward: TENTS_POS,
      habitat: { center: new THREE.Vector3(HABITAT_POS.x, groundAt(HABITAT_POS), HABITAT_POS.z), halfX: 4.4, halfZ: 3, top: 5.4, door: Math.PI / 2 },
      sampleHeight: this.sampleTriangles
    });
    this.group.add(this.siteWorks.group);

    this.equipment = {
      excavator: this.excavator,
      tents: this.tents,
      receiver: this.receiver,
      tanks: this.tanks,
      towers: this.towers,
      station: this.station,
      habitat: this.habitat
    };
  }

  apply(result: SimResult, params: SimParams, tweens: TweenManager, reduced: boolean): void {
    const ms = reduced ? 0 : 300;
    tweens.add("po.loop", this.loopPeriod, excavatorLoopPeriodS(result.production.regolithKgPerDay), ms, (v) => {
      this.loopPeriod = v;
    });

    const architecture = result.power.architecture;
    this.architecture = architecture;
    this.station.group.visible = true;
    const berm = reactorBermHeight(params, result);
    this.reactorBerm.mesh.visible = berm > 0;
    if (berm > 0) this.reactorBerm.setHeight(berm);
    this.siteWorks.apply({
      zones: landingZoneCount(result),
      bermHeight: landingBermHeight(params),
      cover: habitatCoverThickness(params),
      pads: landingPadCount(result),
      padMethod: params.padMethod
    });

    const radius = beamRadius(result.power.beamedFloorPowerW);
    this.setBeamState(radius > 0, radius, ms, tweens);
    this.tentGlow = tentGlowIntensity(result.thermal.secSub_JPerKg);
    this.receiverGlow = radius > 0 ? 1 : 0.18;
    this.gridGlow = gridGlowFromPower(result.energy.gridPowerW);
    this.tankCountState = tankCount(params, result);
    this.tankFillState = tankFillFraction(result);
    this.cryoVapor.setState(this.tankCountState, boiloffWispRate(result.cryo.boiloffKgPerDay));
    this.radiatorScale = radiatorWingScale(result.power.radiatorM2);
    this.shieldSections = shieldSectionCount(result.construction.shieldDesignM);
    this.sabatierEnabled = params.enableSabatier;
    this.applyEquipmentVisualState();

    const lineOpacity = powerLineOpacity(result.energy.gridPowerW);
    for (const line of this.lines) {
      const mat = line.material as THREE.MeshBasicMaterial;
      tweens.add(`po.line.${line.id}`, mat.opacity, lineOpacity, ms, (v) => {
        mat.opacity = v;
      });
    }
  }

  applyTime(point: TimeseriesPoint, params: SimParams, result: SimResult, cycleHours: number): void {
    this.tankFillState = reserveFillFraction(
      point.tankFillKg,
      params.reserveDays,
      result.production.targetKgPerDay
    );
    this.cryoVapor.setState(this.tankCountState, boiloffWispRate(point.boiloffKgPerDay));
    const scale = loadScale(point.loadW, result.energy.gridPowerW);
    this.tentGlow = tentGlowIntensity(result.thermal.secSub_JPerKg) * scale;
    const deliveredFraction = point.illumination * point.receiverVisibility;
    this.receiverGlow =
      result.power.beamedFloorPowerW !== null
        ? receiverGlow(deliveredFraction, scale)
        : RECEIVER_GLOW_DARK;
    this.gridGlow = gridGlowFromPower(point.loadW);
    this.solarDaylight = isDaylight(point.illumination);
    this.solarPhase = ((point.tHours / Math.max(1, cycleHours)) % 1 + 1) % 1;
    this.setBeamImmediate(isDaylight(deliveredFraction) && (result.power.beamedFloorPowerW ?? 0) > 0);
    this.applyEquipmentVisualState();
    for (const line of this.lines) {
      (line.material as THREE.MeshBasicMaterial).opacity = powerLineOpacity(point.loadW);
    }
  }

  tick(dt: number, t: number, reduced: boolean): boolean {
    let active = false;
    if (!reduced) {
      const a = ((t % this.loopPeriod) / this.loopPeriod) * Math.PI * 2;
      this.positionExcavator(a);
      const boom = this.excavator.node("PolarExcavator_BoomPivot");
      const auger = this.excavator.node("PolarExcavator_AugerPivot");
      if (boom !== null) {
        boom.rotation.z = 0.17 - Math.max(0, Math.cos(a)) * 0.09 + Math.sin(t * 4.2) * 0.015;
      }
      if (auger !== null) {
        auger.rotation.z -= dt * (1.4 + 14 / Math.max(8, this.loopPeriod));
      }
      const dustPass = Math.floor((t / Math.max(1, this.loopPeriod)) * 2);
      if (dustPass !== this.lastDustPass) {
        this.lastDustPass = dustPass;
        const cuttingEdge = this.excavator.group.localToWorld(new THREE.Vector3(3.65, 0.56, 0));
        this.dust.emit(cuttingEdge, -this.excavator.group.rotation.y);
      }

      const dish = this.receiver.node("Receiver_DishPivot");
      const valve = this.receiver.node("Receiver_SabatierValvePivot");
      if (dish !== null) {
        dish.rotation.y = Math.sin(t * 0.22) * 0.035;
      }
      if (valve !== null && this.sabatierEnabled) {
        valve.rotation.z = Math.sin(t * 0.45) * 0.28;
      }
      for (let i = 1; i <= 3; i++) {
        const tentValve = this.tents.node(`Sublimation_ValvePivot_${String(i).padStart(2, "0")}`);
        if (tentValve !== null) {
          tentValve.rotation.z = Math.sin(t * 0.38 + i) * 0.18;
        }
      }
      for (let i = 1; i <= 3; i++) {
        const tracker = this.towers.node(`PolarPower_Tracker_${String(i).padStart(2, "0")}`);
        if (tracker !== null) {
          tracker.rotation.y = this.solarDaylight ? Math.sin(this.solarPhase * Math.PI * 2) * 0.42 : 0;
        }
      }
      if (this.beam.visible && this.beamTargetOpacity > 0) {
        this.beamMat.opacity = this.beamTargetOpacity * (0.9 + 0.1 * Math.sin(t * 5.1) * Math.sin(t * 1.7));
        this.beamCoreMat.opacity = this.beamMat.opacity * 0.48;
        this.splash.rotation.z += dt * 0.24;
        this.splashMat.opacity = 0.24 + 0.08 * Math.sin(t * 4.4);
      }
      for (let i = 0; i < VENT_Z.length; i++) {
        const u = ((t * 0.24 + i * 0.37) % 1 + 1) % 1;
        const opacity = Math.min(0.34, this.tentGlow * 0.18) * Math.sin(u * Math.PI);
        this.tentWisps.particle(i, i * 3.5 - 2.7, 3.02 + u * 2, VENT_Z[i], 1.15, opacity);
      }
      this.tentWisps.updateCount(VENT_Z.length);
      active = true;
    }
    if (this.dust.tick(dt)) {
      active = true;
    }
    if (this.cryoVapor.tick(t, reduced)) {
      active = true;
    }
    return active;
  }

  private positionExcavator(a: number): void {
    // The shoe bottoms sit 0.32 m above the exported asset origin.
    const yaw = -Math.atan2(ICE_RZ * Math.cos(a), -ICE_RX * Math.sin(a));
    placeChassis(this.excavator.group, this.sampleTriangles,
      ICE_LOOP.x + ICE_RX * Math.cos(a), ICE_LOOP.z + ICE_RZ * Math.sin(a),
      yaw, 1.42, 1.25, -0.31);
  }

  private bindLoadedEquipment(): void {
    const boom = this.excavator.node("PolarExcavator_BoomPivot");
    if (boom !== null && boom.rotation.z === 0) boom.rotation.z = 0.08;
    const towerBase = this.towers.group.position.y;
    for (let i = 1; i <= 3; i++) {
      const tower = this.towers.node(`PolarPower_Tower_${String(i).padStart(2, "0")}`);
      if (tower !== null) {
        tower.position.y = this.sampleTerrain(TOWER_WORLD_POSITIONS[i - 1]!.x, TOWER_WORLD_POSITIONS[i - 1]!.z) - towerBase;
      }
    }
    this.applyEquipmentVisualState();
  }

  private applyEquipmentVisualState(): void {
    for (let i = 1; i <= 8; i++) {
      const suffix = String(i).padStart(2, "0");
      const tank = this.tanks.node(`PolarCryo_Tank_${suffix}`);
      if (tank !== null) {
        tank.visible = i <= this.tankCountState;
      }
      const fill = this.tanks.node(`PolarCryo_FillColumn_${suffix}`);
      if (fill !== null) {
        fill.scale.y = 0.12 + this.tankFillState * 0.88;
      }
    }
    const sabatier = this.receiver.node("Receiver_SabatierRoot");
    if (sabatier !== null) {
      sabatier.visible = this.sabatierEnabled;
    }
    const radiators = this.station.node("PolarNuclear_RadiatorRoot");
    if (radiators !== null) {
      radiators.scale.x = this.radiatorScale;
    }
    for (let i = 1; i <= 6; i++) {
      const shield = this.habitat.node(`PolarHabitat_Shield_${String(i).padStart(2, "0")}`);
      if (shield !== null) {
        shield.visible = i <= this.shieldSections;
      }
    }
    const materialStates: Array<[PolarEquipmentAsset, string, number]> = [
      [this.excavator, "POLAR_EXC_StatusLight", 1.2 + 36 / Math.max(8, this.loopPeriod)],
      [this.tents, "SUB_StatusLight", 0.8 + this.tentGlow * 1.6],
      [this.receiver, "RECV_StatusLight", 0.8 + this.receiverGlow * 2.1],
      [this.receiver, "RECV_WarmLight", this.sabatierEnabled ? 2.6 : 0.18],
      [this.tanks, "POLAR_CRYO_StatusLight", 0.8 + this.tankFillState * 2.2],
      [this.towers, "POLAR_POWER_StatusLight", 0.8 + this.gridGlow],
      [this.station, "POLAR_NUC_StatusLight", 0.8 + this.gridGlow],
      [this.habitat, "POLAR_HAB_StatusLight", 1.5]
    ];
    for (const [asset, materialName, intensity] of materialStates) {
      for (const material of asset.materials(materialName)) {
        material.emissiveIntensity = intensity;
      }
    }
    for (const material of this.towers.materials("POLAR_POWER_Photovoltaic")) {
      material.transparent = !this.solarDaylight;
      material.opacity = this.solarDaylight ? 1 : 0.42;
    }
    for (const material of this.station.group.children.flatMap((child) => collectMaterials(child))) {
      const active = this.architecture === "nuclear";
      material.transparent = !active;
      material.opacity = active ? 1 : 0.34;
    }
  }

  private setBeamState(on: boolean, radius: number, ms: number, tweens: TweenManager): void {
    this.beamTargetOpacity = on ? 0.22 : 0;
    this.beam.visible = on || this.beamMat.opacity > 0.01;
    this.splash.visible = on || this.splashMat.opacity > 0.01;
    tweens.add("po.beam", this.beamMat.opacity, this.beamTargetOpacity, ms, (value) => {
      this.beamMat.opacity = value;
      this.beamCoreMat.opacity = value * 0.48;
      this.beam.visible = value > 0.01;
    });
    tweens.add("po.splash", this.splashMat.opacity, on ? 0.3 : 0, ms, (value) => {
      this.splashMat.opacity = value;
      this.splash.visible = value > 0.01;
    });
    if (radius > 0) {
      const scale = Math.max(0.5, radius * 0.42);
      tweens.add("po.beamR", this.beam.scale.x, scale, ms, (value) => {
        this.beam.scale.x = value;
        this.beam.scale.z = value;
      });
      this.splash.scale.setScalar(0.82 + radius * 0.24);
    }
  }

  private setBeamImmediate(on: boolean): void {
    this.beamTargetOpacity = on ? 0.22 : 0;
    this.beamMat.opacity = this.beamTargetOpacity;
    this.beamCoreMat.opacity = this.beamTargetOpacity * 0.48;
    this.splashMat.opacity = on ? 0.3 : 0;
    this.beam.visible = on;
    this.splash.visible = on;
  }

  dispose(): void {
    for (const asset of Object.values(this.equipment)) {
      asset.dispose();
    }
    this.hardware.dispose();
    disposeObject(this.group);
  }
}

function collectMaterials(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const materials = new Set<THREE.MeshStandardMaterial>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) {
      return;
    }
    const assigned = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of assigned) {
      if (material instanceof THREE.MeshStandardMaterial) {
        materials.add(material);
      }
    }
  });
  return [...materials];
}
