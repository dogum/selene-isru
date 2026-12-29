import { craterCabled, plantOnRidge, reactorFleet } from "@selene-isru/engine";
import type { SimParams, SimResult } from "@selene-isru/engine";

export type SiteMode = SimParams["site"];

/**
 * §3.4 — the SimResult → scene-parameter contract, centralized. Every mapping
 * clamps and log/sqrt-scales so extreme slider values stay composed. The
 * diorama classes consume these values; no magic numbers live in scene code.
 */

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

/** normalized log position of v within [lo, hi] */
export function logNorm(v: number, lo: number, hi: number): number {
  if (!(v > 0)) {
    return 0;
  }
  return clamp01((Math.log10(v) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)));
}

/** excavator loop period [s]: lerp 60s→8s over [1e3, 1e5] kg/day, log scale */
export function excavatorLoopPeriodS(regolithKgPerDay: number): number {
  return 60 - 52 * logNorm(regolithKgPerDay, 1e3, 1e5);
}

/** reactor emissive intensity / power-line strength: log-normalized [1e4, 1e7] W → [0.2, 2.0] */
export function gridGlowIntensity(gridPowerW: number): number {
  return 0.2 + 1.8 * logNorm(gridPowerW, 1e4, 1e7);
}

/** power line opacity from the same normalization, kept subtle */
export function powerLineOpacity(gridPowerW: number): number {
  return 0.15 + 0.65 * logNorm(gridPowerW, 1e4, 1e7);
}

export const PANEL_M2_PER_INSTANCE = 20;
export const PANEL_INSTANCE_CAP = 400;

/** solar panel field: 1 instance ≈ 20 m², cap 400 */
export function solarPanelCount(solarArrayM2: number, cap = PANEL_INSTANCE_CAP): number {
  return clamp(Math.round(solarArrayM2 / PANEL_M2_PER_INSTANCE), 0, cap);
}

// v0.19: the default fission radiator runs at 400 K (Mason 2006's Brayton) and
// spans about 3,100 m^2 at 1 t/day; this reference keeps it near its old ×1.8.
const RADIATOR_REF_M2 = 1000;

/** radiator wing x-scale: sqrt-area, clamp ×0.4–×3 */
export function radiatorWingScale(radiatorM2: number): number {
  return clamp(Math.sqrt(Math.max(0, radiatorM2) / RADIATOR_REF_M2), 0.4, 3);
}

/** boil-off wisp emission rate [particles/s-ish opacity drive]: linear, capped */
export function boiloffWispRate(boiloffKgPerDay: number): number {
  return clamp01(boiloffKgPerDay / 50);
}

/** pad tile completion fraction: progress of one pad over a representative year */
export function padTileFraction(padsPerYear: number): number {
  return clamp01(padsPerYear);
}

/** habitat shell thickness [m], 0.5 m quantized */
export function habitatShellSteps(shieldDesignM: number): number {
  return clamp(Math.round(shieldDesignM / 0.5), 1, 42);
}

/** beamed power: visible >0; world radius ∝ log power */
/** flags planted, one per mission, up to the drawable cap */
export const MISSION_FLAG_CAP = 12;
export function missionFlagCount(nMissions: number, cap = MISSION_FLAG_CAP): number {
  return Math.min(cap, Math.max(0, nMissions));
}

/** the lander sits on the pad once at least one mission has flown */
export function isLanderPresent(nMissions: number): boolean {
  return nMissions >= 1;
}

/** solar racks drawn for a panel-instance count, 1–12 */
export const PANEL_RACK_MAX = 12;
export function panelRackCount(panelInstances: number, panelCap: number): number {
  return clamp(
    Math.ceil(panelInstances / Math.max(1, panelCap / PANEL_RACK_MAX)),
    1,
    PANEL_RACK_MAX
  );
}

/** MRE reactor visible activity from cell current: 0 A → 0.08, 750 kA → 1.0 */
export const REACTOR_FULL_CURRENT_A = 750_000;
export function reactorActivity(currentA: number): number {
  return clamp(currentA / REACTOR_FULL_CURRENT_A, 0.08, 1);
}

/**
 * Ilmenite reactor activity from its heater power: the feed heat, reduction
 * heat, and losses. Full at 520 kW, which matches the MRE scale per kg of
 * oxygen at the defaults (750 kA and 520 kW both near 3.9 t/day).
 */
export const ILMENITE_REACTOR_FULL_HEAT_W = 520_000;
export function ilmeniteReactorHeatW(result: Pick<SimResult, "ilmenite" | "production">): number {
  if (result.ilmenite === null) return 0;
  const { secSensible_JPerKg, secReaction_JPerKg, secReactorLoss_JPerKg } = result.ilmenite;
  return ((secSensible_JPerKg + secReaction_JPerKg + secReactorLoss_JPerKg) * result.production.targetKgPerDay) / 86_400;
}

/** Visible reactor activity for whichever equatorial process runs. */
export function processReactorActivity(result: Pick<SimResult, "ilmenite" | "production" | "electrolysis">): number {
  return result.ilmenite === null
    ? reactorActivity(result.electrolysis.currentA)
    : clamp(ilmeniteReactorHeatW(result) / ILMENITE_REACTOR_FULL_HEAT_W, 0.08, 1);
}

/** melt thermal load from target melt temperature, normalized over 1700–2650 K, so the default 2200 K melt glows mid-scale */
export const MELT_LOAD_FLOOR_K = 1_700;
export const MELT_LOAD_SPAN_K = 950;
export function meltThermalLoad(TmeltK: number): number {
  return clamp01((TmeltK - MELT_LOAD_FLOOR_K) / MELT_LOAD_SPAN_K);
}

/** glow of the reduction bed from its temperature, over the input's 1073–1373 K range */
export function bedThermalLoad(TreactorK: number): number {
  return clamp01((TreactorK - 1_073) / 300);
}

/** Water electrolyzer stacks the ilmenite plant has room for. */
export const ELECTROLYZER_STACK_CAP = 6;

/** Stacks drawn for the water split [count]: log-scaled over 100 kg to 10 t a day, so a pilot plant and a large one both read. */
export function electrolyzerStackCount(waterKgPerDay: number): number {
  return waterKgPerDay > 0 ? 1 + Math.round((ELECTROLYZER_STACK_CAP - 1) * logNorm(waterKgPerDay, 100, 10_000)) : 0;
}

/** Share of a conveyor's drawn load that moves on it [0–1]: log-scaled over 100 kg to 1,000 t a day. */
export function beltLoadFraction(kgPerDay: number): number {
  return kgPerDay > 0 ? 0.15 + 0.85 * logNorm(kgPerDay, 100, 1e6) : 0;
}

/** Slope a dumped regolith heap rests at [rise/run]; about 33 degrees. */
export const HEAP_SLOPE = 0.65;
/** Tallest tailings heap the yard has room for [scene m]. */
export const TAILINGS_HEAP_CAP_M = 4.6;

/** Crest height of a cone holding one day's tailings at the soil's own density [scene m], up to the yard's room. */
export function tailingsHeapHeight(result: Pick<SimResult, "ilmenite">, params: Pick<SimParams, "rhoReg">): number {
  const volumeM3 = (result.ilmenite?.tailingsKgPerDay ?? 0) / params.rhoReg;
  return Math.min(TAILINGS_HEAP_CAP_M, Math.cbrt((3 * volumeM3 * HEAP_SLOPE ** 2) / Math.PI));
}

/** habitat shield sections drawn, from the shell step count: 1–6 */
export const SHIELD_STEPS_PER_SECTION = 7;
export function shieldSectionCount(shieldDesignM: number): number {
  return clamp(Math.ceil(habitatShellSteps(shieldDesignM) / SHIELD_STEPS_PER_SECTION), 1, 6);
}

/** power-line glow, boosted above the shared line opacity and capped */
export function gridGlowFromPower(powerW: number): number {
  return Math.min(2.8, 0.6 + powerLineOpacity(powerW) * 2.5);
}

/** instantaneous load relative to the sized grid, capped at 1.4× */
export function loadScale(loadW: number, gridPowerW: number): number {
  return gridPowerW > 0 ? Math.min(1.4, loadW / gridPowerW) : 1;
}

/** polar receiver glow: dark floor when unlit, else scaled by delivered fraction */
export const RECEIVER_GLOW_DARK = 0.16;
export function receiverGlow(deliveredFraction: number, scale: number): number {
  return RECEIVER_GLOW_DARK + deliveredFraction * 0.94 * scale;
}

/** illumination floor at which the solar field reads as lit */
export const DAYLIGHT_ILLUMINATION_FLOOR = 0.05;
export function isDaylight(illumination: number): boolean {
  return illumination > DAYLIGHT_ILLUMINATION_FLOOR;
}

/** cryo tank fill against the sized reserve [0,1] */
export function reserveFillFraction(
  tankFillKg: number,
  reserveDays: number,
  targetKgPerDay: number
): number {
  const reserveKg = Math.max(1, reserveDays * targetKgPerDay);
  return clamp01(tankFillKg / reserveKg);
}

export function beamRadius(beamedFloorPowerW: number | null): number {
  if (beamedFloorPowerW === null || beamedFloorPowerW <= 0) {
    return 0;
  }
  return 0.4 + 2.2 * logNorm(beamedFloorPowerW, 1e2, 1e6);
}

/** What the polar scene has to build: the crater plant on beams or a cable, or a ridge plant and its mine's supply. */
export type PolarScene = "crater" | "crater-cable" | "ridge-cable" | "ridge-beam" | "ridge-reactor";

export function polarScene(params: Pick<SimParams, "site" | "polarLayout" | "minePower" | "craterSupply">): PolarScene {
  return plantOnRidge(params) ? `ridge-${params.minePower}` : craterCabled(params) ? "crater-cable" : "crater";
}

/** What a soil plant's scene has to build: the molten regolith reactor and its casting yard, or the ilmenite plant. */
export type SoilScene = "mre" | "ilmenite";

export function soilScene(params: Pick<SimParams, "site" | "equatorialProcess">): SoilScene {
  return params.site === "equatorial" && params.equatorialProcess === "ilmenite" ? "ilmenite" : "mre";
}

export type ScenePlan = PolarScene | SoilScene;

/** Which of its scenes a site has to build for a case; changing it rebuilds the scene. */
export function scenePlan(params: Pick<SimParams, "site" | "equatorialProcess" | "polarLayout" | "minePower" | "craterSupply">): ScenePlan {
  return params.site === "polar" ? polarScene(params) : soilScene(params);
}

/** Laser power collected on the crater floor [W]: the whole plant's, or a ridge plant's mine; null without a beam. */
export function floorBeamW(result: SimResult): number | null {
  if (result.ridgePlant === null) return result.power.beamedFloorPowerW;
  return result.ridgePlant.linkBeams > 0 ? result.ridgePlant.minePowerW : null;
}

/** Water tankers a scene has room for. */
export const TANKER_CAP = 4;

/** A tanker's round trip in units of one drive. */
export interface TankerSchedule {
  count: number;
  /** stops in units of one drive */
  mineStop: number;
  ridgeStop: number;
  /** seconds the scene takes for one drive */
  driveS: number;
}

/**
 * Tankers and stops for the scene. Real stops run from hours to weeks against
 * a drive of a few hours, so they are held between half a drive and one and a
 * half; otherwise small plants would show parked tankers all day.
 */
export function tankerSchedule(result: SimResult): TankerSchedule | null {
  const plant = result.ridgePlant;
  if (plant === null) return null;
  const stop = (hours: number): number => clamp(hours / plant.driveHours, 0.5, 1.5);
  const ridgeHours = plant.cycleHours - 2 * plant.driveHours;
  return {
    count: Math.min(TANKER_CAP, plant.tankerCount),
    mineStop: stop(24 / plant.tripsPerDay),
    ridgeStop: stop(Math.max(0, ridgeHours - 24 / plant.tripsPerDay)),
    driveS: 34
  };
}

/** Where tanker `index` is at scene time `t` [s]: 0 at the mine, 1 on the ridge. */
export function tankerPlace(schedule: TankerSchedule, index: number, t: number): { along: number; uphill: boolean } {
  const period = schedule.mineStop + schedule.ridgeStop + 2;
  // The first tanker starts two thirds of the way up; the rest are spread over the round trip.
  const phase = (t / schedule.driveS + schedule.mineStop + 0.66 + (index * period) / schedule.count) % period;
  const ease = (u: number): number => u * u * (3 - 2 * u);
  if (phase < schedule.mineStop) return { along: 0, uphill: true };
  if (phase < schedule.mineStop + 1) return { along: ease(phase - schedule.mineStop), uphill: true };
  if (phase < schedule.mineStop + 1 + schedule.ridgeStop) return { along: 1, uphill: false };
  return { along: 1 - ease(phase - schedule.mineStop - 1 - schedule.ridgeStop), uphill: false };
}

export const BRICK_TONNES_EACH = 18;
export const BRICK_CAP_DESKTOP = 360;

/** casting-yard brick count for a representative year of slag output */
export function brickCount(slagPerYearT: number, cap = BRICK_CAP_DESKTOP): number {
  return clamp(Math.round(slagPerYearT / BRICK_TONNES_EACH), 0, cap);
}

export const METAL_BILLET_CAP = 60;

/** Billets stacked by the process yard: one for each tonne of metal the site uses in a year. */
export function metalBilletCount(result: SimResult): number {
  const tonnes = result.metal.usedKgPerYear / 1000;
  return tonnes > 0 ? clamp(Math.round(tonnes), 1, METAL_BILLET_CAP) : 0;
}

export const TANK_VOLUME_M3 = 120;
export const TANK_CAP = 8;

/** cryo farm: N spheres = ceil(reserve volume / fixed tank size), capped */
export function tankCount(params: SimParams, result?: SimResult): number {
  const reserveVolumeM3 = result?.cryo.totalReserveVolumeM3 ?? (params.reserveDays * params.targetKgPerDay) / params.rhoCryo;
  return clamp(Math.ceil(reserveVolumeM3 / TANK_VOLUME_M3), 1, TANK_CAP);
}

/** interior fill fraction — boil-off visibly drains the reserve */
export function tankFillFraction(result: SimResult): number {
  const target = result.production.targetKgPerDay;
  if (target <= 0) {
    return 0;
  }
  return clamp01(1 - result.cryo.boiloffKgPerDay / target);
}

/** sublimation tent interior glow ∝ secSub throughput */
export function tentGlowIntensity(secSub_JPerKg: number | null): number {
  if (secSub_JPerKg === null) {
    return 0.2;
  }
  return 0.25 + 1.4 * logNorm(secSub_JPerKg, 1e5, 5e7);
}

/* ---------------- quality (§2.1 mobile performance) ---------------- */

export type GraphicsTier = "low" | "medium" | "high" | "ultra";

export interface QualityProfile {
  tier: GraphicsTier;
  dprCap: number;
  shadowMapSize: number;
  starCount: number;
  brickCap: number;
  panelCap: number;
  /** seeded boulder/rock scatter budget across the active site */
  rockCap: number;
  /** procedural hardware detail budget across the active site */
  greebleCap: number;
  /** particle/effect detail budget for dust, beam motes, and shimmer */
  effectCap: number;
  /** coarse detail scalar for helper geometry and terrain overlays */
  detailLevel: 0 | 1 | 2 | 3;
  /** terrain plane subdivisions per side */
  terrainSegments: number;
  /** segment multiplier for curved hero primitives */
  meshDetail: number;
  /** maximum custom-site assets that receive a detailed GLB model */
  customModelCap: number;
  /** screen-space ambient occlusion pass */
  ao: boolean;
  /** bloom pass enabled at this tier */
  bloom: boolean;
  bloomStrength: number;
}

export function qualityProfile(mobile: boolean, tier: GraphicsTier = mobile ? "medium" : "high"): QualityProfile {
  const profiles: Record<GraphicsTier, QualityProfile> = {
    low: {
      tier: "low",
      dprCap: mobile ? 1.35 : 1.5,
      shadowMapSize: 1024,
      starCount: 1200,
      brickCap: 120,
      panelCap: 160,
      rockCap: 84,
      greebleCap: 48,
      effectCap: 48,
      detailLevel: 0,
      terrainSegments: 120,
      meshDetail: 1,
      customModelCap: mobile ? 18 : 36,
      ao: false,
      bloom: true,
      bloomStrength: 0.28
    },
    medium: {
      tier: "medium",
      dprCap: mobile ? 1.75 : 1.75,
      shadowMapSize: mobile ? 1536 : 2048,
      starCount: mobile ? 1800 : 2400,
      brickCap: mobile ? 180 : 260,
      panelCap: mobile ? 200 : 300,
      rockCap: mobile ? 110 : 148,
      greebleCap: mobile ? 68 : 92,
      effectCap: mobile ? 72 : 96,
      detailLevel: 1,
      terrainSegments: mobile ? 160 : 200,
      meshDetail: 1,
      customModelCap: mobile ? 24 : 54,
      ao: !mobile,
      bloom: true,
      bloomStrength: mobile ? 0.35 : 0.46
    },
    high: {
      tier: "high",
      dprCap: mobile ? 2 : 2,
      shadowMapSize: mobile ? 2048 : 4096,
      starCount: mobile ? 2200 : 3200,
      brickCap: mobile ? 220 : BRICK_CAP_DESKTOP,
      panelCap: mobile ? 240 : PANEL_INSTANCE_CAP,
      rockCap: mobile ? 140 : 210,
      greebleCap: mobile ? 92 : 148,
      effectCap: mobile ? 96 : 140,
      detailLevel: mobile ? 1 : 2,
      terrainSegments: mobile ? 180 : 256,
      meshDetail: mobile ? 1 : 2,
      customModelCap: mobile ? 28 : 72,
      ao: !mobile,
      bloom: true,
      bloomStrength: mobile ? 0.4 : 0.58
    },
    ultra: {
      tier: "ultra",
      dprCap: mobile ? 2.25 : 2.5,
      shadowMapSize: mobile ? 2048 : 4096,
      starCount: mobile ? 2600 : 4200,
      brickCap: mobile ? 260 : BRICK_CAP_DESKTOP,
      panelCap: mobile ? 280 : PANEL_INSTANCE_CAP,
      rockCap: mobile ? 164 : 280,
      greebleCap: mobile ? 112 : 210,
      effectCap: mobile ? 120 : 190,
      detailLevel: mobile ? 2 : 3,
      terrainSegments: mobile ? 200 : 300,
      meshDetail: 2,
      customModelCap: mobile ? 32 : 96,
      ao: !mobile,
      bloom: true,
      bloomStrength: mobile ? 0.46 : 0.64
    }
  };
  return profiles[tier];
}

/* ---------------- camera poses (§3.5 bookmarks) ---------------- */

export interface CameraPose {
  position: readonly [number, number, number];
  target: readonly [number, number, number];
}

const SOIL_PLANT_POSES: Record<string, CameraPose> = {
  overview: { position: [55, 23, 76], target: [1, 5, -3] },
  excavator: { position: [-60, 7, 20], target: [-45, 0, 0] },
  hauler: { position: [-19, 6, 20], target: [-32, 1, 2] },
  reactor: { position: [-37, 11, 26], target: [-20, 2.7, 0] },
  castingYard: { position: [3, 10, 28], target: [-5, 1, 14] },
  pad: { position: [42, 13, -5], target: [30, 1, -18] },
  tanks: { position: [14, 9, -3], target: [5, 2, -16] },
  station: { position: [-42, 13, -9], target: [-30, 4, -22] },
  habitat: { position: [27, 10, 29], target: [18, 2, 16] }
};

export const CAMERA_POSES: Record<SiteMode, Record<string, CameraPose>> = {
  equatorial: SOIL_PLANT_POSES,
  ridge: {
    ...SOIL_PLANT_POSES,
    overview: { position: [66, 25, 62], target: [3, 4, -6] },
    habitat: { position: [46, 12, 44], target: [25, 2.5, 18] }
  },
  polar: {
    overview: { position: [24, 33, 62], target: [1, 3.5, -14] },
    towers: { position: [22, 26, -24], target: [0, 16, -56] },
    beam: { position: [28, 8, -16], target: [0, -6, -14] },
    receiver: { position: [14, 0, 12], target: [0, -8, -6] },
    tents: { position: [16, 1, 15], target: [5, -8, 4.5] },
    excavator: { position: [-4.5, -1, 0], target: [-14.5, -9, -10] },
    tanks: { position: [32, 1, 15], target: [20, -8, 5] },
    station: { position: [33, 27, -31], target: [30, 18, -49] },
    habitat: { position: [-6, -2, 20], target: [-17, -8, 5] }
  }
};

/** A named mare site opens lower and looks higher, so the real hills around it stand in the picture. */
export function towardHills({ position: [x, y, z], target: [tx, ty, tz] }: CameraPose): CameraPose {
  return { position: [x, y * 0.62, z], target: [tx, ty + 7, tz] };
}

/** Views of the polar site when its plant stands on the western rim. */
const RIDGE_PLANT_POSES: Record<string, CameraPose> = {
  overview: { position: [47, 47, 55], target: [-11, 4.5, -16] },
  tanker: { position: [16, 14, 2], target: [0, 2, -40] },
  tanks: { position: [-24, 29, -8], target: [-49.5, 17, -28.5] },
  habitat: { position: [-36, 30, 20], target: [-57.5, 18, -2] },
  mineSupply: { position: [14, 0, 12], target: [0, -8, -6] }
};

/** Views of the ilmenite plant: separation stands on the reactor's bench, reduction on the yard's. */
const ILMENITE_POSES: Record<string, CameraPose> = {
  overview: { position: [11, 27, 70], target: [-4, 3, -3] },
  separator: { position: [-31, 12, 24], target: [-20, 3.2, 0] },
  reactor: { position: [7, 11, 33], target: [-5, 4, 14] },
  tailings: { position: [-34, 11, 34], target: [-20.5, 2, 13] },
  // Nothing is cast here: the construction group looks at where the solids go instead.
  castingYard: { position: [-34, 11, 34], target: [-20.5, 2, 13] }
};

/** The named views of a site, for the scene it is running. */
export function sitePoses(site: SiteMode, scene: ScenePlan = "crater"): Record<string, CameraPose> {
  if (site === "polar") return scene.startsWith("ridge") ? { ...CAMERA_POSES.polar, ...RIDGE_PLANT_POSES } : CAMERA_POSES.polar;
  return site === "equatorial" && scene === "ilmenite" ? { ...SOIL_PLANT_POSES, ...ILMENITE_POSES } : CAMERA_POSES[site];
}

/** Camp modules a Moon Base scene has room for. */
export const CAMP_MODULE_CAP = 5;

/** Crew modules beside the habitat: one per 10 kW, about two people on NASA CR-2020-220368's 5 kW each. */
export function campModuleCount(result: SimResult): number {
  const kw = result.energy.outpostPowerW / 1000;
  return kw > 0 ? clamp(Math.ceil(kw / 10), 1, CAMP_MODULE_CAP) : 0;
}

/** Crew drawn on the surface: a pair at any site, more at the Moon Base as its camp grows [count]. */
export const CREW_CAP = 4;
export function surfaceCrewCount(result: SimResult): number {
  return clamp(1 + campModuleCount(result), 2, CREW_CAP);
}

/** Vertical arrays along the ridge crest; NASA's vertical array designs make about 10 kW each. */
export const RIDGE_ARRAY_CAP = 12;

/** Arrays drawn for a solar Moon Base [count]; log-scaled, so a pilot plant and a full base both read. */
export function ridgeArrayCount(result: SimResult): number {
  if (result.power.architecture !== "solar") return 0;
  return clamp(Math.round(2 + 10 * logNorm(result.power.solarArrayM2, 30, 5_000)), 2, RIDGE_ARRAY_CAP);
}

/** True east at a named mare site, where its Sun rises, as a bearing from the scene's -z toward +x [deg]. */
const MARE_EAST_DEG = 45;

/**
 * Which way Earth hangs, as a scene vector. A pole keeps it on the horizon at
 * SCENE_EARTH_DEG; a named mare site has it where it really stands, nearly
 * overhead near the middle of the near side. The illustrated mare keeps it low,
 * in the picture.
 */
export function earthDirection(site: SiteMode, mare: { latitudeDeg: number; longitudeEDeg: number } | null): [number, number, number] {
  if (site !== "equatorial") return [-0.74, 0.155, -1];
  if (mare === null) return [-0.29, 0.122, -1];
  const lat = (mare.latitudeDeg * Math.PI) / 180, lon = (mare.longitudeEDeg * Math.PI) / 180;
  // Earth stands over 0, 0; its parts along the site's own east, north, and up.
  const east = -Math.sin(lon), north = -Math.sin(lat) * Math.cos(lon), up = Math.cos(lat) * Math.cos(lon);
  const turn = (MARE_EAST_DEG * Math.PI) / 180;
  // East points along (sin, -cos) of its bearing; north stands 90 degrees counter-clockwise of it.
  return [
    east * Math.sin(turn) - north * Math.cos(turn),
    up,
    -east * Math.cos(turn) - north * Math.sin(turn)
  ];
}

/** Where the sky draws Earth at the polar sites, as a bearing from the scene's -z toward +x [deg]. */
export const SCENE_EARTH_DEG = (Math.atan2(-0.74, 1) * 180) / Math.PI;

/**
 * The Sun's bearing through a cycle [rad]. A named ridge has the real one, which
 * its real skyline then blocks where it should. Elsewhere it is illustrative: at
 * the south pole the Sun circles to the left, and a hand-set ridge's cycle
 * starts with it off the overview camera's shoulder.
 */
export function sunAzimuthRad(phase: number, site: SiteMode, sunFromEarthDeg: number | null = null): number {
  if (sunFromEarthDeg !== null) return ((SCENE_EARTH_DEG + sunFromEarthDeg - 90) * Math.PI) / 180;
  return phase * Math.PI * (site === "equatorial" ? 2 : -2) + Math.PI * (site === "ridge" ? 0.4 : -0.25);
}

/**
 * The Sun's height above the ridge [rad]. The real Sun stays within about 1.5
 * degrees of the polar horizon; the scene lifts it so the plant reads.
 */
export function ridgeSunElevationRad(illumination: number): number {
  return ((-1 + 8 * clamp01(illumination)) * Math.PI) / 180;
}

/** Most prepared landing zones a scene has room for. */
export const LANDING_ZONE_CAP = 3;

/** Reusable pads drawn; they take the scene's spots before bare zones do. */
export function landingPadCount(result: SimResult): number {
  return Math.min(LANDING_ZONE_CAP, result.sitePrep.landingPads);
}

/** Bare prepared zones drawn in the spots the pads leave; the cap stands in for the rest. */
export function landingZoneCount(result: SimResult): number {
  return Math.min(LANDING_ZONE_CAP - landingPadCount(result), result.sitePrep.landingZones);
}

/** Landing berm crest height in scene units [scene m]. */
export function landingBermHeight(params: SimParams): number {
  return Math.min(3.4, Math.max(0.6, params.hLandingBermM * 0.75));
}

/** Regolith cover drawn over the habitat [scene m]; 0 leaves it bare. */
export function habitatCoverThickness(params: SimParams): number {
  return Math.min(2.4, params.tHabitatCoverM * 0.55);
}

/** Reactors drawn beside the first; the row stands in for a larger fleet. */
export const EXTRA_REACTOR_CAP = 3;
export function extraReactorCount(result: SimResult): number {
  return result.power.architecture === "nuclear" ? Math.min(EXTRA_REACTOR_CAP, Math.max(0, result.power.reactorsInstalled - 1)) : 0;
}

/** Whether the crater rim needs benches cut for more than one reactor; changing it rebuilds the polar scene. */
export function cutsRimBenches(params: SimParams): boolean {
  return params.site === "polar" && reactorFleet(params).installed > 1;
}

/** Radiator wings of one reactor: each carries its share of the fleet's area. */
export function reactorRadiatorScale(result: SimResult): number {
  return radiatorWingScale(result.power.radiatorM2 / Math.max(1, result.power.reactorsInstalled));
}

/** Berm crest height in scene units for a reactor inside one [scene m]; 0 hides it. */
export function reactorBermHeight(params: SimParams, result: SimResult): number {
  return result.power.architecture === "nuclear" && params.fissionSiting === "berm"
    ? Math.min(3.2, Math.max(0.9, params.hReactorBermM * 0.8))
    : 0;
}

/**
 * Crest height in scene units of the natural rise that hides a reactor sited behind terrain [scene m]; 0 hides it.
 * The polar reactor stands on the crater rim, which already hides it from the floor.
 */
export function reactorRiseHeight(params: SimParams, result: SimResult): number {
  return result.power.architecture === "nuclear" && params.fissionSiting === "terrain" && params.site !== "polar" ? 3.1 : 0;
}

const SOIL_PLANT_GROUPS: Record<string, string> = {
  mission: "overview",
  excavation: "excavator",
  "oxygen-process": "reactor",
  "extraction-mre": "reactor",
  cryo: "tanks",
  power: "station",
  logistics: "pad",
  "site-prep": "habitat",
  construction: "castingYard"
};

/** rail group id → camera pose key */
export const GROUP_CAMERA: Record<SiteMode, Record<string, string>> = {
  equatorial: SOIL_PLANT_GROUPS,
  ridge: SOIL_PLANT_GROUPS,
  polar: {
    mission: "overview",
    excavation: "excavator",
    "extraction-sub": "tents",
    layout: "overview",
    sabatier: "receiver",
    cryo: "tanks",
    power: "towers",
    logistics: "overview",
    "site-prep": "habitat"
  }
};

const SOIL_PLANT_MODULES: Record<string, string> = {
  excavation: "excavator",
  electrolysis: "reactor",
  ilmenite: "reactor",
  cryo: "tanks",
  power: "station",
  construction: "castingYard",
  sitePrep: "pad",
  logistics: "pad"
};

/** engine module name → diorama asset key (warning camera flights, §6) */
export const MODULE_ASSET: Record<SiteMode, Record<string, string>> = {
  equatorial: SOIL_PLANT_MODULES,
  ridge: SOIL_PLANT_MODULES,
  polar: {
    excavation: "excavator",
    thermal: "tents",
    sabatier: "receiver",
    cryo: "tanks",
    power: "towers",
    sitePrep: "habitat",
    logistics: "overview"
  }
};

/* ---------------- palette mirror (scene-side, hex of tokens.css) ------------- */

export const SCENE_COLORS = {
  space: 0x0b0e13,
  regolith: 0x8e8a84,
  regolithDark: 0x4d4a45,
  melt: 0xff7a1a,
  meltDeep: 0xc2410c,
  cryo: 0x6fd3f2,
  solar: 0xf5c84c,
  fission: 0xb48cf2,
  ok: 0x4ade80,
  caution: 0xf59e0b,
  alarm: 0xf0432e,
  earthshine: 0x3b5b8f,
  ground: 0x1a1611,
  metal: 0x3a3f49,
  metalDark: 0x23272f
} as const;

export function severityColor(severity: string): number {
  if (severity === "alarm") {
    return SCENE_COLORS.alarm;
  }
  if (severity === "caution") {
    return SCENE_COLORS.caution;
  }
  return SCENE_COLORS.cryo;
}
