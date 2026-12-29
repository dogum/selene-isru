import { PHYSICAL_CONSTANTS } from "../constants";
import { dayAtOutput, outputDaysBy } from "./trains";
import type { CampaignResult, RefuelResult, SimParams, StorageInventory, Warning } from "../types";

const DAYS_PER_YEAR = 365;

/**
 * Refuelling demand: a reusable lander based at the plant flies
 * `sortiesPerYear` round trips to a staging orbit, loading all its propellant
 * on the surface. It climbs with `McargoUp` and the propellant for its return,
 * then lands with `McargoDown`. It burns oxygen with hydrogen or methane. The
 * plant's oxygen, and its fuel where it makes that, supply the load at the
 * engine's mixture ratio; Earth supplies the rest.
 */
export interface SortiePropellant {
  /** [kg] */
  descentKg: number;
  /** [kg] */
  ascentKg: number;
  /** [kg] */
  totalKg: number;
  /** [kg] */
  oxidizerKg: number;
  /** [kg] */
  fuelKg: number;
}

/** The reusable lander's specific impulse [s] and oxygen over fuel [kg/kg]. */
export function landerEngine(params: SimParams): { isp: number; mixtureRatio: number } {
  return params.landerFuel === "methane"
    ? { isp: params.IspMethalox, mixtureRatio: params.mixtureRatioMethalox }
    : { isp: params.IspReusable, mixtureRatio: params.mixtureRatio };
}

type LanderPlant = Pick<SimParams, "site" | "landerFuel" | "enableSabatier" | "polarProduct">;

/** Whether the plant makes the lander's fuel: hydrogen in polar propellant mode, methane from the Sabatier loop. */
export function makesLanderFuel(params: LanderPlant): boolean {
  if (params.site !== "polar") return false;
  return params.landerFuel === "methane" ? params.enableSabatier : !params.enableSabatier && params.polarProduct === "propellant";
}

/**
 * Whether the plant can supply the lander at all: every soil plant and a polar
 * plant that splits its water make oxygen. The Sabatier loop spends its
 * hydrogen, so it serves methane landers only.
 */
export function fuelsLander(params: LanderPlant): boolean {
  return params.site !== "polar" || makesLanderFuel(params) || (!params.enableSabatier && params.polarProduct === "propellant");
}

/** Ideal rocket equation, two legs, all propellant loaded on the surface. */
export function sortiePropellantKg(params: SimParams): SortiePropellant {
  const { isp, mixtureRatio } = landerEngine(params);
  const exhaustVelocity = isp * PHYSICAL_CONSTANTS.g0.value;
  const descentKg =
    (params.MdryReusable + params.McargoDown) * (Math.exp(params.dvDescent / exhaustVelocity) - 1);
  const ascentKg =
    (params.MdryReusable + params.McargoUp + descentKg) * (Math.exp(params.dvAscent / exhaustVelocity) - 1);
  const totalKg = descentKg + ascentKg;
  return {
    descentKg,
    ascentKg,
    totalKg,
    oxidizerKg: (totalKg * mixtureRatio) / (1 + mixtureRatio),
    fuelKg: totalKg / (1 + mixtureRatio)
  };
}

/** Product the plant can offer the demand at full availability, after storage losses [kg/day]. */
export interface RefuelSupply {
  o2KgPerDay: number;
  /** the lander's fuel; 0 where the plant makes none */
  fuelKgPerDay: number;
  /** hydrogen or methane this lander does not burn */
  otherKgPerDay: number;
}

export function simulateRefuel(
  params: SimParams,
  sortie: SortiePropellant,
  supply: RefuelSupply
): { refuel: RefuelResult; warnings: Warning[] } {
  const demandO2KgPerDay = (sortie.oxidizerKg * params.sortiesPerYear) / DAYS_PER_YEAR;
  const demandFuelKgPerDay = (sortie.fuelKg * params.sortiesPerYear) / DAYS_PER_YEAR;
  const availableO2 = supply.o2KgPerDay * params.plantAvailability;
  const availableFuel = supply.fuelKgPerDay * params.plantAvailability;
  // Each component is used up to its own demand; Earth makes up either shortfall.
  const isruO2KgPerDay = Math.min(availableO2, demandO2KgPerDay);
  const isruFuelKgPerDay = Math.min(availableFuel, demandFuelKgPerDay);
  const usedKgPerDay = isruO2KgPerDay + isruFuelKgPerDay;
  const demandKgPerDay = demandO2KgPerDay + demandFuelKgPerDay;

  const warnings: Warning[] = [];
  if (sortie.totalKg > params.MtankReusable) {
    warnings.push({
      id: "refuel-tank-exceeded",
      severity: "caution",
      module: "refuel",
      message: "A sortie needs more propellant than the reusable lander's tanks hold; the demand assumes the load fits.",
      value: sortie.totalKg,
      limit: params.MtankReusable
    });
  }

  return {
    refuel: {
      descentPropellantKg: sortie.descentKg,
      ascentPropellantKg: sortie.ascentKg,
      propellantPerSortieKg: sortie.totalKg,
      oxidizerPerSortieKg: sortie.oxidizerKg,
      fuelPerSortieKg: sortie.fuelKg,
      demandO2KgPerDay,
      demandFuelKgPerDay,
      supplyO2KgPerDay: availableO2,
      supplyFuelKgPerDay: availableFuel,
      isruO2KgPerDay,
      isruFuelKgPerDay,
      isruShare: demandKgPerDay > 0 ? usedKgPerDay / demandKgPerDay : 0,
      earthPropellantKgPerYear: (demandKgPerDay - usedKgPerDay) * DAYS_PER_YEAR,
      surplusKgPerDay: availableO2 + availableFuel - usedKgPerDay + supply.otherKgPerDay * params.plantAvailability,
      oxidizerSortiesPerYear: sortie.oxidizerKg > 0 ? (availableO2 * DAYS_PER_YEAR) / sortie.oxidizerKg : 0,
      fuelSortiesPerYear: sortie.fuelKg > 0 ? (availableFuel * DAYS_PER_YEAR) / sortie.fuelKg : 0,
      usedKgPerDay,
      sortieIntervalDays: DAYS_PER_YEAR / params.sortiesPerYear
    },
    warnings
  };
}

/** A result carrying the demand and the stores: `SimResult` satisfies it. */
export interface RefuelSource {
  campaign: Pick<CampaignResult, "firstProductDay" | "campaignEndDay" | "trainStartDays">;
  cryo: { inventories: readonly Pick<StorageInventory, "role" | "stream" | "reserveInventoryKg">[] };
  refuel: RefuelResult | null;
}

export interface RefuelTimelinePoint {
  /** days from the first landing [day] */
  tDays: number;
  /** LOX in store [kg] */
  o2Kg: number;
  /** the lander's fuel in store; 0 when the plant makes none [kg] */
  fuelKg: number;
  /** what happens at this time, or "" */
  event: string;
}

/** Sorties drawn on the stores; enough to show the pattern settle. */
const MIN_HORIZON_DAYS = 2 * DAYS_PER_YEAR;
const HORIZON_SORTIES = 3;

/**
 * Tank drawdown: from production start (empty stores), each store fills at the
 * plant's rate after downtime (its running trains' share of it) up to its
 * capacity, and every 365 /
 * `sortiesPerYear` days a sortie draws its load or whatever is there. Earth
 * supplies any shortfall. The store holds at least one sortie's load, so over
 * whole sorties the draw averages the demand's use of the plant.
 */
export function refuelTimeline(params: SimParams, source: RefuelSource): RefuelTimelinePoint[] {
  const { refuel, campaign } = source;
  if (refuel === null) return [];
  const loads = [refuel.oxidizerPerSortieKg, refuel.fuelPerSortieKg];
  const rates = [refuel.supplyO2KgPerDay, refuel.supplyFuelKgPerDay];
  const capacities = storeCapacitiesKg(params, source, loads, rates);
  const interval = refuel.sortieIntervalDays;
  const operatingDays = campaign.campaignEndDay - campaign.firstProductDay;
  const horizon = Math.min(operatingDays, Math.max(MIN_HORIZON_DAYS, HORIZON_SORTIES * interval));
  const sorties = Math.floor(horizon / interval + 1e-9);
  const stores = loads.map((load, index) => ({ rate: rates[index] ?? 0, load, capacity: capacities[index] ?? load, level: 0 }));
  const points: RefuelTimelinePoint[] = [];
  const add = (t: number, levels: number[], event: string): void => {
    points.push({ tDays: campaign.firstProductDay + t, o2Kg: levels[0] ?? 0, fuelKg: levels[1] ?? 0, event });
  };
  add(0, [0, 0], "production start");
  const first = campaign.firstProductDay;
  const starts = campaign.trainStartDays;
  const ramp = (starts[starts.length - 1] ?? first) - first;
  // Days of full output between two times; past the ramp, the days themselves.
  const madeDays = (from: number, to: number): number =>
    ramp <= 0 || from >= ramp ? to - from : outputDaysBy(starts, first + to) - outputDaysBy(starts, first + from);
  const fillDay = (from: number, days: number): number =>
    ramp <= 0 || from >= ramp ? from + days : dayAtOutput(starts, outputDaysBy(starts, first + from) + days) - first;
  for (let k = 0; k <= sorties; k += 1) {
    const start = k * interval;
    const end = Math.min((k + 1) * interval, horizon);
    if (end <= start) break;
    // A store that fills before the next sortie levels off there.
    const fills = stores
      .map((store) => (store.rate > 0 && store.level < store.capacity ? fillDay(start, (store.capacity - store.level) / store.rate) : Infinity))
      .filter((t) => t < end - 1e-9)
      .map((t) => ({ t, event: "store full" }));
    // Filling speeds up as each later train starts.
    const joins = starts
      .map((day, index) => ({ t: day - first, event: `train ${index + 1} starts`, repeat: day === starts[index - 1] }))
      .filter(({ t, repeat }) => ramp > 0 && !repeat && t > 0 && t >= start && t < end - 1e-9);
    for (const { t, event } of [...fills, ...joins].sort((a, b) => a.t - b.t)) {
      add(t, stores.map((store) => Math.min(store.capacity, store.level + store.rate * madeDays(start, t))), event);
    }
    for (const store of stores) store.level = Math.min(store.capacity, store.level + store.rate * madeDays(start, end));
    if (end < (k + 1) * interval) {
      add(end, stores.map((store) => store.level), "");
      break;
    }
    add(end, stores.map((store) => store.level), `before sortie ${k + 1}`);
    for (const store of stores) store.level -= Math.min(store.level, store.load);
    add(end, stores.map((store) => store.level), `sortie ${k + 1}`);
  }
  return points;
}

/**
 * Capacity of the oxygen and fuel stores [kg]. Auto storage keeps LOX and
 * the fuel in stores of their own. A one-stream what-if store holds the plant's
 * whole product, so its capacity is shared between the components the plant
 * makes in proportion to their sortie loads, which keeps each at least one
 * load. Neither is ever less than its load.
 */
function storeCapacitiesKg(params: SimParams, source: RefuelSource, loads: number[], rates: number[]): number[] {
  if (params.storageStream === "auto") {
    return (["lox", params.landerFuel === "methane" ? "lch4" : "lh2"] as const).map((stream, index) => {
      const store = source.cryo.inventories.find((inventory) => inventory.role === "product" && inventory.stream === stream);
      return Math.max(loads[index] ?? 0, store === undefined ? 0 : store.reserveInventoryKg);
    });
  }
  const sharedKg = source.cryo.inventories
    .filter((inventory) => inventory.role === "product" || inventory.role === "custom")
    .reduce((total, inventory) => total + inventory.reserveInventoryKg, 0);
  const madeLoadKg = loads.reduce((total, load, index) => total + ((rates[index] ?? 0) > 0 ? load : 0), 0);
  return loads.map((load, index) =>
    (rates[index] ?? 0) > 0 && madeLoadKg > 0 ? Math.max(load, (sharedKg * load) / madeLoadKg) : load
  );
}
