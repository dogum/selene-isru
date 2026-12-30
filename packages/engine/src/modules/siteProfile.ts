import { MARE_SITES, PHYSICAL_CONSTANTS, RIDGE_LIGHT } from "../constants";
import type { MareSite, MeasuredRidge, PolarProfilePoint, PolarProfileSummary, SimParams, Warning } from "../types";

/** Average sunlight [1] and longest shadow [h] a mast sees at each named ridge. */
export const RIDGE_SUNLIGHT: Record<MeasuredRidge, PolarLight> = {
  "connecting-ridge": { fraction: PHYSICAL_CONSTANTS.fSunConnectingRidge.value, longestShadowHours: PHYSICAL_CONSTANTS.hDarkConnectingRidge.value },
  "shackleton-rim": { fraction: PHYSICAL_CONSTANTS.fSunShackletonRim.value, longestShadowHours: PHYSICAL_CONSTANTS.hDarkShackletonRim.value },
  "peak-near-shackleton": { fraction: PHYSICAL_CONSTANTS.fSunPeakNearShackleton.value, longestShadowHours: PHYSICAL_CONSTANTS.hDarkPeakNearShackleton.value },
  "de-gerlache-rim": { fraction: PHYSICAL_CONSTANTS.fSunDeGerlacheRim.value, longestShadowHours: PHYSICAL_CONSTANTS.hDarkDeGerlacheRim.value },
  "leibnitz-beta": { fraction: PHYSICAL_CONSTANTS.fSunLeibnitzBeta.value, longestShadowHours: PHYSICAL_CONSTANTS.hDarkLeibnitzBeta.value },
  "malapert-massif": { fraction: PHYSICAL_CONSTANTS.fSunMalapertMassif.value, longestShadowHours: PHYSICAL_CONSTANTS.hDarkMalapertMassif.value },
};

export interface PolarLight {
  /** [1] */
  fraction: number;
  /** [h] */
  longestShadowHours: number;
}

/** The named ridge a case stands on, or null for a hand-set or other site. */
export function measuredRidge(params: Pick<SimParams, "site" | "ridgeLocation">): MeasuredRidge | null {
  return params.site === "ridge" && params.ridgeLocation !== "manual" ? params.ridgeLocation : null;
}

/** The light a polar site runs on when no profile is imported: a named ridge's own, or the two inputs. */
export function polarLight(params: SimParams): PolarLight {
  const ridge = measuredRidge(params);
  return ridge !== null
    ? RIDGE_SUNLIGHT[ridge]
    : { fraction: params.polarIlluminationFraction, longestShadowHours: params.polarLongestShadowHours };
}

/** The Apollo ground an equatorial case stands on, or null for a typical mare or another site. */
export function mareSite(params: Pick<SimParams, "site" | "mareLocation">): MareSite | null {
  return params.site === "equatorial" && params.mareLocation !== "manual" ? MARE_SITES[params.mareLocation] : null;
}

/** Daylight and darkness at the equatorial site [h]; mountains around a named site lengthen its night. */
export function mareCycle(params: Pick<SimParams, "site" | "mareLocation">): { dayHours: number; nightHours: number } {
  const night = PHYSICAL_CONSTANTS.tNight.value;
  const nightHours = mareSite(params)?.nightHours ?? night;
  return { dayHours: PHYSICAL_CONSTANTS.tDay.value + night - nightHours, nightHours };
}

export interface GroundTemperatures {
  /** soil a few centimetres down and deeper, year round [K] */
  meanK: number;
  /** surface at its warmest [K] */
  warmestK: number;
  /** surface at its coldest [K] */
  coldestK: number;
}

/** What NASA's Diviner radiometer measured on the ground within 1 km of each named ridge. */
export const RIDGE_TEMPERATURES: Record<MeasuredRidge, GroundTemperatures> = {
  "connecting-ridge": { meanK: PHYSICAL_CONSTANTS.TmeanConnectingRidge.value, warmestK: PHYSICAL_CONSTANTS.TmaxConnectingRidge.value, coldestK: PHYSICAL_CONSTANTS.TminConnectingRidge.value },
  "shackleton-rim": { meanK: PHYSICAL_CONSTANTS.TmeanShackletonRim.value, warmestK: PHYSICAL_CONSTANTS.TmaxShackletonRim.value, coldestK: PHYSICAL_CONSTANTS.TminShackletonRim.value },
  "peak-near-shackleton": { meanK: PHYSICAL_CONSTANTS.TmeanPeakNearShackleton.value, warmestK: PHYSICAL_CONSTANTS.TmaxPeakNearShackleton.value, coldestK: PHYSICAL_CONSTANTS.TminPeakNearShackleton.value },
  "de-gerlache-rim": { meanK: PHYSICAL_CONSTANTS.TmeanDeGerlacheRim.value, warmestK: PHYSICAL_CONSTANTS.TmaxDeGerlacheRim.value, coldestK: PHYSICAL_CONSTANTS.TminDeGerlacheRim.value },
  "leibnitz-beta": { meanK: PHYSICAL_CONSTANTS.TmeanLeibnitzBeta.value, warmestK: PHYSICAL_CONSTANTS.TmaxLeibnitzBeta.value, coldestK: PHYSICAL_CONSTANTS.TminLeibnitzBeta.value },
  "malapert-massif": { meanK: PHYSICAL_CONSTANTS.TmeanMalapertMassif.value, warmestK: PHYSICAL_CONSTANTS.TmaxMalapertMassif.value, coldestK: PHYSICAL_CONSTANTS.TminMalapertMassif.value },
};

/**
 * The ground a case's reactors dig and its arrays stand on: a named ridge's
 * own, the inputs at the equator and on a hand-set ridge, and Shackleton rim
 * for the arrays above a polar mine.
 */
export function groundTemperatures(params: SimParams): GroundTemperatures {
  const ridge = measuredRidge(params);
  if (ridge !== null) return RIDGE_TEMPERATURES[ridge];
  const rim = RIDGE_TEMPERATURES["shackleton-rim"];
  if (params.site === "polar") return rim;
  return {
    meanK: params.Tambient,
    warmestK: params.Tsurface,
    coldestK: params.site === "ridge" ? rim.coldestK : PHYSICAL_CONSTANTS.TnightEquator.value
  };
}

interface ImportedProfile {
  version?: number;
  name?: string;
  points?: Array<{
    hour?: number;
    illumination?: number;
    receiverVisibility?: number;
    surfaceTemperatureK?: number;
  }>;
}

export interface SiteProfileResult {
  profile: PolarProfileSummary;
  warnings: Warning[];
}

function scalarProfile(params: SimParams): PolarProfileSummary {
  const equatorial = params.site === "equatorial";
  const mare = mareCycle(params);
  const light = equatorial
    ? { fraction: mare.dayHours / (mare.dayHours + mare.nightHours), longestShadowHours: mare.nightHours }
    : polarLight(params);
  const { fraction, longestShadowHours: shadow } = light;
  const { warmestK, coldestK } = groundTemperatures(params);
  const ridge = measuredRidge(params);
  const day = shadow * fraction / (1 - fraction);
  const cycle = day + shadow;
  const transition = Math.min(1e-6, shadow / 1000);
  return {
    mode: ridge === null ? "scalar" : "record",
    name: ridge !== null ? "One traced year of sunlight" : equatorial ? "Equatorial lunar day/night cycle" : params.site === "ridge" ? "Sunlit ridge assumptions" : "Scalar polar assumptions",
    cycleHours: ridge === null ? cycle : RIDGE_LIGHT[ridge].hours,
    averageIllumination: fraction,
    averageReceiverVisibility: 1,
    averageDeliveredFraction: fraction,
    longestShadowHours: shadow,
    longestReceiverOutageHours: shadow,
    minimumSurfaceTemperatureK: coldestK,
    maximumSurfaceTemperatureK: warmestK,
    points: ridge !== null ? [] : [
      { hour: 0, illumination: 1, receiverVisibility: 1, surfaceTemperatureK: warmestK },
      { hour: day, illumination: 1, receiverVisibility: 1, surfaceTemperatureK: warmestK },
      { hour: day + transition, illumination: 0, receiverVisibility: 1, surfaceTemperatureK: coldestK },
      { hour: cycle, illumination: 0, receiverVisibility: 1, surfaceTemperatureK: coldestK }
    ]
  };
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function parseImported(params: SimParams): PolarProfileSummary | null {
  if (params.polarProfileData.length === 0 || params.polarProfileData.length > 100_000) {
    return null;
  }
  let parsed: ImportedProfile;
  try {
    parsed = JSON.parse(params.polarProfileData) as ImportedProfile;
  } catch {
    return null;
  }
  if (!Array.isArray(parsed.points) || parsed.points.length < 2 || parsed.points.length > 512) {
    return null;
  }
  const points: PolarProfilePoint[] = [];
  for (const raw of parsed.points) {
    if (!finite(raw.hour) || !finite(raw.illumination)) {
      return null;
    }
    // A plant on a ridge sits beside its arrays: a receiver only counts where power is beamed into the crater.
    const beamed = params.site === "polar" && (params.polarLayout === "crater" ? params.craterSupply : params.minePower) === "beam";
    const receiverVisibility = beamed ? raw.receiverVisibility ?? 1 : 1;
    const surfaceTemperatureK = raw.surfaceTemperatureK ?? groundTemperatures(params).warmestK;
    if (!finite(receiverVisibility) || !finite(surfaceTemperatureK)) {
      return null;
    }
    if (
      raw.hour < 0 || raw.illumination < 0 || raw.illumination > 1 ||
      receiverVisibility < 0 || receiverVisibility > 1 ||
      surfaceTemperatureK < 20 || surfaceTemperatureK > 450
    ) {
      return null;
    }
    if (points.length > 0 && raw.hour <= points[points.length - 1]!.hour) {
      return null;
    }
    points.push({ hour: raw.hour, illumination: raw.illumination, receiverVisibility, surfaceTemperatureK });
  }
  if (Math.abs(points[0]!.hour) > 1e-9 || points.at(-1)!.hour <= 0) {
    return null;
  }

  const cycleHours = points.at(-1)!.hour;
  let illumIntegral = 0;
  let visibilityIntegral = 0;
  let deliveredIntegral = 0;
  for (let index = 0; index < points.length - 1; index += 1) {
    const a = points[index]!;
    const b = points[index + 1]!;
    const dt = b.hour - a.hour;
    illumIntegral += 0.5 * (a.illumination + b.illumination) * dt;
    visibilityIntegral += 0.5 * (a.receiverVisibility + b.receiverVisibility) * dt;
    // Exact integral of the product of two linearly interpolated fractions.
    deliveredIntegral += dt / 6 * (
      2 * a.illumination * a.receiverVisibility +
      a.illumination * b.receiverVisibility +
      b.illumination * a.receiverVisibility +
      2 * b.illumination * b.receiverVisibility
    );
  }
  const longestShadowHours = longestCircularOutage(points, false);
  const longestReceiverOutageHours = longestCircularOutage(points, true);
  return {
    mode: "profile",
    name: typeof parsed.name === "string" && parsed.name.trim().length > 0
      ? parsed.name.trim().slice(0, 80)
      : "Imported polar profile",
    cycleHours,
    averageIllumination: illumIntegral / cycleHours,
    averageReceiverVisibility: visibilityIntegral / cycleHours,
    averageDeliveredFraction: deliveredIntegral / cycleHours,
    longestShadowHours,
    longestReceiverOutageHours,
    minimumSurfaceTemperatureK: Math.min(...points.map((point) => point.surfaceTemperatureK)),
    maximumSurfaceTemperatureK: Math.max(...points.map((point) => point.surfaceTemperatureK)),
    points
  };
}

function longestCircularOutage(points: PolarProfilePoint[], includeVisibility: boolean): number {
  const cycle = points.at(-1)!.hour;
  const bins = 1024;
  const dark: boolean[] = [];
  for (let index = 0; index < bins; index += 1) {
    const point = samplePoints(points, ((index + 0.5) / bins) * cycle);
    const delivered = point.illumination * (includeVisibility ? point.receiverVisibility : 1);
    dark.push(delivered <= 0.05);
  }
  let longest = 0;
  let run = 0;
  for (let index = 0; index < bins * 2; index += 1) {
    if (dark[index % bins]!) {
      run = Math.min(bins, run + 1);
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
  }
  return (longest / bins) * cycle;
}

function samplePoints(points: PolarProfilePoint[], hour: number): PolarProfilePoint {
  const cycle = points.at(-1)!.hour;
  const t = ((hour % cycle) + cycle) % cycle;
  let index = 0;
  while (index < points.length - 2 && points[index + 1]!.hour < t) {
    index += 1;
  }
  const a = points[index]!;
  const b = points[index + 1] ?? a;
  const span = Math.max(1e-12, b.hour - a.hour);
  const fraction = Math.min(1, Math.max(0, (t - a.hour) / span));
  const lerp = (x: number, y: number): number => x + (y - x) * fraction;
  return {
    hour: t,
    illumination: lerp(a.illumination, b.illumination),
    receiverVisibility: lerp(a.receiverVisibility, b.receiverVisibility),
    surfaceTemperatureK: lerp(a.surfaceTemperatureK, b.surfaceTemperatureK)
  };
}

export function resolvePolarProfile(params: SimParams): SiteProfileResult {
  if (params.site === "equatorial" || params.polarProfileMode === "scalar") {
    return { profile: scalarProfile(params), warnings: [] };
  }
  const imported = parseImported(params);
  if (imported !== null) {
    return { profile: imported, warnings: [] };
  }
  return {
    profile: scalarProfile(params),
    warnings: [{
      id: "polar-profile-invalid",
      severity: "alarm",
      module: "power",
      message: "The imported polar site profile is invalid; scalar assumptions are active.",
      value: 0,
      limit: 1
    }]
  };
}

export function samplePolarProfile(profile: PolarProfileSummary, hour: number): PolarProfilePoint {
  return samplePoints(profile.points, hour);
}
