import { RIDGE_LIGHT } from "../constants";
import type { MeasuredRidge, PolarProfileSummary } from "../types";

/** A stretch of steady light. */
export interface LightSpan {
  /** [h] */
  hours: number;
  /** share of full sun the arrays receive [1] */
  light: number;
}

const HOURS_IN_LUNAR_DAY = 709;
const cache = new Map<MeasuredRidge, readonly LightSpan[]>();

/** A named ridge's hardest year, midsummer to midsummer, as spans of light. */
export function ridgeLightSpans(ridge: MeasuredRidge): readonly LightSpan[] {
  let spans = cache.get(ridge);
  if (spans === undefined) {
    spans = RIDGE_LIGHT[ridge].spans.split(" ").map((span) => {
      const [hours, percent] = span.split(":");
      return { hours: Number(hours), light: percent === undefined ? 1 : Number(percent) / 100 };
    });
    cache.set(ridge, spans);
  }
  return spans;
}

/**
 * An imported profile as spans. Each stretch between two points is cut in four,
 * and one over 16 h every 4 h, up to 64 pieces, so a long ramp keeps its dim hours.
 */
export function profileSpans(profile: PolarProfileSummary): LightSpan[] {
  const spans: LightSpan[] = [];
  profile.points.slice(1).forEach((b, index) => {
    const a = profile.points[index]!;
    const hours = b.hour - a.hour;
    const cuts = Math.min(64, Math.max(4, Math.ceil(hours / 4)));
    for (let i = 0; i < cuts; i += 1) {
      const u = (i + 0.5) / cuts;
      const at = (key: "illumination" | "receiverVisibility") => a[key] + (b[key] - a[key]) * u;
      spans.push({ hours: hours / cuts, light: at("illumination") * at("receiverVisibility") });
    }
  });
  return spans;
}

export interface StoreWalk {
  /** most the store is drawn down [h of the load] */
  depthHours: number;
  /** how that changes with the array's size [h per unit of ratio] */
  slope: number;
  /** what the store gains over the whole record [h of the load] */
  netHours: number;
  /** charge below full at the hour asked for [h of the load] */
  shortfallHours: number;
}

/**
 * Carry a load through a repeating light record on an array `ratio` times the
 * load in full sun and a full store. Two passes reach the state that repeats.
 */
export function walkStore(spans: readonly LightSpan[], ratio: number, etaRoundTrip: number, atHour = 0): StoreWalk {
  let level = 0;
  let levelSlope = 0;
  let depthHours = 0;
  let slope = 0;
  let netHours = 0;
  let shortfallHours = 0;
  for (let pass = 0; pass < 2; pass += 1) {
    let hour = 0;
    for (const { hours, light } of spans) {
      const surplus = ratio * light - 1;
      const rate = surplus > 0 ? etaRoundTrip : 1;
      if (atHour >= hour && atHour < hour + hours) {
        shortfallHours = Math.max(0, -(level + surplus * rate * (atHour - hour)));
      }
      level += surplus * rate * hours;
      levelSlope += light * rate * hours;
      if (pass === 0) netHours += surplus * rate * hours;
      if (level >= 0) {
        level = 0;
        levelSlope = 0;
      } else if (-level > depthHours) {
        depthHours = -level;
        slope = -levelSlope;
      }
      hour += hours;
    }
    if (level === 0) break;
  }
  return { depthHours, slope, netHours, shortfallHours };
}

/**
 * The array and store that carry a load through a light record at the least
 * mass: a larger array refills the store sooner between shadows, so it needs
 * less of it. The drawdown is convex in the array's size, so its slope is
 * bisected; an array that cannot refill the store within the record is too small.
 */
export function sizeForLight(
  spans: readonly LightSpan[],
  etaRoundTrip: number,
  arrayKgPerKw: number,
  storeKgPerKwh: number
): { arrayRatio: number; storageHours: number } {
  const end = spans.reduce((sum, span) => sum + span.hours, 0);
  let lo = 1;
  // An array this large always refills the store. A record with no light at all
  // gets one too vast to choose.
  let hi = Math.max(50, 1 / (etaRoundTrip * Math.max(meanLight(spans, 0, end), 1e-9)));
  // Long dim spells can still favour a larger one, until more array saves no store.
  for (let i = 0; i < 60 && arrayKgPerKw + storeKgPerKwh * walkStore(spans, hi, etaRoundTrip).slope < 0; i += 1) {
    hi *= 2;
  }
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) / 2;
    const { netHours, slope } = walkStore(spans, mid, etaRoundTrip);
    if (netHours < 0 || arrayKgPerKw + storeKgPerKwh * slope < 0) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return { arrayRatio: hi, storageHours: walkStore(spans, hi, etaRoundTrip).depthHours };
}

/** Mean light over a stretch of a record [1]. */
export function meanLight(spans: readonly LightSpan[], fromHour: number, toHour: number): number {
  let hour = 0;
  let sum = 0;
  for (const span of spans) {
    const overlap = Math.min(toHour, hour + span.hours) - Math.max(fromHour, hour);
    if (overlap > 0) sum += overlap * span.light;
    hour += span.hours;
  }
  return sum / (toHour - fromHour);
}

/** The lunar day a named ridge's timeline plays: the one that holds its year's hardest spell. */
export function ridgeMonth(ridge: MeasuredRidge): { startHour: number; hours: number } {
  return { startHour: RIDGE_LIGHT[ridge].monthStartH, hours: HOURS_IN_LUNAR_DAY };
}

/** The Sun's bearing from Earth's, clockwise from above, an hour into a ridge's record [deg]. It circles the other way at the south pole. */
export function ridgeSunFromEarthDeg(ridge: MeasuredRidge, hour: number): number {
  return RIDGE_LIGHT[ridge].sunFromEarthDeg - (360 * hour) / 708.734;
}
