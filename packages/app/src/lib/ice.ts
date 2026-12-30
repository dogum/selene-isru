import { PHYSICAL_CONSTANTS, simulate, type SimParams, type SimResult } from "@selene-isru/engine";

const LCROSS = PHYSICAL_CONSTANTS.chiIceLcross.value;
const SIGMA = PHYSICAL_CONSTANTS.chiIceLcrossSigma.value;

/** One standard error on LCROSS's ice fraction, relative to it [1]. */
export const ICE_SPREAD = SIGMA / LCROSS;

/** LCROSS's ice fraction less and plus one standard error [kg/kg]. */
export const ICE_RANGE: readonly [number, number] = [LCROSS - SIGMA, LCROSS + SIGMA];

/** The same case sized for ice at each end of LCROSS's range. */
export function iceRangeResults(params: SimParams): [SimResult, SimResult] {
  const [lean, rich] = ICE_RANGE;
  return [simulate({ ...params, chiIce: lean }), simulate({ ...params, chiIce: rich })];
}

export function icePercent(fraction: number): string {
  return `${(fraction * 100).toFixed(1)}%`;
}
