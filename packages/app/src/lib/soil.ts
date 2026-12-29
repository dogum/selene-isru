import { DEFAULTS, feedSoil, soilOxygenKgPerKg, SOILS, type SimParams, type SoilType } from "@selene-isru/engine";

/** Inputs that describe the soil itself. A named soil brings its own, so they act only on hand-set soil. */
export const SOIL_KEYS = [
  "oxideSiO2", "oxideTiO2", "oxideAl2O3", "oxideFeO", "oxideMgO", "oxideCaO",
  "dHfus", "Amu", "Bmu", "T0vft"
] as const satisfies ReadonlyArray<keyof SimParams>;

/** The rail's order. */
export const NAMED_SOILS = ["lowTiMare", "highTiMare", "highlands"] as const;

export function soilName(type: Exclude<SoilType, "site">): string {
  return type === "custom" ? "Hand-set soil" : SOILS[type].label;
}

/**
 * What else changes with the soil choice. Going to hand-set soil copies the
 * soil in use into the inputs, so the case starts where it was. Coming back
 * returns the yield, efficiency, and shell loss to the values a named soil
 * scales from.
 */
export function soilPatch(params: SimParams, next: SoilType): Partial<SimParams> {
  if (next === params.soilType) return {};
  if (next !== "custom") {
    if (params.soilType !== "custom") return { soilType: next };
    return { soilType: next, etaCurrent: DEFAULTS.etaCurrent, fExtract: DEFAULTS.fExtract, mreShellLossKw: DEFAULTS.mreShellLossKw };
  }
  const soil = feedSoil(params);
  const own = Object.fromEntries(SOIL_KEYS.map((key) => [key, soil[key]])) as Partial<SimParams>;
  const rounded = (value: number) => Number(value.toFixed(4));
  return {
    ...own,
    soilType: next,
    etaCurrent: rounded(soil.etaCurrent),
    ...(soil.yieldKgPerKg === null ? {} : { fExtract: rounded(soil.yieldKgPerKg / soilOxygenKgPerKg(soil)) }),
    mreShellLossKw: rounded(params.mreShellLossKw * soil.shellLossRatio)
  };
}
