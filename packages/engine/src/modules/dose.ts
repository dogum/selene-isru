import { DOSE_CURVES, PHYSICAL_CONSTANTS } from "../constants";
import type { DoseCurve, DoseResult, SimParams } from "../types";

const DAYS_PER_YEAR = 365;
const HOURS_PER_WEEK = 168;

/** Straight line between the curve's points; null past its last one. */
function between(curve: DoseCurve, gPerCm2: number): number | null {
  const x = curve.coverGPerCm2;
  const y = curve.dose;
  const i = x.findIndex((edge) => edge > gPerCm2);
  if (i < 0) return gPerCm2 === x[x.length - 1] ? y[y.length - 1]! : null;
  const share = (gPerCm2 - x[i - 1]!) / (x[i]! - x[i - 1]!);
  return y[i - 1]! + share * (y[i]! - y[i - 1]!);
}

/** Areal density of a regolith layer at the density it heaps to [g/cm^2]. */
export function coverGPerCm2(thicknessM: number): number {
  return (PHYSICAL_CONSTANTS.rhoBerm.value * thicknessM) / 10;
}

/**
 * Dose equivalent from galactic cosmic rays at solar minimum, their strongest,
 * inside a regolith dome on the Moon [mSv/day]. Deeper than the curve it keeps
 * falling at the rate of the last two points.
 */
export function galacticDoseMSvPerDay(gPerCm2: number): number {
  const inside = between(DOSE_CURVES.galactic, gPerCm2);
  if (inside !== null) return inside;
  const { coverGPerCm2: x, dose: y } = DOSE_CURVES.galactic;
  const last = x.length - 1;
  const fallPerGPerCm2 = Math.log(y[last - 1]! / y[last]!) / (x[last]! - x[last - 1]!);
  return y[last]! * Math.exp(-fallPerGPerCm2 * (gPerCm2 - x[last]!));
}

/**
 * Bone marrow dose from the October 1989 solar storms behind regolith
 * [mGy-Eq]. Deeper than the curve it is held, as an upper bound.
 */
export function stormDoseMGyEq(gPerCm2: number): number {
  const { dose } = DOSE_CURVES.solarStorm;
  return between(DOSE_CURVES.solarStorm, gPerCm2) ?? dose[dose.length - 1]!;
}

/** What a year at the outpost gives a crew member who works outside for part of each week. */
export function simulateDose(params: SimParams): DoseResult {
  const cover = coverGPerCm2(params.tHabitatCoverM);
  const outside = params.hoursOutsidePerWeek / HOURS_PER_WEEK;
  const bare = galacticDoseMSvPerDay(0);
  const behind = galacticDoseMSvPerDay(cover);
  const crewMSvPerDay = outside * bare + (1 - outside) * behind;
  return {
    coverGPerCm2: cover,
    bareMSvPerYear: bare * DAYS_PER_YEAR,
    coverMSvPerYear: behind * DAYS_PER_YEAR,
    crewMSvPerYear: crewMSvPerDay * DAYS_PER_YEAR,
    careerLimitDays: PHYSICAL_CONSTANTS.HCareerMSv.value / crewMSvPerDay,
    stormMGyEq: stormDoseMGyEq(cover)
  };
}
