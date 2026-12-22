import type { SimParams } from "@selene-isru/engine";

export type SiteMode = SimParams["site"];

/** Plain site names. `ridge` is the south polar ridge the app calls the Moon Base. */
export const SITE_NAMES: Record<SiteMode, string> = {
  equatorial: "Equatorial",
  polar: "Polar",
  ridge: "Moon Base"
};

/** Sites whose plant takes oxygen from soil, rather than water from ice. */
export function minesSoil(site: SiteMode): boolean {
  return site !== "polar";
}

/** Sites lit by the low polar Sun, with an illumination fraction instead of a day and night. */
export function hasPolarLight(site: SiteMode): boolean {
  return site !== "equatorial";
}
