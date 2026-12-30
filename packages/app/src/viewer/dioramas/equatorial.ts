import * as THREE from "three";
import type { SimParams, SimResult, TimeseriesPoint } from "@selene-isru/engine";
import {
  campModuleCount,
  excavatorLoopPeriodS,
  isLanderPresent,
  missionFlagCount,
  panelRackCount,
  gridGlowIntensity,
  padTileFraction,
  powerLineOpacity,
  reactorRadiatorScale,
  habitatCoverThickness,
  landingBermHeight,
  landingPadCount,
  landingZoneCount,
  reactorBermHeight,
  reactorRiseHeight,
  reserveFillFraction,
  shieldSectionCount,
  MISSION_FLAG_CAP,
  solarPanelCount,
  boiloffWispRate,
  tankCount,
  tankFillFraction,
  SCENE_COLORS,
  surfaceCrewCount,
  type QualityProfile,
  type SoilScene
} from "../bindings";
import type { TweenManager } from "../tween";
import {
  disposeObject,
  flatMat,
  makeScuffedRegolith,
  makeTerrain,
  makeTrackLoop,
  materialMaps,
  makeContactShadow,
  makeRockScatter,
  makeTerrainHeightSampler,
  materialsOf
} from "./shared";
import { Berm, SiteWorks } from "./earthworks";
import { facetHeight } from "./geology";
import { PlantHardware, haulLoad, landingSector, placeChassis } from "./plantHardware";
import { CryoVapor, DustBurst } from "./plantParticles";
import { enableBloom } from "../layers";
import type { MeasuredTerrain } from "./measuredTerrain";
import type { Diorama } from "./types";
import { EquatorialEquipmentAsset } from "../assets/EquatorialEquipmentAsset";
import { disposeModel, loadCrewModel, SurfaceCrew, type CrewPlan } from "./surfaceCrew";
import { IlmeniteProcess } from "./ilmeniteProcess";
import { MreProcess } from "./mreProcess";
import { ReactorRow, type ReactorSpot } from "./reactorRow";
import type { ProcessSite, SoilProcess } from "./soilProcess";

const TRENCH_CENTER = new THREE.Vector3(-45, 0, 0);
const TRENCH_RX = 6;
const TRENCH_RZ = 2.6;
// Keep the pickup outside the bucket sweep and the drop outside the MRE plinth.
const HAUL_PICKUP = -32.25;
const HAUL_DROPOFF = -27.55;
const HAUL_LANE = 4.4;
const REACTOR_POS = new THREE.Vector3(-20, 0, 0);
const YARD_POS = new THREE.Vector3(-5, 0, 14);
const PAD_POS = new THREE.Vector3(30, 0, -18);
const TANKS_POS = new THREE.Vector3(2, 0, -18);
const STATION_POS = new THREE.Vector3(-30, 0, -22);
const HABITAT_POS = new THREE.Vector3(18, 0, 16);
/** What a site changes about the shared soil-oxygen scene. */
export interface SoilSiteLayout {
  /** ground before the benches are graded: height for (x, z) from the base noise */
  relief?: (x: number, z: number, h: number) => number;
  /** height of the generated noise under `relief` [scene m] */
  noiseAmp?: number;
  /** measured ground beyond the 240 m square */
  horizon?: (x: number, z: number) => number;
  /** landing zone spots after the pad itself */
  zones: readonly [THREE.Vector3, THREE.Vector3];
  /** crew on foot and their rovers */
  crew: CrewPlan;
  /** the lander on the pad */
  lander: "crewLander" | "cargoLander";
  /** where a plant with several reactors puts the others */
  reactors: readonly ReactorSpot[];
  /** level benches for equipment the site adds, at their own height or that of `level` */
  benches?: ReadonlyArray<{ position: THREE.Vector3; radius: number; level?: THREE.Vector3 }>;
}

/** Generated detail finer than NASA's 5 m samples: soil texture and small craters [scene m]. */
const FINE_DETAIL = 0.45;

/** The same layout on real ground, or on its own illustration when there is none. */
export function onMeasuredGround(layout: SoilSiteLayout, terrain: MeasuredTerrain | null): SoilSiteLayout {
  if (terrain === null) return layout;
  const horizon = (x: number, z: number): number => terrain.height(x, z);
  return { ...layout, relief: (x, z, h) => h + horizon(x, z), noiseAmp: FINE_DETAIL, horizon };
}

export const EQUATORIAL_LAYOUT: SoilSiteLayout = {
  zones: [new THREE.Vector3(8, 0, -46), new THREE.Vector3(54, 0, -30)],
  lander: "cargoLander",
  reactors: [
    { x: -53, z: -24, turn: 0, tray: [[-46.6, -23], [-43, -22.4], [-38.8, -22]] },
    { x: -47, z: -43, turn: 0.5, tray: [[-41.4, -39.6], [-37, -34], [-33, -28]] },
    { x: -25, z: -46, turn: -0.2, tray: [[-26.4, -41.6], [-28, -35], [-29, -28]] }
  ],
  crew: {
    walk: [[19.5, 22.5], [23, 24.6], [25.2, 27.6], [21.5, 29], [17.4, 26]],
    posts: [[24.4, 22.4, 0.2], [20.4, 25.6, 0.9], [16, 23, -1.2]],
    rovers: [{ model: "openRover", spot: [28.4, 23, -2.5] }]
  }
};

const PAD_TILES = 16;
/** The apron's surface above the pad's origin, where a lander's feet rest [scene m]. */
const PAD_TOP = 0.25;

export class EquatorialDiorama implements Diorama {
  readonly group = new THREE.Group();
  readonly assets: Record<string, THREE.Object3D> = {};

  private equipment: EquatorialEquipmentAsset[];
  private excavator: EquatorialEquipmentAsset;
  private hauler: EquatorialEquipmentAsset;
  private haulerLoad: THREE.Mesh;
  private process: SoilProcess;
  private landingAsset: EquatorialEquipmentAsset;
  private cryoAsset: EquatorialEquipmentAsset;
  protected powerAsset: EquatorialEquipmentAsset;
  private habitatAsset: EquatorialEquipmentAsset;
  private padTiles: THREE.InstancedMesh;
  private flags: THREE.InstancedMesh;
  private landerPlume: THREE.Mesh;
  private landerPlumeMat: THREE.MeshBasicMaterial;
  private cryoVapor: CryoVapor;
  private lines: THREE.Mesh[] = [];
  private hardware: THREE.InstancedMesh;
  private reactorBerm: Berm;
  private reactorRise: Berm;
  private reactorRow: ReactorRow;
  private siteWorks: SiteWorks;
  private dust: DustBurst;
  protected readonly crew: SurfaceCrew;
  private readonly landerModel: SoilSiteLayout["lander"];
  private readonly detailLevel: QualityProfile["detailLevel"];
  private lander: THREE.Object3D | null = null;
  private disposed = false;
  protected sampleTerrain: (x: number, z: number) => number;
  protected sampleTriangles: (x: number, z: number) => number;

  private loopPeriod = 60;
  private glow = 0.2;
  private departed = false;
  private digPass = -1;
  private architecture: "solar" | "nuclear" | null = null;
  private currentTankCount = 1;
  private currentTankFill = 1;
  private currentWispRate = 0;
  private currentPanelRacks = 1;
  private currentRadiatorScale = 1;
  private currentShieldSections = 1;
  private landerVisible = false;
  private solarPhase = 0;
  private solarDaylight = true;
  private readonly panelCap: number;

  constructor(
    quality: QualityProfile, onAssetReady: () => void = () => undefined, layout = EQUATORIAL_LAYOUT, readonly scene: SoilScene = "mre"
  ) {
    this.panelCap = quality.panelCap;
    const detail = quality.detailLevel;

    // Terrain and all equipment use the same deterministic height function. Every
    // fixed facility receives a compact graded bench with natural shoulders.
    const relief = layout.relief ?? ((_x: number, _z: number, h: number) => h);
    const ungradedHeight = makeTerrainHeightSampler({ carve: relief, noiseAmp: layout.noiseAmp });
    const grades = [
      { position: REACTOR_POS, radius: scene === "ilmenite" ? 9 : 7.2, y: ungradedHeight(REACTOR_POS.x, REACTOR_POS.z) },
      { position: YARD_POS, radius: scene === "ilmenite" ? 8.6 : 7.4, y: ungradedHeight(YARD_POS.x, YARD_POS.z) },
      { position: PAD_POS, radius: 10.2, y: ungradedHeight(PAD_POS.x, PAD_POS.z) },
      { position: TANKS_POS, radius: 8.0, y: ungradedHeight(TANKS_POS.x, TANKS_POS.z) },
      { position: STATION_POS, radius: 10.2, y: ungradedHeight(STATION_POS.x, STATION_POS.z) },
      { position: HABITAT_POS, radius: 9.8, y: ungradedHeight(HABITAT_POS.x, HABITAT_POS.z) },
      ...(layout.benches ?? []).map(({ position, radius, level = position }) => ({ position, radius, y: ungradedHeight(level.x, level.z) }))
    ];
    const terrainOpts = {
      noiseAmp: layout.noiseAmp,
      horizon: layout.horizon,
      segments: quality.terrainSegments,
      carve: (x: number, z: number, h: number) => {
        h = relief(x, z, h);
        const e = Math.hypot((x - TRENCH_CENTER.x) / TRENCH_RX, (z - TRENCH_CENTER.z) / TRENCH_RZ);
        const d = Math.abs(e - 1);
        if (d < 0.45) {
          h -= 0.34 * (1 - d / 0.45);
        }
        for (const grade of grades) {
          const distance = Math.hypot(x - grade.position.x, z - grade.position.z);
          if (distance < grade.radius) {
            const blend = THREE.MathUtils.smoothstep(grade.radius - distance, 0, 2.2);
            h = THREE.MathUtils.lerp(h, grade.y, blend);
          }
        }
        return h;
      }
    };
    this.sampleTerrain = makeTerrainHeightSampler(terrainOpts);
    this.sampleTriangles = facetHeight(this.sampleTerrain, quality.terrainSegments);
    const groundAt = (position: THREE.Vector3): number => this.sampleTerrain(position.x, position.z);
    const reactorGroundY = groundAt(REACTOR_POS);
    const yardGroundY = groundAt(YARD_POS);
    const padGroundY = groundAt(PAD_POS);
    const tanksGroundY = groundAt(TANKS_POS);
    const stationGroundY = groundAt(STATION_POS);
    const habitatGroundY = groundAt(HABITAT_POS);
    const terrain = makeTerrain(terrainOpts);
    this.group.add(terrain);
    this.group.add(
      makeTrackLoop({
        center: TRENCH_CENTER,
        radiusX: TRENCH_RX,
        radiusZ: TRENCH_RZ,
        y: 0.09,
        segments: 32 + detail * 12,
        trackSpacing: 2.3,
        treadWidth: 0.38,
        opacity: 0.36,
        sampleHeight: this.sampleTerrain
      })
    );
    const haulScuff = makeScuffedRegolith(34, 4.6, 44, 0.42);
    haulScuff.position.set(-33, 0.1, 2.8);
    this.group.add(haulScuff);
    const padScuff = makeScuffedRegolith(17, 17, 58, 0.38);
    padScuff.position.set(PAD_POS.x, 0.11, PAD_POS.z);
    this.group.add(padScuff);
    const yardScuff = makeScuffedRegolith(18, 12, 66, 0.36);
    yardScuff.position.set(YARD_POS.x - 0.5, 0.1, YARD_POS.z + 1.4);
    this.group.add(yardScuff);
    this.group.add(
      makeRockScatter({
        segments: quality.terrainSegments,
        count: quality.rockCap,
        center: new THREE.Vector3(-8, 0, 0),
        radiusX: 72,
        radiusZ: 59,
        seed: 24,
        sampleHeight: this.sampleTerrain,
        exclude: (x, z) =>
          grades.some((grade) => Math.hypot(x - grade.position.x, z - grade.position.z) < grade.radius + 1.4) ||
          (x > -56 && x < -23 && Math.abs(z) < 8) ||
          (x > -27 && x < -3 && z > -18 && z < 0) ||
          (x > -21 && x < -5 && Math.abs(z - (x + 15) * 1.38) < 3) ||
          (x > -10 && x < 10 && Math.abs(z - YARD_POS.z) < 6) ||
          (scene === "ilmenite" && x > -28 && x < -12 && z > 3 && z < 22)
      })
    );

    const equipmentReady = (): void => {
      this.bindLoadedEquipment();
      onAssetReady();
    };

    /* 1. excavation fleet — original Blender assets with named articulation. */
    this.excavator = new EquatorialEquipmentAsset("excavator", equipmentReady, quality.detailLevel);
    this.group.add(this.excavator.group);
    this.assets.excavator = this.excavator.group;

    /* 2. hauler */
    this.hauler = new EquatorialEquipmentAsset("hauler", equipmentReady, quality.detailLevel);
    this.haulerLoad = haulLoad(detail);
    // Reduced motion skips the animation loop entirely. Initialise at its t=0 poses.
    this.positionExcavator(0);
    this.positionHauler(0);
    this.group.add(this.hauler.group);
    this.assets.hauler = this.hauler.group;

    /* 3. and 4. the oxygen process and what it does with its solids. */
    const hardware = new PlantHardware(this.sampleTriangles, detail);
    const site: ProcessSite = {
      reactor: REACTOR_POS.clone().setY(reactorGroundY),
      yard: YARD_POS.clone().setY(yardGroundY),
      hardware, quality, sampleHeight: this.sampleTriangles, onReady: equipmentReady
    };
    this.process = scene === "ilmenite" ? new IlmeniteProcess(site) : new MreProcess(site);
    this.group.add(this.process.group);
    Object.assign(this.assets, this.process.assets);
    hardware.plinth(TANKS_POS, 12.8, 7.8);
    hardware.plinth(STATION_POS, 17, 11.5);
    hardware.plinth(HABITAT_POS, 11.2, 8.4);
    /* 5. landing system — generated lander/core apron + scalable tile ring. */
    const m = new THREE.Matrix4();
    const grit = materialMaps("regolith");
    const tileGeo = landingSector(PAD_TILES);
    const tileMat = flatMat(0xffffff, {
      vertexColors: true,
      normalMap: grit.normalMap,
      roughnessMap: grit.roughnessMap,
      roughness: 0.84,
      normalScale: 0.45,
      envMapIntensity: 0.14
    });
    this.padTiles = new THREE.InstancedMesh(tileGeo, tileMat, PAD_TILES);
    this.padTiles.receiveShadow = true;
    for (let i = 0; i < PAD_TILES; i++) {
      const a = (i / PAD_TILES) * Math.PI * 2;
      m.makeRotationY(-a).setPosition(PAD_POS.x, padGroundY, PAD_POS.z);
      this.padTiles.setMatrixAt(i, m);
    }
    this.padTiles.computeBoundingSphere();
    this.padTiles.count = 0;
    this.padTiles.instanceMatrix.needsUpdate = true;
    this.group.add(this.padTiles);

    this.landingAsset = new EquatorialEquipmentAsset("pad", equipmentReady, quality.detailLevel);
    this.landingAsset.group.position.set(PAD_POS.x, padGroundY + 0.015, PAD_POS.z);
    this.group.add(this.landingAsset.group);
    this.assets.pad = this.landingAsset.group;
    this.landerPlumeMat = new THREE.MeshBasicMaterial({
      color: SCENE_COLORS.melt,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.landerPlume = new THREE.Mesh(new THREE.ConeGeometry(0.9, 4.2, 20, 1, true), this.landerPlumeMat);
    this.landerPlume.position.y = -1.45;
    this.landerPlume.visible = false;
    enableBloom(this.landerPlume);
    const padShadow = makeContactShadow(8.5, 8.5, 0.24);
    padShadow.position.set(PAD_POS.x, padGroundY + 0.025, PAD_POS.z);
    this.group.add(padShadow);

    this.flags = hardware.missionMarkers(PAD_POS, MISSION_FLAG_CAP);
    this.group.add(this.flags);

    /* 6. cryogenic farm — eight individually addressable tanks and valves. */
    this.cryoAsset = new EquatorialEquipmentAsset("tanks", equipmentReady, quality.detailLevel);
    this.cryoAsset.group.position.set(TANKS_POS.x, tanksGroundY + 0.015, TANKS_POS.z);
    this.group.add(this.cryoAsset.group);
    this.assets.tanks = this.cryoAsset.group;
    this.cryoVapor = new CryoVapor(Math.max(10, Math.round(quality.effectCap * 0.18)), false);
    this.cryoVapor.position.set(TANKS_POS.x, tanksGroundY, TANKS_POS.z);
    this.group.add(this.cryoVapor);
    const tankShadow = makeContactShadow(12, 6.5, 0.3);
    tankShadow.position.set(TANKS_POS.x, tanksGroundY + 0.025, TANKS_POS.z);
    this.group.add(tankShadow);

    /* 7. power hub — one authored system with solar and nuclear branches. */
    this.powerAsset = new EquatorialEquipmentAsset("station", equipmentReady, quality.detailLevel);
    this.powerAsset.group.position.set(STATION_POS.x, stationGroundY + 0.015, STATION_POS.z);
    this.group.add(this.powerAsset.group);
    this.assets.station = this.powerAsset.group;
    const stationShadow = makeContactShadow(13, 9, 0.24);
    stationShadow.position.set(STATION_POS.x, stationGroundY + 0.025, STATION_POS.z);
    this.group.add(stationShadow);

    /* 8. pressure habitat with simulator-scaled regolith shielding. */
    this.habitatAsset = new EquatorialEquipmentAsset("habitat", equipmentReady, quality.detailLevel);
    this.habitatAsset.group.position.set(HABITAT_POS.x, habitatGroundY + 0.015, HABITAT_POS.z);
    this.group.add(this.habitatAsset.group);
    this.assets.habitat = this.habitatAsset.group;
    const habitatShadow = makeContactShadow(5.2, 4.6, 0.28);
    habitatShadow.position.set(HABITAT_POS.x, habitatGroundY + 0.025, HABITAT_POS.z);
    this.group.add(habitatShadow);

    this.detailLevel = detail;
    this.landerModel = layout.lander;
    this.crew = new SurfaceCrew(layout.crew, this.sampleTriangles);
    this.group.add(this.crew.group);

    // The ring opens toward the feeder and the service road.
    this.reactorBerm = new Berm({
      center: STATION_POS, radiusX: 11.6, radiusZ: 8.8,
      from: Math.PI * 0.4, to: Math.PI * 2.16, sampleHeight: this.sampleTriangles
    });
    this.reactorBerm.mesh.visible = false;
    this.group.add(this.reactorBerm.mesh);
    // A natural swell between the station and the plant; the feeder runs under it.
    this.reactorRise = new Berm({
      center: STATION_POS, radiusX: 16.5, radiusZ: 14.5, spread: 1.9,
      from: -Math.PI * 0.14, to: Math.PI * 0.52, segments: 60, natural: terrain.material as THREE.Material,
      sampleHeight: this.sampleTriangles
    });
    this.reactorRise.mesh.visible = false;
    this.group.add(this.reactorRise.mesh);
    this.reactorRow = new ReactorRow(layout.reactors, this.sampleTriangles, detail, SCENE_COLORS.melt, equipmentReady);
    this.group.add(this.reactorRow.group);
    this.siteWorks = new SiteWorks({
      zones: [PAD_POS, ...layout.zones],
      zoneRadius: 8.2, existingPad: 0, padOrder: [1, 2, 0], toward: REACTOR_POS,
      habitat: { center: new THREE.Vector3(HABITAT_POS.x, groundAt(HABITAT_POS), HABITAT_POS.z), halfX: 4.6, halfZ: 3, top: 5.3, door: Math.PI / 2 },
      haulRoute: [[-40.5, 3.9], [-36, 4.4], [-31, HAUL_LANE], [-26.5, 5.2], [-21, 8.6], [-14.5, 12]],
      sampleHeight: this.sampleTriangles
    });
    this.group.add(this.siteWorks.group);

    this.equipment = [this.excavator, this.hauler, this.cryoAsset, this.powerAsset, this.landingAsset, this.habitatAsset];

    /* 9. power lines station → process → cryo */
    this.lines.push(
      hardware.feeder([
        [STATION_POS.x + 5.2, STATION_POS.z + 5.7], [-24.8, -13.6], [-21.4, -8.2], [REACTOR_POS.x - 1.4, -4.25]
      ], SCENE_COLORS.melt),
      hardware.feeder([
        this.process.gridTap, [-12.8, -4.5], [-7.3, -14.5], [TANKS_POS.x - 6.35, TANKS_POS.z]
      ], SCENE_COLORS.melt)
    );
    this.lines.push(...this.process.feeders());
    this.hardware = hardware.mesh();
    this.group.add(this.hardware);
    for (const line of this.lines) {
      this.group.add(line);
    }

    this.dust = new DustBurst(Math.max(14, Math.round(quality.effectCap * 0.28)), false);
    this.group.add(this.dust);
  }

  apply(result: SimResult, params: SimParams, tweens: TweenManager, reduced: boolean): void {
    const ms = reduced ? 0 : 300;

    tweens.add(
      "eq.loop",
      this.loopPeriod,
      excavatorLoopPeriodS(result.production.regolithKgPerDay),
      ms,
      (v) => {
        this.loopPeriod = v;
      }
    );

    tweens.add("eq.glow", this.glow, gridGlowIntensity(result.energy.gridPowerW), ms, (v) => {
      this.glow = v;
    });
    this.process.apply(result, params, tweens, ms);
    this.crew.setCount(surfaceCrewCount(result), campModuleCount(result) > 0);
    tweens.add(
      "eq.pad",
      this.padTiles.count,
      Math.round(padTileFraction(result.construction.padsPerYear) * PAD_TILES),
      ms,
      (v) => {
        this.padTiles.count = Math.round(v);
      }
    );

    this.landerVisible = isLanderPresent(result.logistics.nMissions);
    const visibleFlags = missionFlagCount(result.logistics.nMissions);
    this.flags.count = visibleFlags * (this.flags.instanceMatrix.count / MISSION_FLAG_CAP);

    this.currentTankCount = tankCount(params, result);
    this.currentTankFill = tankFillFraction(result);
    this.currentWispRate = boiloffWispRate(result.cryo.boiloffKgPerDay);
    this.cryoVapor.setState(this.currentTankCount, this.currentWispRate);

    // Generated solar/nuclear branches share the authored switchgear deck.
    const arch = result.power.architecture;
    const previousArchitecture = this.architecture;
    const berm = reactorBermHeight(params, result);
    this.reactorBerm.mesh.visible = berm > 0;
    if (berm > 0) this.reactorBerm.setHeight(berm);
    const rise = reactorRiseHeight(params, result);
    this.reactorRise.mesh.visible = rise > 0;
    if (rise > 0) this.reactorRise.setHeight(rise);
    this.reactorRow.setPlan(result);
    this.siteWorks.apply({
      zones: landingZoneCount(result),
      bermHeight: landingBermHeight(params),
      cover: habitatCoverThickness(params),
      pads: landingPadCount(result),
      padMethod: params.padMethod,
      road: result.sitePrep.roadKm > 0
    });
    this.architecture = arch;
    const nuclear = this.powerAsset.node("Power_NuclearRoot");
    const solar = this.powerAsset.node("Power_SolarRoot");
    if (nuclear !== null && solar !== null) {
      if (arch !== previousArchitecture) {
        const inGroup = arch === "nuclear" ? nuclear : solar;
        const outGroup = arch === "nuclear" ? solar : nuclear;
        crossfade(tweens, "eq.arch", outGroup, inGroup, reduced || previousArchitecture === null ? 0 : 600);
      } else {
        nuclear.visible = arch === "nuclear";
        solar.visible = arch === "solar";
      }
    }
    this.currentRadiatorScale = reactorRadiatorScale(result);
    const panelInstances = solarPanelCount(result.power.solarArrayM2, this.panelCap);
    this.currentPanelRacks = panelRackCount(panelInstances, this.panelCap);

    this.currentShieldSections = shieldSectionCount(result.construction.shieldDesignM);
    this.applyEquipmentVisualState(arch === previousArchitecture || nuclear === null || solar === null);

    const lineOpacity = powerLineOpacity(result.energy.gridPowerW);
    for (const line of this.lines) {
      const mat = line.material as THREE.MeshBasicMaterial;
      tweens.add(`eq.line.${line.id}`, mat.opacity, lineOpacity, ms, (v) => {
        mat.opacity = v;
      });
    }
  }

  applyTime(point: TimeseriesPoint, params: SimParams, result: SimResult, cycleHours: number): void {
    const fill = reserveFillFraction(
      point.tankFillKg,
      params.reserveDays,
      result.production.targetKgPerDay
    );
    this.currentTankFill = fill;
    this.currentWispRate = boiloffWispRate(point.boiloffKgPerDay);
    this.cryoVapor.setState(this.currentTankCount, this.currentWispRate);
    this.glow = gridGlowIntensity(point.loadW);
    this.process.applyLoad(result, params, this.glow);

    const lineOpacity = powerLineOpacity(point.loadW);
    for (const line of this.lines) {
      (line.material as THREE.MeshBasicMaterial).opacity = lineOpacity;
    }

    const phase = ((point.tHours / Math.max(1, cycleHours)) % 1 + 1) % 1;
    this.solarPhase = phase;
    this.solarDaylight = point.daylight;
    this.applyEquipmentVisualState();
  }

  tick(dt: number, t: number, reduced: boolean): boolean {
    let active = false;
    if (!reduced) {
      // excavator closed loop in the trench
      const a = ((t % this.loopPeriod) / this.loopPeriod) * Math.PI * 2;
      this.positionExcavator(a);
      const pass = Math.floor(t / this.loopPeriod);
      const digging = a < 0.18 && pass !== this.digPass;
      this.aimBucket(Math.max(0, Math.cos(a)), t, digging);
      if (digging) this.digPass = pass;

      // hauler shuttle trench → reactor with end pauses
      const cycle = Math.max(10, this.loopPeriod * 0.5);
      const u = (t % cycle) / cycle;
      const PAUSE = 0.12;
      let s: number;
      if (u < PAUSE) {
        s = 0;
        this.departed = false;
      } else if (u < 0.5) {
        s = (u - PAUSE) / (0.5 - PAUSE);
        if (!this.departed) {
          this.departed = true;
          this.dust.emit(this.hauler.group.localToWorld(new THREE.Vector3(-1.55, 0.25, 0)));
        }
      } else if (u < 0.5 + PAUSE) {
        s = 1;
      } else {
        s = 1 - (u - 0.5 - PAUSE) / (0.5 - PAUSE);
      }
      this.positionHauler(s);
      const loadFill =
        u < PAUSE ? u / PAUSE : u < 0.5 ? 1 : u < 0.5 + PAUSE ? 1 - (u - 0.5) / PAUSE : 0;
      this.haulerLoad.visible = loadFill > 0.04;
      this.haulerLoad.scale.set(1, Math.max(0.08, loadFill), 1);
      const bed = this.hauler.node("Hauler_BedPivot");
      if (bed !== null) {
        const dump = u >= 0.5 && u < 0.5 + PAUSE ? Math.sin(((u - 0.5) / PAUSE) * Math.PI) : 0;
        bed.rotation.z = -dump * 0.48;
      }

      const ramp = this.landingAsset.node("Landing_RampPivot");
      if (ramp !== null) {
        ramp.rotation.z = -0.08 + Math.sin(t * 0.22) * 0.025;
      }

      this.process.tick(t, false);
      this.updateLanderEvent(t);
      this.crew.tick(t);
      active = true;
    } else {
      this.process.tick(t, true);
      this.landerPlume.visible = false;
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
    const yaw = -Math.atan2(TRENCH_RZ * Math.cos(a), -TRENCH_RX * Math.sin(a));
    placeChassis(this.excavator.group, this.sampleTriangles,
      TRENCH_CENTER.x + TRENCH_RX * Math.cos(a), TRENCH_CENTER.z + TRENCH_RZ * Math.sin(a),
      yaw, 1.35, 1.15, 0.045);
  }

  private aimBucket(stroke: number, t: number, emit: boolean): void {
    const boom = this.excavator.node("Excavator_BoomPivot");
    const bucket = this.excavator.node("Excavator_BucketPivot");
    if (!boom || !bucket) return;
    // Surface-relative stroke. Correct the boom for the height under the
    // bucket, several metres ahead of the chassis on the uneven trench rim.
    bucket.rotation.z = 0.1 + stroke * 0.16;
    boom.rotation.z = 0;
    const tip = new THREE.Vector3();
    for (let i = 0; i < 2; i++) {
      bucket.localToWorld(tip.set(1.12, -1.76, 0));
      const target = this.sampleTriangles(tip.x, tip.z) + 0.43 - 0.48 * stroke + 0.02 * Math.sin(t * 4.5);
      boom.rotation.z = THREE.MathUtils.clamp(boom.rotation.z + (target - tip.y) / 3.12, -0.44, 0.58);
    }
    if (emit) this.dust.emit(bucket.localToWorld(tip.set(1.12, -1.61, 0)));
  }

  private positionHauler(s: number): void {
    // Reverse along the same lane on the empty leg instead of snapping 180°.
    placeChassis(this.hauler.group, this.sampleTriangles,
      THREE.MathUtils.lerp(HAUL_PICKUP, HAUL_DROPOFF, s), HAUL_LANE, 0, 1.55, 1.18, 0.045);
  }

  private bindLoadedEquipment(): void {
    this.aimBucket(1, 0, false);
    const loadAnchor = this.hauler?.node("Hauler_LoadAnchor");
    if (loadAnchor !== null && loadAnchor !== undefined && this.haulerLoad.parent !== loadAnchor) {
      loadAnchor.add(this.haulerLoad);
    }
    const lander = this.landingAsset?.node("Landing_Lander");
    if (lander !== null && lander !== undefined && this.landerPlume.parent !== lander) {
      lander.add(this.landerPlume);
    }
    this.applyEquipmentVisualState(true);
  }

  /** Whether the hub's own tracking racks stand for the arrays; a site that draws its own hides them. */
  protected racksShown(): boolean {
    return true;
  }

  private applyEquipmentVisualState(applyArchitecture = true): void {
    if (this.cryoAsset !== undefined) {
      for (let i = 1; i <= 8; i++) {
        const suffix = String(i).padStart(2, "0");
        const tank = this.cryoAsset.node(`Cryo_Tank_${suffix}`);
        if (tank !== null) {
          tank.visible = i <= this.currentTankCount;
        }
        const fill = this.cryoAsset.node(`Cryo_FillColumn_${suffix}`);
        if (fill !== null) {
          fill.scale.y = 0.12 + this.currentTankFill * 0.88;
        }
      }
      for (const material of this.cryoAsset.materials("CRYO_StatusLight")) {
        material.emissiveIntensity = 0.8 + this.currentTankFill * 2.2;
      }
    }

    if (this.powerAsset !== undefined) {
      const nuclear = this.powerAsset.node("Power_NuclearRoot");
      const solar = this.powerAsset.node("Power_SolarRoot");
      if (applyArchitecture && this.architecture !== null) {
        if (nuclear !== null) {
          nuclear.visible = this.architecture === "nuclear";
        }
        if (solar !== null) {
          solar.visible = this.architecture === "solar";
        }
      }
      const radiators = this.powerAsset.node("Power_RadiatorRoot");
      if (radiators !== null) {
        radiators.scale.x = this.currentRadiatorScale;
      }
      for (let i = 1; i <= 12; i++) {
        const suffix = String(i).padStart(2, "0");
        const rack = this.powerAsset.node(`Power_SolarRack_${suffix}`);
        if (rack !== null) {
          rack.visible = this.racksShown() && i <= this.currentPanelRacks;
        }
        const tracker = this.powerAsset.node(`Power_SolarTracker_${suffix}`);
        if (tracker !== null) {
          tracker.rotation.z = this.solarDaylight ? -0.22 + Math.sin(this.solarPhase * Math.PI * 2) * 0.42 : 0;
        }
      }
      for (const material of this.powerAsset.materials("POWER_Photovoltaic")) {
        material.transparent = !this.solarDaylight;
        material.opacity = this.solarDaylight ? 1 : 0.42;
      }
      for (const material of this.powerAsset.materials("POWER_StatusLight")) {
        material.emissiveIntensity = 1.1 + this.glow * 1.4;
      }
    }

    if (this.habitatAsset !== undefined) {
      for (let i = 1; i <= 6; i++) {
        const shield = this.habitatAsset.node(`Habitat_Shield_${String(i).padStart(2, "0")}`);
        if (shield !== null) {
          shield.visible = i <= this.currentShieldSections;
        }
      }
    }

    const lander = this.landingAsset?.node("Landing_Lander");
    if (lander !== null && lander !== undefined) {
      lander.visible = this.landerVisible;
    }
    for (const material of this.landingAsset?.materials("LAND_StatusLight") ?? []) {
      material.emissiveIntensity = this.landerVisible ? 2.6 : 0.45;
    }
    this.process?.glow(this.glow);
  }

  private updateLanderEvent(t: number): void {
    const lander = this.landingAsset.node("Landing_Lander");
    if (lander === null || !this.landerVisible) {
      this.landerPlume.visible = false;
      return;
    }
    const u = (t % 32) / 32;
    let altitude = 0;
    let plume = 0;
    if (u < 0.18) {
      const q = 1 - u / 0.18;
      altitude = 14 * q * q;
      plume = Math.sin((u / 0.18) * Math.PI);
    } else if (u > 0.86) {
      const q = (u - 0.86) / 0.14;
      altitude = 14 * q * q;
      plume = Math.sin(q * Math.PI);
    }
    lander.position.y = altitude;
    this.landerPlume.visible = plume > 0.03;
    this.landerPlumeMat.opacity = plume * 0.58;
    this.landerPlume.scale.setScalar(0.75 + plume * 0.85);
  }

  async loadCrew(): Promise<void> {
    const pad = this.landingAsset.node("Landing_Lander");
    const lander = this.detailLevel === 0 || pad === null ? null : loadCrewModel(this.landerModel);
    await Promise.all([this.crew.load(this.detailLevel), this.reactorRow.load(), lander?.then((model) => {
      if (model === null || pad === null) return;
      if (this.disposed) return disposeModel(model);
      // It takes the plain lander's place on the same node, which flies it and shows it.
      for (const part of pad.children) part.visible = part === this.landerPlume;
      model.position.y = PAD_TOP - new THREE.Box3().setFromObject(model).min.y;
      pad.add(model);
      this.lander = model;
    })]);
  }

  dispose(): void {
    this.disposed = true;
    this.crew.dispose();
    this.reactorRow.dispose();
    if (this.lander !== null) disposeModel(this.lander);
    this.process.dispose();
    for (const asset of this.equipment) {
      asset.dispose();
    }
    this.hardware.dispose();
    this.flags.dispose();
    this.padTiles.dispose();
    disposeObject(this.group);
  }
}

/** 600ms station crossfade (§3.4 power.architecture mapping) */
function crossfade(
  tweens: TweenManager,
  key: string,
  outGroup: THREE.Object3D,
  inGroup: THREE.Object3D,
  ms: number
): void {
  const outMats = materialsOf(outGroup);
  const inMats = materialsOf(inGroup);
  inGroup.visible = true;
  if (ms <= 0) {
    outGroup.visible = false;
    for (const m of inMats) {
      m.opacity = 1;
      m.transparent = false;
    }
    return;
  }
  for (const m of [...outMats, ...inMats]) {
    m.transparent = true;
  }
  tweens.add(
    key,
    0,
    1,
    ms,
    (v) => {
      for (const m of outMats) {
        m.opacity = 1 - v;
      }
      for (const m of inMats) {
        m.opacity = v;
      }
    },
    () => {
      outGroup.visible = false;
      for (const m of inMats) {
        m.opacity = 1;
        m.transparent = false;
      }
    }
  );
}
