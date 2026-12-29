import type { MetalResult, SimParams } from "../types";

/** One metal a plant makes beside its oxygen [kg/day]. */
export interface MetalFlow {
  metal: string;
  kgPerDay: number;
}

/**
 * Metal the plant makes and the site has a use for. Only the yearly need is
 * worked: it takes a casting shop sized to its rate, and each kilogram saves
 * landing `fMetalSubstitution` kilograms of parts from Earth.
 */
export function simulateMetal(params: SimParams, made: readonly MetalFlow[]): MetalResult {
  const byMetal = made.filter((flow) => flow.kgPerDay > 0);
  const madeKgPerDay = byMetal.reduce((total, flow) => total + flow.kgPerDay, 0);
  const usedKgPerYear = Math.min(params.metalUsedKgPerYear, madeKgPerDay * params.plantAvailability * 365);
  // The shop runs when the plant does.
  const shopKgPerDay = usedKgPerYear > 0 ? usedKgPerYear / 365 / params.plantAvailability : 0;
  return {
    byMetal,
    madeKgPerDay,
    usedKgPerYear,
    landedSavedKgPerYear: usedKgPerYear * params.fMetalSubstitution,
    shopMassKg: params.kMetalShopMass * shopKgPerDay
  };
}
