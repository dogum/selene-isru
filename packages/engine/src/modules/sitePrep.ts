import { PHYSICAL_CONSTANTS } from "../constants";
import type { SimParams, SitePrepResult, Warning } from "../types";
import { miningEnergy } from "./fleet";
import type { LandingPadDesign } from "./landingPads";

const RAD = Math.PI / 180;

export interface LandingZoneGeometry {
  /** [m] */
  zoneDiameterM: number;
  /** centre to centre, with the berm between two zones [m] */
  spacingM: number;
  /** crest length at full height [m] */
  crestLengthM: number;
  /** regolith cut from one zone [m^3] */
  cutM3: number;
  /** regolith heaped in one berm, end ramps included [m^3] */
  bermM3: number;
  /** steepest ejecta the cut and berm stop, for a lander at the far edge of its landing accuracy [deg] */
  ejectaAngleDeg: number;
}

/**
 * One prepared landing zone and the berm that shields its neighbours (Gelino
 * et al. 2026, Lunar Innovation Park). The zone holds a lander anywhere in its
 * landing accuracy. The berm's toe starts at the zone's edge; its full height
 * spans the tangents from the landing circle to the zone it protects, and
 * ramps run it out at both ends.
 */
export function landingZoneGeometry(params: SimParams): LandingZoneGeometry {
  const slope = Math.tan(PHYSICAL_CONSTANTS.betaBermDeg.value * RAD);
  const h = params.hLandingBermM;
  const crest = PHYSICAL_CONSTANTS.wBermCrestM.value;
  const zoneR = params.aLandingM + params.dLanderM / 2;
  const crestR = zoneR + crest / 2 + h / slope;
  const halfSpan = (params.aLandingM + zoneR) / 2 / Math.sqrt(1 - ((zoneR - params.aLandingM) / (2 * crestR)) ** 2);
  const crestLengthM = 2 * crestR * Math.asin(Math.min(1, halfSpan / crestR));
  const section = crest * h + h ** 2 / slope;
  const rampLength = h / Math.tan(PHYSICAL_CONSTANTS.betaRampDeg.value * RAD);
  const ramp = rampLength * ((crest * h) / 2 + h ** 2 / (3 * slope));
  return {
    zoneDiameterM: 2 * zoneR,
    spacingM: 2 * crestR,
    crestLengthM,
    cutM3: Math.PI * zoneR ** 2 * params.zLandingZoneM,
    bermM3: crestLengthM * section + 2 * ramp,
    ejectaAngleDeg: Math.atan((h + params.zLandingZoneM) / (crestR + crest / 2 + params.aLandingM)) / RAD
  };
}

/** Raw regolith in a uniform layer over a hemispherical habitat [kg]. */
export function habitatCoverKg(params: SimParams): number {
  const r = params.dHabitatM / 2;
  return PHYSICAL_CONSTANTS.rhoBerm.value * ((2 * Math.PI) / 3) * ((r + params.tHabitatCoverM) ** 3 - r ** 3);
}

export interface HaulRoad {
  /** mine to plant, plant to tailings site, and back to the mine [km] */
  km: number;
  /** [day] */
  days: number;
  /** [kWh] */
  energyKWh: number;
  /** drive unit, grader, and compactor landed for it [kg] */
  massKg: number;
}

/** A graded and compacted soil road round the haul loop, built by machines landed for it (Univ. of Texas/NASA 1990). */
export function haulRoad(params: SimParams): HaulRoad {
  const km = params.haulRoad === "graded" ? (3 * params.haulDistanceM) / 1000 : 0;
  return {
    km,
    days: (km * PHYSICAL_CONSTANTS.tRoadHPerKm.value) / params.excavatorHoursPerDay,
    energyKWh: km * PHYSICAL_CONSTANTS.eRoadKWhPerKm.value,
    massKg: km > 0 ? PHYSICAL_CONSTANTS.mRoadMachineKg.value : 0
  };
}

export interface SitePrepOutput extends SitePrepResult {
  warnings: Warning[];
}

/**
 * Landing zones, berms, and habitat cover, moved by the plant's fleet and any
 * excavators landed for the job. What the zones' cuts yield fills the berms
 * and the cover first, so the fleet moves the larger of cut and fill.
 */
export function simulateSitePrep(
  params: SimParams,
  fleet: { fleetKgPerDay: number; miningKgPerDay: number },
  nMissions: number,
  pad: LandingPadDesign,
  road: HaulRoad,
  /** dry tailings the plant makes [kg/day] */
  tailingsKgPerDay = 0
): SitePrepOutput {
  const landingZones = Math.floor(params.nLandingZones);
  const zone = landingZoneGeometry(params);
  const zoneCutKg = landingZones * zone.cutM3 * params.rhoReg;
  const landingBermKg = landingZones * zone.bermM3 * PHYSICAL_CONSTANTS.rhoBerm.value;
  const coverKg = habitatCoverKg(params);
  const heapedKg = Math.max(zoneCutKg, landingBermKg + coverKg);
  const alongside = params.sitePrepTiming === "alongside";
  const rateKgPerDay = alongside ? Math.max(0, fleet.fleetKgPerDay - fleet.miningKgPerDay) : fleet.fleetKgPerDay;
  // Tailings only fill, and only once the plant runs: the zones' cuts are the fleet's either way.
  const tailingsRate = alongside && params.fillSource === "tailings" ? tailingsKgPerDay : 0;
  const fillShortKg = heapedKg - zoneCutKg;
  const cutDays = zoneCutKg === 0 ? 0 : rateKgPerDay > 0 ? zoneCutKg / rateKgPerDay : null;
  const togetherKgPerDay = rateKgPerDay + tailingsRate;
  const days =
    heapedKg === 0 ? 0 : cutDays === null || togetherKgPerDay <= 0 ? null : Math.max(cutDays, heapedKg / togetherKgPerDay);
  const tailingsFillKg = days === null ? 0 : Math.min(fillShortKg, tailingsRate * days);
  const movedKg = heapedKg - tailingsFillKg;
  const warnings: Warning[] = [];
  const ejectaLimitDeg = 2 * PHYSICAL_CONSTANTS.ejectaAngleDeg.value;
  if (landingZones > 0 && zone.ejectaAngleDeg < ejectaLimitDeg) {
    warnings.push({
      id: "landing-ejecta",
      severity: "caution",
      module: "sitePrep",
      message: "The landing berm stops ejecta only below twice the angle seen in the Apollo landings.",
      value: zone.ejectaAngleDeg,
      limit: ejectaLimitDeg
    });
  }
  if (landingZones > 0 && pad.pads === 0 && nMissions > landingZones) {
    warnings.push({
      id: "landing-zones-short",
      severity: "info",
      module: "sitePrep",
      message: "The plant needs more landings than there are prepared zones; a bare zone holds one lander.",
      value: nMissions,
      limit: landingZones
    });
  }
  if (days === null) {
    warnings.push({
      id: "site-prep-no-capacity",
      severity: "caution",
      module: "sitePrep",
      message: "Mining takes the whole fleet, so site works alongside production never finish; land extra excavators.",
      value: fleet.miningKgPerDay,
      limit: fleet.fleetKgPerDay
    });
  }
  return {
    landingZones,
    landingZoneDiameterM: zone.zoneDiameterM,
    landingSpacingM: zone.spacingM,
    ejectaAngleDeg: zone.ejectaAngleDeg,
    zoneCutKg,
    landingBermKg,
    habitatCoverKg: coverKg,
    tailingsFillKg,
    movedKg,
    days,
    energyKWh: (miningEnergy(params).totalJPerKg * movedKg) / 3_600_000,
    extraExcavatorKg: Math.floor(params.nPrepExcavators) * params.excavatorMassKg,
    coverPressurePa: PHYSICAL_CONSTANTS.rhoBerm.value * PHYSICAL_CONSTANTS.gL.value * params.tHabitatCoverM,
    landingPads: pad.pads,
    padAreaM2: pad.innerM2 + pad.outerM2,
    padDays: pad.days,
    padEnergyKWh: pad.energyKWh,
    padMassKg: pad.massKg,
    roadKm: road.km,
    roadDays: road.days,
    roadEnergyKWh: road.energyKWh,
    roadMassKg: road.massKg,
    warnings
  };
}
