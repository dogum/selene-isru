import * as THREE from "three";
import type { SimParams, SimResult, TimeseriesPoint } from "@selene-isru/engine";
import {
  beamRadius,
  boiloffWispRate,
  excavatorLoopPeriodS,
  floorBeamW,
  gridGlowFromPower,
  isDaylight,
  loadScale,
  powerLineOpacity,
  reactorRadiatorScale,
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
  surfaceCrewCount,
  tankerSchedule,
  RECEIVER_GLOW_DARK,
  SCENE_COLORS,
  type PolarScene,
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
import { facetHeight, polarRelief, RIDGE_HABITAT_XZ, RIDGE_PLANT_XZ, rimRelief } from "./geology";
import { ReactorRow, type ReactorSpot } from "./reactorRow";
import { WaterTankers } from "./waterTankers";
import { PlantHardware, placeChassis } from "./plantHardware";
import { CryoVapor, DustBurst, PlantParticles } from "./plantParticles";
import { enableBloom } from "../layers";
import { SurfaceCrew } from "./surfaceCrew";
import type { Diorama } from "./types";
import { PolarEquipmentAsset } from "../assets/PolarEquipmentAsset";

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
/** Along the rim past the station, each feeding the one before it. */
const MORE_REACTORS: ReactorSpot[] = [0.87, 1.19, 1.51].map((angle) => {
  const at = (a: number, r = RIM_R): [number, number] => [Math.sin(a) * r, -Math.cos(a) * r];
  const [x, z] = at(angle);
  return { x, z, turn: -angle, tray: [at(angle - 0.115), at(angle - 0.16, RIM_R + 0.6), at(angle - 0.205)] };
});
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
function craterCarve(x: number, z: number, h: number, ridgePlant = false): number {
  const r = polarRelief(x, z, ridgePlant);
  const rise = smoothstep(34, 52, r);
  const rim = rimRelief(x, z, ridgePlant) * Math.exp(-((r - RIM_R) ** 2) / 42);
  const floor = FLOOR_Y + h * 0.16;
  const wallRelief = h * (0.1 + 0.22 * rise);
  const terraces = Math.sin(r * 0.92) * 0.34 * smoothstep(35, 41, r) * (1 - smoothstep(53, 59, r));
  const inner = floor + wallRelief + terraces;
  let height = inner + (8 - inner) * rise + rim;
  height += (h - height) * smoothstep(64, 86, r);
  return height;
}

/* ---------------- ridge layout ---------------- */

const RIDGE_TANKS_POS = new THREE.Vector3(RIDGE_PLANT_XZ[0], 0, RIDGE_PLANT_XZ[1]);
const RIDGE_HABITAT_POS = new THREE.Vector3(RIDGE_HABITAT_XZ[0], 0, RIDGE_HABITAT_XZ[1]);
/** The tankers' road up the wall, as bearings from north and radii. */
const ROAD_FROM = { angle: 0.8, radius: 30 };
const ROAD_TO = { angle: -0.84, radius: 53 };
const ROAD_HALF_WIDTH = 3.9;

/** How far up the road a bearing is: 0 on the floor, 1 on the rim; outside that range, off the road. */
const roadShare = (x: number, z: number): number =>
  (Math.atan2(x, -z) - ROAD_FROM.angle) / (ROAD_TO.angle - ROAD_FROM.angle);

const roadPoint = (share: number): THREE.Vector3 => {
  const angle = THREE.MathUtils.lerp(ROAD_FROM.angle, ROAD_TO.angle, share);
  const radius = THREE.MathUtils.lerp(ROAD_FROM.radius, ROAD_TO.radius, share);
  return new THREE.Vector3(Math.sin(angle) * radius, 0, -Math.cos(angle) * radius);
};

/** Cuts the road's bench into the wall. */
function carveRoad(x: number, z: number, height: number, low: number, high: number): number {
  const share = roadShare(x, z);
  if (share < -0.06 || share > 1.06) return height;
  const s = THREE.MathUtils.clamp(share, 0, 1);
  const off = Math.abs(Math.hypot(x, z) - THREE.MathUtils.lerp(ROAD_FROM.radius, ROAD_TO.radius, s));
  const bench = 1 - smoothstep(ROAD_HALF_WIDTH, ROAD_HALF_WIDTH + 3.2, off);
  const ends = smoothstep(-0.06, 0, share) * (1 - smoothstep(1, 1.06, share));
  const level = THREE.MathUtils.lerp(low, high, s * s * (3 - 2 * s) * 0.5 + s * 0.5);
  return THREE.MathUtils.lerp(height, level, bench * ends);
}

/** Switchgear where the ridge's cable reaches the mine: cabinets and a radiator on a skid. */
function makeMineSubstation(assetKey = "mineSupply"): THREE.Group {
  const group = new THREE.Group();
  group.name = "Crater substation";
  group.userData.assetKey = assetKey;
  const box = (color: number, w: number, h: number, d: number, x: number, y: number, z: number, glow = 0): void => {
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.35 });
    if (glow > 0) material.emissive.setHex(color).multiplyScalar(glow);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  box(0x3e4853, 7.2, 0.35, 4.4, 0, 0.32, 0);
  for (const x of [-2.2, 0, 2.2]) {
    box(0xd8dadc, 1.7, 2.5, 1.9, x, 1.75, -0.7);
    box(0x2b3138, 1.3, 1.7, 0.06, x, 1.85, 0.28);
    box(0x6fd3f2, 0.9, 0.07, 0.05, x, 2.45, 0.33, 0.9);
  }
  // Waste heat of the converters leaves through an upright panel.
  box(0xb0b7bf, 6.4, 2.1, 0.12, 0, 4.2, -1.3);
  for (const x of [-2.6, 2.6]) box(0x3e4853, 0.16, 1.2, 0.16, x, 3.2, -1.3);
  box(0xd58835, 0.7, 0.9, 1.1, 0, 0.95, 1.4);
  return group;
}

export class PolarDiorama implements Diorama {
  readonly group = new THREE.Group();
  readonly assets: Record<string, THREE.Object3D> = {};

  /** Models this layout loads, for the loading count. */
  readonly modelCount: number;

  private equipment: PolarEquipmentAsset[];
  private excavator: PolarEquipmentAsset;
  private tents: PolarEquipmentAsset;
  private receiver: PolarEquipmentAsset | null = null;
  private rimCable: THREE.Object3D[] = [];
  private rimTray: THREE.InstancedMesh | null = null;
  private mineReactor: PolarEquipmentAsset | null = null;
  private tankers: WaterTankers | null = null;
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
  private reactorRow: ReactorRow;
  private readonly crew: SurfaceCrew;
  private readonly detailLevel: QualityProfile["detailLevel"];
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

  constructor(quality: QualityProfile, onAssetReady: () => void = () => undefined, readonly scene: PolarScene = "crater", readonly rimBenches = false) {
    const detail = quality.detailLevel;
    const onRidge = scene !== "crater" && scene !== "crater-cable";
    const tanksPos = onRidge ? RIDGE_TANKS_POS : TANKS_POS;
    const habitatPos = onRidge ? RIDGE_HABITAT_POS : HABITAT_POS;

    const naturalGround = (x: number, z: number, h: number): number => craterCarve(x, z, h, onRidge);
    const baseSampler = makeTerrainHeightSampler({ carve: naturalGround, noiseAmp: 1.6 });
    const gradeSpecs = [
      { position: RECEIVER_POS, radius: 8.0 },
      { position: TENTS_POS, radius: 8.4 },
      { position: tanksPos, radius: onRidge ? 9.6 : 8.5 },
      { position: habitatPos, radius: onRidge ? 9.8 : 7.8 },
      { position: STATION_POS, radius: 8.5 },
      ...(rimBenches ? MORE_REACTORS : []).map(({ x, z }) => ({ position: new THREE.Vector3(x, 0, z), radius: 8.5 })),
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
        let height = naturalGround(x, z, h);
        if (onRidge) height = carveRoad(x, z, height, FLOOR_Y, grades[2]!.y);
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
          (onRidge && x > 9 && z < 8) ||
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

    // The pad beside the extractor holds whatever feeds it: beams, a reactor, or the ridge's cable.
    if (!onRidge || scene === "ridge-beam") {
      this.receiver = new PolarEquipmentAsset("receiver", equipmentReady, quality.detailLevel);
      this.receiver.group.position.set(RECEIVER_POS.x, receiverGround + 0.015, RECEIVER_POS.z);
      this.group.add(this.receiver.group);
      this.assets.receiver = this.receiver.group;
      if (scene === "crater-cable") {
        // The rim's cable ends in a converter where the beams' receiver would stand.
        const substation = makeMineSubstation("receiver");
        substation.scale.setScalar(0.72);
        substation.position.set(-2.4, 0.42, 1.2);
        this.receiver.group.add(substation);
      }
    } else if (scene === "ridge-reactor") {
      this.mineReactor = new PolarEquipmentAsset("station", equipmentReady, quality.detailLevel);
      this.mineReactor.group.userData.assetKey = "mineSupply";
      this.mineReactor.group.position.set(RECEIVER_POS.x, receiverGround + 0.015, RECEIVER_POS.z);
      this.group.add(this.mineReactor.group);
      this.assets.mineSupply = this.mineReactor.group;
    } else {
      const substation = makeMineSubstation();
      substation.position.set(RECEIVER_POS.x, receiverGround + 0.12, RECEIVER_POS.z);
      this.group.add(substation);
      this.assets.mineSupply = substation;
    }
    if (onRidge) {
      const route = [new THREE.Vector3(14.2, 0, 4.5), new THREE.Vector3(15.6, 0, -6), roadPoint(0)];
      for (let i = 1; i <= 10; i++) route.push(roadPoint(i / 10));
      this.tankers = new WaterTankers(route, this.sampleTriangles, detail, equipmentReady);
      this.group.add(this.tankers.group);
      this.assets.tanker = this.tankers.lead;
    }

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
    this.tanks.group.position.set(tanksPos.x, groundAt(tanksPos) + 0.015, tanksPos.z);
    this.group.add(this.tanks.group);
    this.assets.tanks = this.tanks.group;

    this.habitat = new PolarEquipmentAsset("habitat", equipmentReady, quality.detailLevel);
    this.habitat.group.position.set(habitatPos.x, groundAt(habitatPos) + 0.015, habitatPos.z);
    this.group.add(this.habitat.group);
    this.assets.habitat = this.habitat.group;

    this.detailLevel = detail;
    const beside = (x: number, z: number): [number, number] => [habitatPos.x + x, habitatPos.z + z];
    this.crew = new SurfaceCrew({
      walk: [beside(0.6, 4.6), beside(3, 5.4), beside(4, 6.8), beside(1.6, 7.6), beside(-1.4, 6)],
      posts: [[...beside(6.4, 6.9), 0.6]],
      rovers: [{ model: "openRover", spot: [...beside(-4.4, 6.4), 0.4] }]
    }, this.sampleTriangles);
    this.group.add(this.crew.group);

    const shadows: Array<[THREE.Vector3, number, number]> = [
      [RECEIVER_POS, 7, 6], [TENTS_POS, 7, 5], [tanksPos, 12, 7], [habitatPos, 6, 5], [STATION_POS, 8, 6]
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
    if (onRidge) {
      const plantLight = new THREE.PointLight(SCENE_COLORS.cryo, 30, 34, 1.8);
      plantLight.position.set(tanksPos.x + 3, groundAt(tanksPos) + 7, tanksPos.z + 4);
      this.group.add(plantLight);
    }
    const crownLight = new THREE.PointLight(SCENE_COLORS.solar, 42, 58, 1.6);
    crownLight.position.copy(crownWorld).add(new THREE.Vector3(0, 1, 3));
    this.group.add(crownLight);

    // Terminate at foundation edges. The trunks avoid the processor, tents,
    // tank branches and moving excavator instead of passing through them.
    const hardware = new PlantHardware(this.sampleTriangles, detail);
    hardware.plinth(RECEIVER_POS, 13.2, 10.2);
    hardware.plinth(TENTS_POS, 12.8, 8.4);
    hardware.plinth(tanksPos, 13.6, 8.4);
    hardware.plinth(STATION_POS, 12.5, 8);
    hardware.plinth(habitatPos, 12.2, 8.8);
    this.lines.push(
      hardware.feeder([[0.2, RECEIVER_POS.z + 5.1], [0.2, TENTS_POS.z - 4.2]], SCENE_COLORS.cryo)
    );
    if (onRidge) {
      this.lines.push(
        // Towers and station feed the plant along the crest.
        hardware.feeder([[-18, -55.5], [-27, -51], [-36, -42.5], [-43, -33]], SCENE_COLORS.solar),
        hardware.feeder([[tanksPos.x - 3, tanksPos.z + 4.2], [-54.5, -17], [habitatPos.x + 1, habitatPos.z - 4.4]], SCENE_COLORS.cryo)
      );
      if (scene === "ridge-cable") {
        this.lines.push(hardware.feeder([
          [-43.5, -24.5], [-37, -15], [-29, -5], [-20, -1.5], [-10, -2.2], [RECEIVER_POS.x - 6.6, -4]
        ], SCENE_COLORS.solar));
      }
    } else this.lines.push(
      hardware.feeder([
        [RECEIVER_POS.x + 6.6, -4.2], [10.4, -4.2], [13.9, -2.2], [TANKS_POS.x - 5, TANKS_POS.z - 4.2]
      ], SCENE_COLORS.cryo),
      hardware.feeder([
        [RECEIVER_POS.x - 6.6, -3.15], [-8.25, -2.6], [-9.5, 1.15], [HABITAT_POS.x + 6.1, 2.2]
      ], SCENE_COLORS.cryo)
    );
    if (scene === "crater-cable") {
      // Laid only when the plant runs on the rim's sunlight; its tray is apart so it can be left out.
      const tray = new PlantHardware(this.sampleTriangles, detail);
      const trace = tray.feeder([
        [-1.5, -54], [-6, -46], [-9, -36], [-8.5, -26], [-5, -17], [RECEIVER_POS.x - 2.4, RECEIVER_POS.z - 5.2]
      ], SCENE_COLORS.solar);
      this.lines.push(trace);
      this.rimTray = tray.mesh();
      this.rimCable = [this.rimTray, trace];
      this.group.add(this.rimTray);
    }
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
      zones: [onRidge ? new THREE.Vector3(-19, 0, 11.5) : new THREE.Vector3(20, 0, -17), new THREE.Vector3(-1, 0, onRidge ? -21 : -26), new THREE.Vector3(3, 0, 21)],
      zoneRadius: 5.6, padOrder: [1, 0, 2], toward: TENTS_POS,
      habitat: { center: new THREE.Vector3(habitatPos.x, groundAt(habitatPos), habitatPos.z), halfX: 4.4, halfZ: 3, top: 5.4, door: Math.PI / 2 },
      haulRoute: [[-11.6, -7.2], [-9.6, -3.6], [-7.6, 0], [-4.6, 3.2]],
      sampleHeight: this.sampleTriangles
    });
    this.group.add(this.siteWorks.group);

    this.reactorRow = new ReactorRow(MORE_REACTORS, this.sampleTriangles, detail, SCENE_COLORS.fission, equipmentReady);
    this.group.add(this.reactorRow.group);

    this.equipment = [this.excavator, this.tents, this.tanks, this.towers, this.station, this.habitat];
    for (const extra of [this.receiver, this.mineReactor]) if (extra !== null) this.equipment.push(extra);
    this.modelCount = this.equipment.length + (this.tankers === null ? 0 : 1);
  }

  apply(result: SimResult, params: SimParams, tweens: TweenManager, reduced: boolean): void {
    const ms = reduced ? 0 : 300;
    tweens.add("po.loop", this.loopPeriod, excavatorLoopPeriodS(result.production.regolithKgPerDay), ms, (v) => {
      this.loopPeriod = v;
    });

    const architecture = result.power.architecture;
    this.architecture = architecture;
    for (const part of this.rimCable) part.visible = architecture === "solar";
    this.station.group.visible = true;
    const berm = reactorBermHeight(params, result);
    this.reactorBerm.mesh.visible = berm > 0;
    if (berm > 0) this.reactorBerm.setHeight(berm);
    this.reactorRow.setPlan(result);
    this.siteWorks.apply({
      zones: landingZoneCount(result),
      bermHeight: landingBermHeight(params),
      cover: habitatCoverThickness(params),
      pads: landingPadCount(result),
      padMethod: params.padMethod,
      road: result.sitePrep.roadKm > 0
    });

    this.tankers?.setSchedule(tankerSchedule(result));
    this.crew.setCount(surfaceCrewCount(result), false);

    const radius = beamRadius(floorBeamW(result));
    this.setBeamState(radius > 0, radius, ms, tweens);
    this.tentGlow = tentGlowIntensity(result.thermal.secSub_JPerKg);
    this.receiverGlow = radius > 0 ? 1 : 0.18;
    this.gridGlow = gridGlowFromPower(result.energy.gridPowerW);
    this.tankCountState = tankCount(params, result);
    this.tankFillState = tankFillFraction(result);
    this.cryoVapor.setState(this.tankCountState, boiloffWispRate(result.cryo.boiloffKgPerDay));
    this.radiatorScale = reactorRadiatorScale(result);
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
      floorBeamW(result) !== null
        ? receiverGlow(deliveredFraction, scale)
        : RECEIVER_GLOW_DARK;
    this.gridGlow = gridGlowFromPower(point.loadW);
    this.solarDaylight = isDaylight(point.illumination);
    this.solarPhase = ((point.tHours / Math.max(1, cycleHours)) % 1 + 1) % 1;
    this.setBeamImmediate(isDaylight(deliveredFraction) && (floorBeamW(result) ?? 0) > 0);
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

      this.tankers?.place(t);
      this.crew.tick(t);
      const dish = this.receiver?.node("Receiver_DishPivot") ?? null;
      const valve = this.receiver?.node("Receiver_SabatierValvePivot") ?? null;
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
    const sabatier = this.receiver?.node("Receiver_SabatierRoot") ?? null;
    if (sabatier !== null) {
      // On the ridge the receiver only powers the mine; the Sabatier loop is up with the plant.
      sabatier.visible = this.sabatierEnabled && !this.scene.startsWith("ridge");
    }
    const dish = this.receiver?.node("Receiver_DishPivot") ?? null;
    if (dish !== null) {
      dish.visible = this.scene !== "crater-cable";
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
    const materialStates: Array<[PolarEquipmentAsset | null, string, number]> = [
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
      for (const material of asset?.materials(materialName) ?? []) {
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

  async loadCrew(): Promise<void> {
    await Promise.all([this.crew.load(this.detailLevel), this.reactorRow.load()]);
  }

  dispose(): void {
    this.crew.dispose();
    this.reactorRow.dispose();
    for (const asset of this.equipment) {
      asset.dispose();
    }
    this.tankers?.dispose();
    this.hardware.dispose();
    this.rimTray?.dispose();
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
