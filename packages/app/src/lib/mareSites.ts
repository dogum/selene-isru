import { DEFAULTS, MARE_SITES, mareSite, measuredRidge, type MareLocation, type MareSiteId, type MeasuredRidge, type SimParams } from "@selene-isru/engine";

/** In the rail's order: the richest in ilmenite first. */
export const MARE_IDS: readonly MareSiteId[] = ["apollo-17", "apollo-11", "apollo-12", "apollo-15"];

/** Ground NASA has mapped finely enough for the scene to stand on. */
export type MeasuredPlace = MeasuredRidge | MareSiteId;

export function measuredPlace(params: Pick<SimParams, "site" | "ridgeLocation" | "mareLocation">): MeasuredPlace | null {
  return (mareSite(params)?.id as MareSiteId | undefined) ?? measuredRidge(params);
}

/** "20.19°N 30.92°E" from the engine's table. */
export function marePosition(id: MareSiteId): string {
  const { latitudeDeg, longitudeEDeg } = MARE_SITES[id];
  const side = (value: number, positive: string, negative: string): string => `${Math.abs(value).toFixed(2)}°${value < 0 ? negative : positive}`;
  return `${side(latitudeDeg, "N", "S")} ${side(longitudeEDeg, "E", "W")}`;
}

export function percentText(fraction: number): string {
  return `${Number((100 * fraction).toFixed(1))}%`;
}

/**
 * What else changes with the location. A place sets the ilmenite inputs to what
 * was measured in its soil and basalt, and they stay free to move from there.
 */
export function marePatch(next: MareLocation): Partial<SimParams> {
  const site = next === "manual" ? null : MARE_SITES[next];
  return {
    mareLocation: next,
    fIlmenite: site?.fIlmenite ?? DEFAULTS.fIlmenite,
    fIlmBasalt: site?.fIlmBasalt ?? DEFAULTS.fIlmBasalt
  };
}
