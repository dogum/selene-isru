import { haulTerms, hauledBy, planHaul, type HaulStream } from "./haul";
import { depotFlight } from "./depot";
import { launchMassPerMissionKg } from "./logistics";
import type { RefuelSupply } from "./refuel";
import { dayAtOutput, outputDaysBy, planTrains } from "./trains";
import type { CampaignResult, DepotResult, HaulPlan, HaulResult, RefuelResult, SimParams, Warning } from "../types";

const DAYS_PER_YEAR = 365;
/** Landings marked one by one; beyond this the grid samples show the staircase. */
const MAX_LANDING_EVENTS = 100;
/** Sorties marked one by one: weekly for 20 years, with room for a ramp before them. */
const MAX_SORTIE_EVENTS = 1200;
/** Regular samples per timeline, whatever step was asked for. */
const MAX_SAMPLES = 2000;

/**
 * Campaign mass ledger. Everything is counted in one currency, mass in low
 * Earth orbit [kg], so spend and return compare directly:
 *
 *   spent(t) = M0leo × (infrastructure landers arrived by t)       [dedicated]
 *            or (M0leo / lander capacity) × plant mass landed by t  [shared]
 *            + (M0leo / lander capacity) × (spares + imported feed) landed by t
 *   saved(t) = gearRatio × product used by t; a depot's tankers set their own ratio
 *
 * Landers arrive at the cadence `landingsPerYear` from day 0, each carrying up
 * to one lander capacity of plant. Production starts once the last one has
 * landed and commissioning is done, or train by train when the plant is built
 * in `nPlantTrains`, and runs until `missionYears` after an undivided plant
 * would have started, at the plant's product rate × `plantAvailability`. Spares
 * (`sparesFracPerYear` of the landed plant per year) and any imported process
 * feed (the Sabatier loop's CO2, which has no lunar source in this model)
 * ride as a mass share of other cargo. Without a demand, every kilogram
 * delivered counts as used; a refuelling demand uses only what it needs, and
 * only when a sortie burns it: every `sortieIntervalDays` from production
 * start, each sortie drawing that interval's use. With `deliveryLander`
 * refuelled, what lands after the first product comes down from orbit on the
 * plant's own propellant (`haul.ts`): less launch mass spent, and less product
 * to credit. Times are days from the first landing.
 */
export interface CampaignOutput extends CampaignResult {
  haul: HaulResult | null;
  depot: DepotResult | null;
  warnings: Warning[];
}

/** Cumulative ledger at one time. */
export interface CampaignPoint {
  /** [day] */
  tDays: number;
  /** infrastructure landers arrived */
  landers: number;
  /** [kg] */
  landedMassKg: number;
  /** product delivered [kg] */
  productKg: number;
  /** product used, which the ledger credits [kg] */
  usedKg: number;
  /** [kg in LEO] */
  leoMassSpentKg: number;
  /** [kg in LEO] */
  leoMassSavedKg: number;
}

/** The logistics terms the ledger is built on; `SimResult["logistics"]` satisfies it. */
export interface CampaignBasis {
  totalInfraMassKg: number;
  nMissions: number;
  payloadPerMissionKg: number;
}

/** What the running plant delivers and consumes from Earth. */
export interface CampaignFlows {
  /** product delivered at full availability [kg/day] */
  productKgPerDay: number;
  /** process feed that must be landed [kg/day] */
  importedFeedKgPerDay: number;
  /** product a demand uses, after downtime; null when every kg delivered is used [kg/day] */
  usedKgPerDay: number | null;
  /** days between the demand's sorties; null without a demand [day] */
  sortieIntervalDays: number | null;
  /** the fleet's initial overburden strip, run alongside commissioning [day] */
  initialStripDays: number;
  /** the fleet digging a buried reactor's hole, before the strip; 0 when absent [day] */
  reactorEarthworkDays?: number;
  /** landing zones, berms, and habitat cover dug before the first product [day] */
  sitePrepDays?: number;
  /** landed mass every production train needs before it can run [kg] */
  sharedMassKg: number;
  /** the demand, whose sorties take less while only some trains run; null without one */
  refuel: DemandRates | null;
  /** parts from Earth the plant's metal replaces [kg/yr] */
  metalLandedSavedKgPerYear: number;
  /** what the plant offers its lander at full availability; null when it makes no propellant for it [kg/day] */
  landerSupply: RefuelSupply | null;
}

/** What the plant offers a demand and what the demand can take, by component. */
export type DemandRates = Pick<RefuelResult, "supplyO2KgPerDay" | "supplyFuelKgPerDay" | "demandO2KgPerDay" | "demandFuelKgPerDay">;

/**
 * Product the first `sorties` sorties burned [kg]. Each takes what the trains
 * made of a component since the last one, up to its load. Output only grows as
 * trains start, so the sorties short of a component come first: their draw is
 * all that was made of it.
 */
function usedBySortie(
  sorties: number,
  intervalDays: number,
  startDays: readonly number[],
  usedKgPerDay: number,
  demand: DemandRates | null
): number {
  const first = startDays[0] ?? 0;
  const rampDays = (startDays[startDays.length - 1] ?? 0) - first;
  // A plant that cannot be landed uses nothing, whatever the demand was offered.
  if (rampDays <= 0 || demand === null || usedKgPerDay <= 0) return sorties * (usedKgPerDay * intervalDays);
  const outputBy = (sortie: number): number => outputDaysBy(startDays, first + sortie * intervalDays);
  const component = (supply: number, need: number): number => {
    if (supply <= need) return supply * outputBy(sorties);
    let short = 0;
    let met = Math.ceil(rampDays / intervalDays) + 1;
    while (met - short > 1) {
      const middle = Math.floor((short + met) / 2);
      if (supply * (outputBy(middle) - outputBy(middle - 1)) < need * intervalDays) short = middle;
      else met = middle;
    }
    return supply * outputBy(Math.min(sorties, short)) + need * intervalDays * Math.max(0, sorties - short);
  };
  return component(demand.supplyO2KgPerDay, demand.demandO2KgPerDay) + component(demand.supplyFuelKgPerDay, demand.demandFuelKgPerDay);
}

function capacityKg(params: SimParams, basis: CampaignBasis): number {
  return params.etaPack * basis.payloadPerMissionKg;
}

/** Sorties flown in `operatingDays`; tolerance so a sortie at its own time counts. */
function sortiesBy(operatingDays: number, intervalDays: number): number {
  return Math.floor(operatingDays / intervalDays + 1e-9);
}

/** Days between infrastructure landings. */
function landingIntervalDays(params: SimParams): number {
  return DAYS_PER_YEAR / params.landingsPerYear;
}

export function simulateCampaign(params: SimParams, basis: CampaignBasis, flows: CampaignFlows): CampaignOutput {
  const capacity = capacityKg(params, basis);
  // A lander that lands nothing deploys no plant: the ledger stays empty.
  const deployable = capacity > 0;
  const leoMassPerLandedKg = deployable ? launchMassPerMissionKg(params) / capacity : 0;
  // The fleet prepares the site, digs a buried reactor's hole, and strips the first overburden while
  // the plant is commissioned; production waits for whichever finishes last.
  const sharedMassKg = Math.min(basis.totalInfraMassKg, flows.sharedMassKg);
  const plan = planTrains(params, basis.totalInfraMassKg, sharedMassKg, capacity, basis.nMissions, {
    sharedDays: (flows.reactorEarthworkDays ?? 0) + (flows.sitePrepDays ?? 0),
    stripDays: flows.initialStripDays
  });
  const { startDays } = plan;
  const deploymentDays = plan.lastLandingDay;
  const firstProductDay = startDays[0] ?? plan.undividedStartDay;
  const fullProductionDay = startDays[startDays.length - 1] ?? plan.undividedStartDay;
  // The plant's life is counted from when all of it could run, so trains only add output before that.
  const missionDays = params.missionYears * DAYS_PER_YEAR;
  const campaignEndDay = plan.undividedStartDay + missionDays;
  /** days of full output over the campaign */
  const operatingDays = startDays.length === 1 ? missionDays : outputDaysBy(startDays, campaignEndDay);
  const deliveredKgPerDay = deployable ? flows.productKgPerDay * params.plantAvailability : 0;
  const sortieIntervalDays = flows.usedKgPerDay === null ? null : flows.sortieIntervalDays;
  // A refuelled delivery lander needs a plant that makes its propellant.
  const terms =
    params.deliveryLander === "refuelled" && flows.landerSupply !== null && deliveredKgPerDay > 0
      ? haulTerms(params)
      : null;
  // A demand's lander is already at the plant; otherwise one is sent, and needs spares of its own.
  const demand = flows.refuel;
  // Tankers that sell the product in orbit replace the gear ratio with what they leave there.
  const sellsToDepot = params.refuelDemand === "depot" && flows.landerSupply !== null;
  const flight = sellsToDepot && deliveredKgPerDay > 0 ? depotFlight(params) : null;
  const creditPerProductKg = !sellsToDepot ? params.gearRatio : flight === null ? 0 : flight.leoSavedPerProductKg;
  const tankersFor = (flightsPerYear: number): number => Math.ceil(flightsPerYear / params.depotFlightsPerTanker - 1e-9);
  const salesTankers = flight === null ? 0 : tankersFor((deliveredKgPerDay * DAYS_PER_YEAR) / flight.productPerFlightKg);
  /** no lander is at the plant yet, so hauling has to send one */
  const sendsLander = demand === null && flight === null;
  const plantSparesKgPerYear = deployable ? params.sparesFracPerYear * basis.totalInfraMassKg : 0;
  const resupplyWith = (count: number): number =>
    plantSparesKgPerYear +
    (terms !== null && sendsLander ? params.sparesFracPerYear * params.MdryReusable : 0) +
    (flight === null ? 0 : params.sparesFracPerYear * count * flight.tankerDryKg);
  // Feed is consumed with production, so downtime reduces it too.
  const feedKgPerYear = deployable ? flows.importedFeedKgPerDay * params.plantAvailability * DAYS_PER_YEAR : 0;
  const suppliesWith = (count: number): number => (resupplyWith(count) + feedKgPerYear) / DAYS_PER_YEAR;
  const streams: HaulStream[] =
    terms === null
      ? []
      : demand === null
        ? [
            { supplyKgPerDay: (flows.landerSupply?.o2KgPerDay ?? 0) * params.plantAvailability, needKgPerDay: 0, perKg: terms.o2PerKg },
            ...(terms.fuelPerKg > 0
              ? [{ supplyKgPerDay: (flows.landerSupply?.fuelKgPerDay ?? 0) * params.plantAvailability, needKgPerDay: 0, perKg: terms.fuelPerKg }]
              : [])
          ]
        : [
            { supplyKgPerDay: demand.supplyO2KgPerDay, needKgPerDay: demand.demandO2KgPerDay, perKg: terms.o2PerKg },
            ...(terms.fuelPerKg > 0
              ? [{ supplyKgPerDay: demand.supplyFuelKgPerDay, needKgPerDay: demand.demandFuelKgPerDay, perKg: terms.fuelPerKg }]
              : [])
          ];
  const haulWith = (count: number): HaulPlan | null =>
    terms === null
      ? null
      : planHaul(streams, demand === null ? null : sortieIntervalDays, {
          startDays,
          nMissions: basis.nMissions,
          landingIntervalDays: landingIntervalDays(params),
          // A dedicated landing is charged whole, so the refuelled lander replaces a whole one.
          loadKg: (index) =>
            params.deploymentManifest === "shared" ? Math.min(capacity, basis.totalInfraMassKg - index * capacity) : capacity,
          supplyKgPerDay: suppliesWith(count)
        });
  const productPerCargoKg = terms === null ? 0 : terms.o2PerKg + terms.fuelPerKg;
  let tankers = salesTankers;
  let haulPlan = haulWith(tankers);
  if (flight !== null && terms !== null) {
    // Hauled cargo takes flights too, more of them than the sales it displaces, and each tanker added needs spares of
    // its own. The fleet covers the busiest stretch between plant landings; it only grows, and output bounds it.
    for (;;) {
      const plan = haulPlan;
      if (plan === null) break;
      const busiest = Math.max(0, ...plan.landingKg) / landingIntervalDays(params) + plan.supplyShare * suppliesWith(tankers);
      const soldKgPerDay = Math.max(0, deliveredKgPerDay - busiest * productPerCargoKg);
      const needed = tankersFor((busiest / terms.netCargoKg + soldKgPerDay / flight.productPerFlightKg) * DAYS_PER_YEAR);
      if (needed <= tankers) break;
      tankers = needed;
      haulPlan = haulWith(tankers);
    }
  }
  const tankersLeoKg = flight === null ? 0 : tankers * flight.tankerLeoKg;
  const resupplyKgPerYear = resupplyWith(tankers);
  const suppliesKgPerDay = suppliesWith(tankers);
  /** launch mass each hauled kg saves [kg in LEO/kg] */
  const haulSaving = terms === null ? 0 : leoMassPerLandedKg - terms.leoPerLandedKg;
  const plantHauledKg = haulPlan === null ? 0 : hauledBy(haulPlan, basis.nMissions);
  const suppliesHauledKgPerDay = haulPlan === null ? 0 : haulPlan.supplyShare * suppliesKgPerDay;
  const landerLeoKg = terms !== null && sendsLander && plantHauledKg + suppliesHauledKgPerDay > 0 ? terms.landerLeoKg : 0;
  // Only product something uses saves launch mass; without a demand, hauling takes its propellant from the credited product.
  // Spares that take one component whole can still leave some of the other; a remainder the size of rounding is none.
  const leftKgPerDay = deliveredKgPerDay - suppliesHauledKgPerDay * productPerCargoKg;
  const spareProductKgPerDay = leftKgPerDay > 1e-9 * deliveredKgPerDay ? leftKgPerDay : 0;
  const usedKgPerDay = deployable && (!sellsToDepot || flight !== null) ? (flows.usedKgPerDay ?? spareProductKgPerDay) : 0;

  const plantLeoKg =
    params.deploymentManifest === "shared"
      ? leoMassPerLandedKg * basis.totalInfraMassKg
      : basis.nMissions * launchMassPerMissionKg(params);
  const infraLeoKg = (haulPlan === null ? plantLeoKg : plantLeoKg - haulSaving * plantHauledKg + landerLeoKg) + tankersLeoKg;
  const savedPerDay = creditPerProductKg * usedKgPerDay;
  // Metal replaces landed parts, worth what landing the next kilogram costs.
  const metalLeoPerDay =
    !deployable || flows.metalLandedSavedKgPerYear === 0
      ? 0
      : ((haulPlan !== null && terms !== null && haulPlan.supplyShare >= 1 ? terms.leoPerLandedKg : leoMassPerLandedKg) *
          flows.metalLandedSavedKgPerYear) /
        DAYS_PER_YEAR;
  const expendableLeoPerDay = (leoMassPerLandedKg * (resupplyKgPerYear + feedKgPerYear)) / DAYS_PER_YEAR;
  /** at full output, once the refuelled lander brings its share [kg in LEO/day] */
  const resupplyLeoPerDay = haulPlan === null ? expendableLeoPerDay : expendableLeoPerDay - haulSaving * suppliesHauledKgPerDay;
  const resupplyLeoBy = (outputDays: number): number =>
    haulPlan === null
      ? expendableLeoPerDay * outputDays
      : suppliesLeoKg(expendableLeoPerDay, haulSaving * suppliesHauledKgPerDay, haulPlan.supplyFromOutputDays, outputDays);

  const cumulativeProductKg = deliveredKgPerDay * operatingDays;
  const operatingYears = startDays.length === 1 ? params.missionYears : operatingDays / DAYS_PER_YEAR;
  const landedMassKg = deployable ? basis.totalInfraMassKg + (resupplyKgPerYear + feedKgPerYear) * operatingYears : 0;
  const leoMassSpentKg = infraLeoKg + resupplyLeoBy(operatingDays);
  let cumulativeUsedKg: number;
  let leoMassSavedKg: number;
  let paybackDays: number | null;
  if (sortieIntervalDays === null) {
    // Every plant landing comes before payback can, so what hauling them burned is simply owed.
    const burnedKg = productPerCargoKg * plantHauledKg;
    const owedKg = haulPlan === null ? infraLeoKg : infraLeoKg + creditPerProductKg * burnedKg;
    cumulativeUsedKg = haulPlan === null ? usedKgPerDay * operatingDays : usedKgPerDay * operatingDays - burnedKg;
    leoMassSavedKg = (haulPlan === null ? savedPerDay * operatingDays : creditPerProductKg * cumulativeUsedKg) + metalLeoPerDay * operatingDays;
    // Trains can earn before the last lander is paid for, but payback is on the whole plant.
    paybackDays =
      savedPerDay + metalLeoPerDay > resupplyLeoPerDay
        ? Math.max(deploymentDays, dayAtOutput(startDays, owedKg / (savedPerDay + metalLeoPerDay - resupplyLeoPerDay)))
        : null;
  } else {
    // Saved launch mass arrives a sortie at a time, while spares and metal
    // accrue daily, so payback falls on the first sortie that clears the spend,
    // unless metal gets there first.
    const usedPerSortieKg = usedKgPerDay * sortieIntervalDays;
    const usedBy = (sorties: number): number => usedBySortie(sorties, sortieIntervalDays, startDays, usedKgPerDay, flows.refuel);
    cumulativeUsedKg = deployable ? usedBy(sortiesBy(campaignEndDay - firstProductDay, sortieIntervalDays)) : 0;
    leoMassSavedKg = creditPerProductKg * cumulativeUsedKg + (deployable ? metalLeoPerDay * operatingDays : 0);
    const netPerSortieKg = creditPerProductKg * usedPerSortieKg - (resupplyLeoPerDay - metalLeoPerDay) * sortieIntervalDays;
    const netBy = (sorties: number): number => {
      const outputDays = outputDaysBy(startDays, firstProductDay + sorties * sortieIntervalDays);
      return creditPerProductKg * usedBy(sorties) + metalLeoPerDay * outputDays - resupplyLeoBy(outputDays);
    };
    const rampDays = fullProductionDay - firstProductDay;
    const steadyFrom = rampDays > 0 && deployable ? Math.ceil(rampDays / sortieIntervalDays) : 0;
    const landed = Math.max(1, Math.ceil((deploymentDays - firstProductDay) / sortieIntervalDays - 1e-9));
    // A few trains can fill the sorties while spares are still small, so within the ramp the ledger may rise and then fall.
    let peak = steadyFrom;
    if (steadyFrom > 0 && netBy(steadyFrom) <= netBy(steadyFrom - 1)) {
      let rising = 0;
      while (peak - rising > 1) {
        const middle = Math.floor((rising + peak) / 2);
        if (netBy(middle) > netBy(middle - 1)) rising = middle;
        else peak = middle;
      }
      peak = rising;
    }
    let paying: number | null = null;
    if (landed <= peak && netBy(peak) >= infraLeoKg) {
      let short = landed - 1;
      paying = peak;
      while (paying - short > 1) {
        const middle = Math.floor((short + paying) / 2);
        if (netBy(middle) < infraLeoKg) short = middle;
        else paying = middle;
      }
    } else if (steadyFrom > 0 && netBy(landed) >= infraLeoKg) {
      paying = landed;
    } else if (netPerSortieKg > 0) {
      // Past the ramp every sortie earns the same.
      const earnedKg = steadyFrom > 0 ? netBy(steadyFrom) : 0;
      paying = Math.max(landed, steadyFrom + Math.max(1, Math.ceil((infraLeoKg - earnedKg) / netPerSortieKg - 1e-9)));
    }
    paybackDays = paying === null ? null : firstProductDay + paying * sortieIntervalDays;
    if (paying !== null && paybackDays !== null && metalLeoPerDay > resupplyLeoPerDay) {
      // Metal that outearns the spares lifts the ledger between sorties too, so it can clear the spend before that one.
      const owedKg = infraLeoKg - creditPerProductKg * usedBy(paying - 1);
      const hauledFrom = haulPlan === null ? 0 : haulPlan.supplyFromOutputDays;
      let outputDays = metalLeoPerDay > expendableLeoPerDay ? owedKg / (metalLeoPerDay - expendableLeoPerDay) : Infinity;
      if (haulPlan !== null && outputDays > hauledFrom) {
        outputDays = (owedKg + haulSaving * suppliesHauledKgPerDay * hauledFrom) / (metalLeoPerDay - resupplyLeoPerDay);
      }
      const since = Math.max(deploymentDays, firstProductDay + (paying - 1) * sortieIntervalDays);
      paybackDays = Math.min(paybackDays, Math.max(since, dayAtOutput(startDays, Math.max(0, outputDays))));
    }
  }

  const warnings: Warning[] = [];
  if (!deployable) {
    warnings.push({
      id: "lander-no-payload",
      severity: "alarm",
      module: "logistics",
      message: "The lander delivers no payload at these inputs, so the plant cannot be landed and the campaign ledger is empty.",
      value: basis.payloadPerMissionKg,
      limit: 0
    });
  }

  if (params.deliveryLander === "refuelled" && flows.landerSupply !== null && deliveredKgPerDay > 0) {
    if (terms === null) {
      warnings.push({
        id: "delivery-lander-no-gain",
        severity: "caution",
        module: "logistics",
        message: "A refuelled delivery lander would land no cargo beyond its own fuel, or save no launch mass, so cargo keeps landing the old way.",
        value: params.McargoDown,
        limit: 0
      });
    } else if (demand === null && terms.propellantPerFlightKg > params.MtankReusable) {
      warnings.push({
        id: "refuel-tank-exceeded",
        severity: "caution",
        module: "refuel",
        message: "A delivery flight needs more propellant than the reusable lander's tanks hold; the ledger assumes the load fits.",
        value: terms.propellantPerFlightKg,
        limit: params.MtankReusable
      });
    }
  }

  if (sellsToDepot && deliveredKgPerDay > 0) {
    if (flight === null) {
      warnings.push({
        id: "depot-no-gain",
        severity: "caution",
        module: "logistics",
        message: "A tanker would take more from the depot than it leaves there, so nothing is sold in orbit.",
        value: params.depotLoadKg,
        limit: 0
      });
    } else if (flight.propellantPerFlightKg > params.MtankReusable) {
      warnings.push({
        id: "refuel-tank-exceeded",
        severity: "caution",
        module: "refuel",
        message: "A depot flight needs more propellant than the reusable lander's tanks hold; the ledger assumes the load fits.",
        value: flight.propellantPerFlightKg,
        limit: params.MtankReusable
      });
    }
  }

  let depot: DepotResult | null = null;
  if (flight !== null) {
    const { tankerLeoKg: _sent, tankerDryKg: _dry, ...terms } = flight;
    const flightsPerYear = (usedKgPerDay * DAYS_PER_YEAR) / flight.productPerFlightKg;
    depot = {
      ...terms,
      flightsPerYear,
      tankers,
      haulTankers: tankers - salesTankers,
      tankersLeoKg,
      deliveredKgPerYear: flightsPerYear * flight.deliveredPerFlightKg,
      earthFuelKgPerYear: flightsPerYear * flight.earthFuelPerFlightKg
    };
  }

  let haul: HaulResult | null = null;
  if (terms !== null && haulPlan !== null) {
    const cargoKg = plantHauledKg + suppliesHauledKgPerDay * Math.max(0, operatingDays - haulPlan.supplyFromOutputDays);
    // What the lander costs: its trip out, its own spares, and the credit for what it burns when all product has a buyer.
    const landerSparesLeoKg = ((leoMassPerLandedKg * (resupplyKgPerYear - (sendsLander ? plantSparesKgPerYear : resupplyWith(salesTankers)))) / DAYS_PER_YEAR) * operatingDays;
    const extraTankersLeoKg = flight === null ? 0 : (tankers - salesTankers) * flight.tankerLeoKg;
    const forgoneLeoKg = demand === null ? creditPerProductKg * productPerCargoKg * cargoKg : 0;
    haul = {
      ...haulPlan,
      orbitLeoPerKg: terms.orbitLeoPerKg,
      leoPerLandedKg: terms.leoPerLandedKg,
      netCargoKg: terms.netCargoKg,
      propellantPerFlightKg: terms.propellantPerFlightKg,
      earthFuelPerFlightKg: terms.earthFuelPerFlightKg,
      productPerCargoKg,
      leoSavedPerProductKg: haulSaving / productPerCargoKg,
      landerLeoKg,
      cargoKg,
      flights: cargoKg / terms.netCargoKg,
      productBurnedKg: productPerCargoKg * cargoKg,
      netLeoGainKg: haulSaving * cargoKg - landerLeoKg - extraTankersLeoKg - landerSparesLeoKg - forgoneLeoKg
    };
  }

  return {
    haul,
    depot,
    metalLeoSavedKgPerYear: metalLeoPerDay * DAYS_PER_YEAR,
    creditPerProductKg,
    leoMassPerLandedKg,
    deploymentDays,
    firstProductDay,
    fullProductionDay,
    sharedMassFraction: basis.totalInfraMassKg > 0 ? sharedMassKg / basis.totalInfraMassKg : 0,
    trainStartDays: startDays,
    campaignEndDay,
    deliveredKgPerDay,
    usedKgPerDay,
    sortieIntervalDays,
    resupplyKgPerYear,
    feedKgPerYear,
    cumulativeProductKg,
    cumulativeUsedKg,
    landedMassKg,
    leoMassSpentKg,
    leoMassSavedKg,
    netLeoMassKg: leoMassSavedKg - leoMassSpentKg,
    returnRatio: leoMassSpentKg > 0 ? leoMassSavedKg / leoMassSpentKg : 0,
    paybackDays,
    paysBackInCampaign: paybackDays !== null && paybackDays <= campaignEndDay,
    warnings
  };
}

/** Launch mass of the spares and feed landed in the first `outputDays`, hauled for less from `fromDays` on [kg in LEO]. */
function suppliesLeoKg(expendablePerDay: number, savedPerDay: number, fromDays: number, outputDays: number): number {
  return expendablePerDay * outputDays - savedPerDay * Math.max(0, outputDays - fromDays);
}

function landersBy(params: SimParams, basis: CampaignBasis, tDays: number): number {
  if (tDays < 0 || basis.nMissions === 0) return 0;
  // Tolerance so a landing evaluated at its own time counts.
  return Math.min(basis.nMissions, Math.floor(tDays / landingIntervalDays(params) + 1e-9) + 1);
}

/** A result carrying the ledger: `SimResult` satisfies it. */
export interface CampaignSource {
  logistics: CampaignBasis;
  campaign: CampaignResult;
  refuel: DemandRates | null;
  haul: HaulResult | null;
  depot: DepotResult | null;
}

function ledgerAt(
  params: SimParams,
  { logistics: basis, campaign, refuel, haul, depot }: CampaignSource,
  tDays: number,
  landers: number,
  sortieOffset = 0
): CampaignPoint {
  const capacity = capacityKg(params, basis);
  const plantLandedKg = capacity > 0 ? Math.min(basis.totalInfraMassKg, landers * capacity) : 0;
  const sinceStartDays = Math.min(
    Math.max(0, tDays - campaign.firstProductDay),
    campaign.campaignEndDay - campaign.firstProductDay
  );
  const operatingDays =
    campaign.trainStartDays.length === 1
      ? sinceStartDays
      : outputDaysBy(campaign.trainStartDays, Math.min(tDays, campaign.campaignEndDay));
  const suppliesKg = ((campaign.resupplyKgPerYear + campaign.feedKgPerYear) * operatingDays) / DAYS_PER_YEAR;
  const productKg = campaign.deliveredKgPerDay * operatingDays;
  const plantHauledKg = haul === null ? 0 : hauledBy(haul, landers);
  const usedKg =
    campaign.sortieIntervalDays === null
      ? campaign.usedKgPerDay * operatingDays - (haul === null ? 0 : haul.productPerCargoKg * plantHauledKg)
      : usedBySortie(
          sortiesBy(sinceStartDays, campaign.sortieIntervalDays) + sortieOffset,
          campaign.sortieIntervalDays,
          campaign.trainStartDays,
          campaign.usedKgPerDay,
          refuel
        );
  // Grouped as simulateCampaign groups it, so the end point equals its total exactly.
  const plantLeoKg =
    params.deploymentManifest === "shared" ? campaign.leoMassPerLandedKg * plantLandedKg : landers * launchMassPerMissionKg(params);
  const expendableLeoPerDay = (campaign.leoMassPerLandedKg * (campaign.resupplyKgPerYear + campaign.feedKgPerYear)) / DAYS_PER_YEAR;
  let leoMassSpentKg = plantLeoKg + expendableLeoPerDay * operatingDays;
  if (haul !== null) {
    const haulSaving = campaign.leoMassPerLandedKg - haul.leoPerLandedKg;
    const suppliesHauledKgPerDay = (haul.supplyShare * (campaign.resupplyKgPerYear + campaign.feedKgPerYear)) / DAYS_PER_YEAR;
    leoMassSpentKg =
      plantLeoKg -
      haulSaving * plantHauledKg +
      (tDays >= campaign.firstProductDay ? haul.landerLeoKg : 0) +
      suppliesLeoKg(expendableLeoPerDay, haulSaving * suppliesHauledKgPerDay, haul.supplyFromOutputDays, operatingDays);
  }
  if (depot !== null && tDays >= campaign.firstProductDay) leoMassSpentKg += depot.tankersLeoKg;
  return {
    tDays,
    landers,
    landedMassKg: plantLandedKg + suppliesKg,
    productKg,
    usedKg,
    leoMassSpentKg,
    leoMassSavedKg: campaign.creditPerProductKg * usedKg + (campaign.metalLeoSavedKgPerYear / DAYS_PER_YEAR) * operatingDays
  };
}

/**
 * The ledger at `tDays`, counting landings and sorties at exactly `tDays`.
 * Uses the same terms as `simulateCampaign`, so at `campaignEndDay` it
 * reproduces the totals and at `paybackDays` saved reaches spent: exactly
 * without a demand, at the sortie that clears it with one (or before it, where
 * metal outearns the spares).
 */
export function campaignAt(params: SimParams, source: CampaignSource, tDays: number): CampaignPoint {
  return ledgerAt(params, source, tDays, landersBy(params, source.logistics, tDays));
}

export interface CampaignTimelinePoint extends CampaignPoint {
  /** what happens at this time, or "" for a regular sample */
  event: string;
}

/**
 * Ledger samples for plotting and export: every `stepDays`, plus each landing
 * and each sortie (just before and at it, so the step draws vertically),
 * production start, payback, and campaign end.
 */
export function campaignTimeline(params: SimParams, source: CampaignSource, stepDays = 30): CampaignTimelinePoint[] {
  const { logistics: basis, campaign } = source;
  const points: CampaignTimelinePoint[] = [];
  const add = (tDays: number, event: string, landers = landersBy(params, basis, tDays)): void => {
    points.push({ ...ledgerAt(params, source, tDays, landers), event });
  };
  const interval = landingIntervalDays(params);
  // A near-empty lander can need millions of landings: mark each one only
  // when there are few enough to draw, otherwise the first and the last.
  const marked =
    basis.nMissions <= MAX_LANDING_EVENTS
      ? Array.from({ length: basis.nMissions }, (_, i) => i)
      : [0, basis.nMissions - 1];
  for (const i of marked) {
    if (i > 0) add(i * interval, `before landing ${i + 1}`, i);
    add(i * interval, `landing ${i + 1}`, i + 1);
  }
  campaign.trainStartDays.forEach((start, index) => {
    // Trains that start together are one event.
    if (index > 0 && start === campaign.trainStartDays[index - 1]) return;
    // A long strip can hold a train back past the end of the campaign.
    if (start > campaign.campaignEndDay) return;
    add(start, index === 0 ? "production start" : `train ${index + 1} starts`);
  });
  if (campaign.sortieIntervalDays !== null) {
    const operatingDays = campaign.campaignEndDay - campaign.firstProductDay;
    const sorties = sortiesBy(operatingDays, campaign.sortieIntervalDays);
    // Every sortie is marked, so the ledger draws its credit as a staircase,
    // unless trains start over a deployment too long to draw each one.
    const flown = sorties <= MAX_SORTIE_EVENTS ? Array.from({ length: sorties }, (_, i) => i + 1) : [1, sorties];
    for (const k of flown) {
      const t = campaign.firstProductDay + k * campaign.sortieIntervalDays;
      points.push({ ...ledgerAt(params, source, t, landersBy(params, basis, t), -1), event: `before sortie ${k}` });
      add(t, `sortie ${k}`);
    }
  }
  if (campaign.paysBackInCampaign && campaign.paybackDays !== null) add(campaign.paybackDays, "payback");
  add(campaign.campaignEndDay, "campaign end");

  const eventDays = points.map((point) => point.tDays);
  const step = Math.max(1, stepDays, campaign.campaignEndDay / MAX_SAMPLES);
  for (let k = 0; k * step < campaign.campaignEndDay; k += 1) {
    const t = k * step;
    if (!eventDays.some((day) => Math.abs(day - t) < 1e-9)) add(t, "");
  }
  // Stable sort keeps each "before landing" ahead of its landing.
  return points.sort((a, b) => a.tDays - b.tDays);
}
