import { PHYSICAL_CONSTANTS } from "../constants";
import type { SimParams } from "../types";
import { excavatorFleet, miningEnergy, wheelDustReachM } from "./fleet";
import { ilmeniteOverburdenPerKgO2, ilmeniteSoilPerKgO2, reducesIlmenite } from "./ilmenite";

export interface ExcavationOutput {
  cuttingForceN: number;
  mechPowerW: number;
  fleetMassKg: number;
  secExcavation_JPerKg: number;
  regolithPerKgProduct: number;
  /** [kg/kg product] feed plus overburden */
  soilMovedPerKgProduct: number;
  /** [kg/day] */
  soilMovedKgPerDay: number;
  /** [kg/day] */
  overburdenKgPerDay: number;
  /** [1] */
  excavatorCount: number;
  /** [1/day] */
  excavatorTripsPerDay: number;
  /** [kg/day] */
  excavatorKgPerDay: number;
  /** [kg/day] the mining fleet and any excavators landed for site works */
  groundworkKgPerDay: number;
  /** [day] */
  initialStripDays: number;
  /** [J/kg soil moved] */
  miningJPerKg: number;
  /** [J/kg soil moved] */
  driveJPerKg: number;
  /** [W] */
  surfaceDriveW: number;
  /** [m] */
  wheelDustReachM: number;
  /** [1] share of the target the same fleet reaches if the ice is one standard error under LCROSS's; null off the pole */
  leanIceOutputFraction: number | null;
}

/** Ice grade one standard error under LCROSS's measurement [kg/kg]. */
function leanIceFraction(): number {
  return PHYSICAL_CONSTANTS.chiIceLcross.value - PHYSICAL_CONSTANTS.chiIceLcrossSigma.value;
}

export function regolithPerKgProduct(params: SimParams, xO2Effective?: number): number {
  if (reducesIlmenite(params)) return ilmeniteSoilPerKgO2(params);
  if (params.site !== "polar") {
    return 1 / (xO2Effective ?? params.xO2 * params.fExtract);
  }
  // Only the captured share of the mobilized ice becomes product water.
  return 1 / (params.chiIce * params.etaIceCapture);
}

export function simulateExcavation(params: SimParams, xO2Effective?: number): ExcavationOutput {
  const gL = PHYSICAL_CONSTANTS.gL.value;
  const q = params.rhoReg * gL * params.zDepth;
  const cuttingForceN =
    (params.c * params.Nc +
      q * params.Nq +
      0.5 * params.rhoReg * gL * params.wBlade * params.dBlade * params.Ngamma) *
    params.wBlade *
    params.dBlade;
  const mechPowerW = (cuttingForceN * params.vCut) / params.etaDrive;
  const regolithPerKg = regolithPerKgProduct(params, xO2Effective);
  // Every plant's mining energy and fleet scale with the soil it moves. The
  // polar pit mine strips dry overburden to reach the icy regolith, and a
  // basalt mine the soil over the bedrock.
  const overburdenPerKg =
    params.site === "polar"
      ? (params.zIceCover / params.zIceMined) * regolithPerKg
      : reducesIlmenite(params)
        ? ilmeniteOverburdenPerKgO2(params)
        : 0;
  const soilMovedPerKg = regolithPerKg + overburdenPerKg;
  const soilMovedKgPerDay = params.targetKgPerDay * soilMovedPerKg;
  const fleet = excavatorFleet(params, soilMovedKgPerDay);
  const overburdenKgPerDay = params.targetKgPerDay * overburdenPerKg;
  const mining = miningEnergy(params);
  const groundworkKgPerDay = (fleet.count + Math.floor(params.nPrepExcavators)) * fleet.kgPerDayEach;

  return {
    cuttingForceN,
    mechPowerW,
    fleetMassKg: fleet.massKg,
    secExcavation_JPerKg: mining.totalJPerKg * soilMovedPerKg,
    regolithPerKgProduct: regolithPerKg,
    soilMovedPerKgProduct: soilMovedPerKg,
    soilMovedKgPerDay,
    overburdenKgPerDay,
    excavatorCount: fleet.count,
    excavatorTripsPerDay: fleet.tripsPerDay,
    excavatorKgPerDay: fleet.kgPerDayEach,
    groundworkKgPerDay,
    miningJPerKg: mining.totalJPerKg,
    driveJPerKg: mining.driveJPerKg,
    surfaceDriveW: (mining.surfaceJPerKg * soilMovedKgPerDay) / 86_400,
    wheelDustReachM: wheelDustReachM(params.excavatorSpeedMps),
    // Before the first ore, the whole fleet strips the cover over the first
    // stripAheadDays of mining (Kleinhenz & Paz 2020 strip the whole pit).
    leanIceOutputFraction: params.site === "polar" ? Math.min(1, leanIceFraction() / params.chiIce) : null,
    initialStripDays: (params.stripAheadDays * overburdenKgPerDay) / groundworkKgPerDay
  };
}
