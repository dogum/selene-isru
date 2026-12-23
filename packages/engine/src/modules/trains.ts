import type { SimParams } from "../types";

const DAYS_PER_YEAR = 365;

/**
 * Production trains. A plant in `nPlantTrains` equal parts starts each one as
 * it lands instead of waiting for the last lander. What every train needs
 * (`sharedMassKg`: the digging fleet, a fission power system, the mine's power
 * supply, landing pads) lands first; the rest is split evenly. One train is the
 * undivided plant: nothing runs until all of it is down.
 */
export interface TrainPlan {
  /** [day] each train's start, never decreasing */
  startDays: number[];
  /** [day] the last lander */
  lastLandingDay: number;
  /** [day] when an undivided plant would start */
  undividedStartDay: number;
}

/** Everything the fleet digs before a train can run [day of the whole fleet's work]. */
export interface Groundwork {
  /** site works and a reactor's hole or berm, needed by every train */
  sharedDays: number;
  /** the initial overburden strip over the whole plant's first face */
  stripDays: number;
}

export function planTrains(
  params: SimParams,
  totalKg: number,
  sharedKg: number,
  capacityKg: number,
  nMissions: number,
  work: Groundwork
): TrainPlan {
  const trains = Math.max(1, Math.floor(params.nPlantTrains));
  const intervalDays = DAYS_PER_YEAR / params.landingsPerYear;
  const lastLandingDay = Math.max(0, nMissions - 1) * intervalDays;
  /** The lander that completes train `j`; tolerance so a train that exactly fills one counts. */
  const landing = (j: number): number =>
    j === trains || capacityKg <= 0
      ? Math.max(1, nMissions)
      : Math.min(Math.max(1, nMissions), Math.max(1, Math.ceil((sharedKg + ((totalKg - sharedKg) * j) / trains) / capacityKg - 1e-9)));
  const startDays: number[] = [];
  /** [day] when the faces stripped so far were done, and the trains running by then */
  let day = (landing(1) - 1) * intervalDays + work.sharedDays;
  let running = 0;
  for (let j = 1; j <= trains; j += 1) {
    // Each train's own face is stripped in turn, by the fleet the trains already running leave free.
    let left = work.stripDays / trains;
    for (;;) {
      const next = startDays[running];
      if (next === undefined || next > day + (left * trains) / (trains - running)) break;
      const from = Math.max(day, next);
      left = Math.max(0, left - ((from - day) * (trains - running)) / trains);
      day = from;
      running += 1;
    }
    day += (left * trains) / (trains - running);
    startDays.push(Math.max((landing(j) - 1) * intervalDays + params.commissioningDays, day));
  }
  return {
    startDays,
    lastLandingDay,
    undividedStartDay: lastLandingDay + Math.max(params.commissioningDays, work.stripDays + work.sharedDays)
  };
}

/** Days of full output the trains have run by `tDays`: two of four trains running for ten days count as five. */
export function outputDaysBy(startDays: readonly number[], tDays: number): number {
  let total = 0;
  for (const start of startDays) total += Math.max(0, tDays - start);
  return total / startDays.length;
}

/** When the trains reach `outputDays` days of full output; the inverse of `outputDaysBy` [day]. */
export function dayAtOutput(startDays: readonly number[], outputDays: number): number {
  let started = 0;
  let day = startDays[0] ?? 0;
  let reached = 0;
  for (const start of startDays) {
    const rate = started / startDays.length;
    if (started > 0 && reached + rate * (start - day) >= outputDays) break;
    reached += rate * (start - day);
    day = start;
    started += 1;
  }
  return day + ((outputDays - reached) * startDays.length) / started;
}
