import { PHYSICAL_CONSTANTS } from "../constants";
import type { HaulPlan, SimParams } from "../types";
import { launchMassPerMissionKg, payloadPerMissionKg } from "./logistics";
import { makesLanderFuel, sortiePropellantKg } from "./refuel";
import { outputDaysBy } from "./trains";

/** Landings hauled one by one, enough for 83 years at the fastest cadence; a near-empty lander can need millions. */
const MAX_HAULED_LANDINGS = 1000;

/**
 * Delivery by a lander refuelled at the plant. Launch vehicles stop in the
 * staging orbit, and the reusable lander climbs empty, takes a load of cargo,
 * and lands it, all on propellant loaded on the surface. A plant that makes no
 * fuel needs it from Earth, landed as part of the cargo.
 */
export interface HaulTerms {
  /** launch mass per kg delivered to the staging orbit [kg in LEO/kg] */
  orbitLeoPerKg: number;
  /** cargo each flight lands, after the fuel it brings for the next one [kg] */
  netCargoKg: number;
  /** [kg] */
  propellantPerFlightKg: number;
  /** fuel from Earth per flight [kg] */
  earthFuelPerFlightKg: number;
  /** launch mass per kg of net cargo landed [kg in LEO/kg] */
  leoPerLandedKg: number;
  /** the plant's oxygen and fuel burned per kg of net cargo landed [kg/kg] */
  o2PerKg: number;
  fuelPerKg: number;
  /** the lander itself, sent empty with Earth propellant for its first descent [kg in LEO] */
  landerLeoKg: number;
}

/** Launch mass per kg delivered to the staging orbit [kg in LEO/kg]; null when nothing arrives. */
export function orbitLeoPerKg(params: SimParams): number | null {
  const payloadKg =
    params.M0leo * Math.exp(-(params.dvTotal - params.dvDescent) / (params.IspLander * PHYSICAL_CONSTANTS.g0.value)) -
    params.MdryLander -
    params.MresidProp;
  return payloadKg > 0 && params.etaPack > 0 ? params.M0leo / (params.etaPack * payloadKg) : null;
}

/**
 * Null when a flight lands nothing net, or costs as much launch mass as an
 * expendable landing. The stage that lands `payloadPerMissionKg` for M0leo is
 * the one that stops short, so it needs dvTotal less the landing.
 */
export function haulTerms(params: SimParams): HaulTerms | null {
  const landing = launchMassPerMissionKg(params) / (params.etaPack * payloadPerMissionKg(params));
  if (!(landing > 0)) return null;
  const flight = sortiePropellantKg({ ...params, McargoUp: 0 });
  const earthFuelPerFlightKg = makesLanderFuel(params) ? 0 : flight.fuelKg;
  const netCargoKg = params.McargoDown - earthFuelPerFlightKg;
  if (netCargoKg <= 0) return null;
  const orbit = orbitLeoPerKg(params);
  if (orbit === null) return null;
  const leoPerLandedKg = (orbit * params.McargoDown) / netCargoKg;
  if (leoPerLandedKg >= landing) return null;
  return {
    orbitLeoPerKg: orbit,
    netCargoKg,
    propellantPerFlightKg: flight.totalKg,
    earthFuelPerFlightKg,
    leoPerLandedKg,
    o2PerKg: flight.oxidizerKg / netCargoKg,
    fuelPerKg: makesLanderFuel(params) ? flight.fuelKg / netCargoKg : 0,
    landerLeoKg: orbit * (params.MdryReusable + sortiePropellantKg({ ...params, McargoDown: 0 }).descentKg)
  };
}

/** One component of the plant's output: what it makes at full output, what a demand takes first, and what hauling burns. */
export interface HaulStream {
  /** [kg/day] */
  supplyKgPerDay: number;
  /** [kg/day] */
  needKgPerDay: number;
  /** per kg of net cargo [kg/kg] */
  perKg: number;
}

export interface HaulSchedule {
  startDays: readonly number[];
  nMissions: number;
  landingIntervalDays: number;
  /** cargo of landing `i`, from 0, that is charged [kg] */
  loadKg: (index: number) => number;
  /** spares and feed landed per day of full output [kg/day] */
  supplyKgPerDay: number;
}

/**
 * What the refuelled lander hauls. Spares and feed come first, at the rate the
 * plant uses them. Each plant landing after the first product then takes what
 * was made since the last one, and an expendable lander brings the rest. A
 * demand's sorties are served before either: the cargo hauled never draws on
 * more than the plant has made beyond their need since it started.
 */
export function planHaul(
  streams: readonly HaulStream[],
  /** days between a demand's sorties; null without one */
  sortieIntervalDays: number | null,
  { startDays, nMissions, landingIntervalDays, loadKg, supplyKgPerDay }: HaulSchedule
): HaulPlan {
  const first = startDays[0] ?? 0;
  const perSupplyKg = (stream: HaulStream): number => supplyKgPerDay * stream.perKg;
  const supplyShare =
    supplyKgPerDay > 0
      ? Math.max(0, Math.min(1, ...streams.map((stream) => (stream.supplyKgPerDay - stream.needKgPerDay) / perSupplyKg(stream))))
      : 0;
  const suppliesTakeAll = supplyKgPerDay > 0 && supplyShare < 1;
  // While trains are starting, sorties may take everything; spares wait for the first one after full output.
  const rampDays = (startDays[startDays.length - 1] ?? first) - first;
  const supplyFromOutputDays =
    sortieIntervalDays === null || rampDays <= 0
      ? 0
      : outputDaysBy(startDays, first + Math.ceil(rampDays / sortieIntervalDays) * sortieIntervalDays);
  const landingKg: number[] = [];
  let hauledKg = 0;
  let before = first;
  const firstLanding = Math.floor(first / landingIntervalDays) + 1;
  for (let i = firstLanding; i < Math.min(nMissions, firstLanding + MAX_HAULED_LANDINGS); i += 1) {
    const day = i * landingIntervalDays;
    const made = outputDaysBy(startDays, day);
    const sinceLast = made - outputDaysBy(startDays, before);
    let cargoKg = loadKg(i);
    for (const stream of streams) {
      // Without a demand, spares come first; when they outrun the product they leave nothing.
      const free =
        sortieIntervalDays !== null ? stream.supplyKgPerDay : suppliesTakeAll ? 0 : stream.supplyKgPerDay - supplyShare * perSupplyKg(stream);
      const spare = Math.min(free * sinceLast, free * made - stream.needKgPerDay * (day - first) - hauledKg * stream.perKg);
      cargoKg = Math.min(cargoKg, Math.max(0, spare) / stream.perKg);
    }
    landingKg.push(cargoKg);
    hauledKg += cargoKg;
    before = day;
  }
  return {
    supplyShare,
    supplyFromOutputDays,
    firstLanding,
    landingKg
  };
}

/** Plant cargo the refuelled lander has landed once `landers` landings are down [kg]. */
export function hauledBy(plan: HaulPlan, landers: number): number {
  let total = 0;
  for (let k = 0; k < Math.min(plan.landingKg.length, landers - plan.firstLanding); k += 1) total += plan.landingKg[k] ?? 0;
  return total;
}
