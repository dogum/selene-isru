import { PHYSICAL_CONSTANTS, RIDGE_SUNLIGHT, RIDGE_TEMPERATURES, type RidgeLocation, type SimParams } from "@selene-isru/engine";

export type MeasuredRidge = Exclude<RidgeLocation, "manual">;

/** Plain names, in the rail's order. */
export const RIDGE_NAMES: Record<MeasuredRidge, string> = {
  "connecting-ridge": "Connecting ridge",
  "shackleton-rim": "Shackleton rim",
  "peak-near-shackleton": "Peak near Shackleton",
  "de-gerlache-rim": "de Gerlache rim",
  "leibnitz-beta": "Leibnitz beta plateau",
  "malapert-massif": "Malapert massif"
};

export const MEASURED_RIDGES = Object.keys(RIDGE_NAMES) as MeasuredRidge[];

/** The measured ridge a case stands on, or null for a hand-set or other site. */
export function measuredRidge(params: Pick<SimParams, "site" | "ridgeLocation">): MeasuredRidge | null {
  return params.site === "ridge" && params.ridgeLocation !== "manual" ? params.ridgeLocation : null;
}

const POSITIONS: Record<MeasuredRidge, { description: string }> = {
  "connecting-ridge": PHYSICAL_CONSTANTS.fSunConnectingRidge,
  "shackleton-rim": PHYSICAL_CONSTANTS.fSunShackletonRim,
  "peak-near-shackleton": PHYSICAL_CONSTANTS.fSunPeakNearShackleton,
  "de-gerlache-rim": PHYSICAL_CONSTANTS.fSunDeGerlacheRim,
  "leibnitz-beta": PHYSICAL_CONSTANTS.fSunLeibnitzBeta,
  "malapert-massif": PHYSICAL_CONSTANTS.fSunMalapertMassif
};

/** Latitude and longitude, from the constant that carries the site's sunlight. */
export function ridgePosition(ridge: MeasuredRidge): string {
  return /, (.*):/.exec(POSITIONS[ridge].description)![1]!;
}

/** "sunlit 93%, longest shadow 101 h" from the engine's table. */
export function ridgeLightText(ridge: MeasuredRidge): string {
  const light = RIDGE_SUNLIGHT[ridge];
  return `sunlit ${Math.round(light.fraction * 100)}%, longest shadow ${light.longestShadowHours} h`;
}

/** "65 to 231 K through the year, 129 K just below" from the engine's table. */
export function ridgeGroundText(ridge: MeasuredRidge): string {
  const { meanK, warmestK, coldestK } = RIDGE_TEMPERATURES[ridge];
  return `${Math.round(coldestK)} to ${Math.round(warmestK)} K through the year, ${Math.round(meanK)} K just below`;
}
