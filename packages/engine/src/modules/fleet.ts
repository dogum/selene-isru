import { PHYSICAL_CONSTANTS } from "../constants";
import type { SimParams } from "../types";

export interface ExcavatorFleet {
  /** [1/day] whole loops one excavator completes in its operating hours */
  tripsPerDay: number;
  /** [kg/day] soil one excavator moves */
  kgPerDayEach: number;
  /** [1] whole excavators, at least one */
  count: number;
  /** [kg] */
  massKg: number;
}

/**
 * Whole RASSOR-class excavators for the soil a plant moves (Guerrero-Gonzalez
 * & Zabel 2023, Sec. 3.4.1). Each loads at the mine, unloads at the plant,
 * carries tailings to the disposal site, and returns: three legs of the haul
 * distance per trip, plus digging and dumping. Only whole trips fit in a
 * shift, and only whole vehicles land.
 */
export function excavatorFleet(params: SimParams, soilMovedKgPerDay: number): ExcavatorFleet {
  const tripSeconds = (3 * params.haulDistanceM) / params.excavatorSpeedMps + params.excavatorLoadingMin * 60;
  const tripsPerDay = Math.max(1, Math.floor((params.excavatorHoursPerDay * 3600) / tripSeconds));
  const kgPerDayEach = tripsPerDay * params.excavatorPayloadKg;
  const count = Math.max(1, Math.ceil(soilMovedKgPerDay / kgPerDayEach));
  return { tripsPerDay, kgPerDayEach, count, massKg: count * params.excavatorMassKg };
}

/** Driving energy per kilogram of soil hauled round the three-leg loop on bare ground [J/kg]. */
function driveJPerKg(speedMps: number, distanceM: number, payloadKg: number): number {
  return ((PHYSICAL_CONSTANTS.PDriveW.value / speedMps + PHYSICAL_CONSTANTS.FDriveN.value) * 3 * distanceM) / payloadKg;
}

export interface MiningEnergy {
  /** digging and driving [J/kg soil moved] */
  totalJPerKg: number;
  /** driving alone [J/kg soil moved] */
  driveJPerKg: number;
  /** driving lost to soft soil and roughness on bare ground, which a road saves [J/kg soil moved] */
  surfaceJPerKg: number;
}

/**
 * `eMining` is a fleet's energy on 100 m hauls. The driving in it follows the
 * haul: RASSOR 2.0's measured wheel power (Zhang et al. 2024) over its own
 * loop comes out, and the same power over this plant's loop goes in.
 */
export function miningEnergy(params: SimParams): MiningEnergy {
  const { vDriveRefMS, dDriveRefM, mDriveRefKg, fSurfaceDrive } = PHYSICAL_CONSTANTS;
  const bare = driveJPerKg(params.excavatorSpeedMps, params.haulDistanceM, params.excavatorPayloadKg);
  const surfaceJPerKg = fSurfaceDrive.value * bare;
  const drive = params.haulRoad === "graded" ? bare - surfaceJPerKg : bare;
  return {
    totalJPerKg: params.eMining + (drive - driveJPerKg(vDriveRefMS.value, dDriveRefM.value, mDriveRefKg.value)),
    driveJPerKg: drive,
    surfaceJPerKg
  };
}

/**
 * How far a fenderless wheel throws dust on the level [m]: Katzan & Edwards
 * 1991 (NASA CR-4404), eq. for a wheel that does not slip, at its farthest
 * ejection angle of 120 degrees. The wheel's own height is left out.
 */
export function wheelDustReachM(speedMps: number): number {
  return (1.5 * Math.sqrt(3) * speedMps ** 2) / PHYSICAL_CONSTANTS.gL.value;
}
