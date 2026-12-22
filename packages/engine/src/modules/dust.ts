import { PHYSICAL_CONSTANTS } from "../constants";
import type { SimParams } from "../types";

const RAD = Math.PI / 180;
const ANGLES = 100;

/** Dust reaching distance `x` [m], summed over ejection angles up to 1 degree; relative units. */
function thrown(x: number): number {
  const g = PHYSICAL_CONSTANTS.gL.value;
  let sum = 0;
  for (let i = 1; i <= ANGLES; i++) {
    const speed = Math.sqrt((x * g) / Math.sin((2 * i * RAD) / ANGLES));
    sum += Math.exp(-0.5 * ((speed - PHYSICAL_CONSTANTS.vDustMeanMS.value) / PHYSICAL_CONSTANTS.sigmaDustMS.value) ** 2);
  }
  return sum;
}

/**
 * Dust one landing or launch from bare ground leaves at a distance
 * [mg/cm^2]: model 2 of Katzan & Edwards 1991 (NASA CR-4404), scaled to the
 * 1 mg/cm^2 Surveyor III took 155 m from Apollo 12.
 */
export function landingDustMgCm2(distanceKm: number): number {
  return (PHYSICAL_CONSTANTS.mDustRefMgCm2.value * thrown(distanceKm * 1000)) / thrown(PHYSICAL_CONSTANTS.dDustRefM.value);
}

export interface ArrayDust {
  /** dust on the arrays when it is thickest [mg/cm^2] */
  dustMgCm2: number;
  /** light that still reaches the cells then [1] */
  transmittance: number;
}

/**
 * Dust on the solar arrays at the end of the mission or just before a
 * cleaning, whichever comes first. A reusable landing pad stops the landings'
 * share.
 */
export function arrayDust(params: SimParams): ArrayDust {
  const years = Math.min(params.missionYears, params.dustCleanYears);
  const landings = params.nLandingPads >= 1 ? 0 : params.nDustLandingsPerYear;
  const dustMgCm2 = years * (params.dustNaturalMgCm2Yr + (landings > 0 ? landings * landingDustMgCm2(params.dArrayLandingKm) : 0));
  return { dustMgCm2, transmittance: Math.exp(-params.kDustCm2PerMg * dustMgCm2) };
}
