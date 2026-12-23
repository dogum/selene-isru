import { launchMassPerMissionKg } from "./logistics";
import { dayAtOutput, outputDaysBy, planTrains } from "./trains";
import type { CampaignResult, RefuelResult, SimParams, Warning } from "../types";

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
 *   saved(t) = gearRatio × product used by t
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
 * start, each sortie drawing that interval's use. Times are days from the
 * first landing.
 */
export interface CampaignOutput extends CampaignResult {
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
}

/** What the plant offers a demand and what the demand can take, by component. */
export type DemandRates = Pick<RefuelResult, "supplyO2KgPerDay" | "supplyH2KgPerDay" | "demandO2KgPerDay" | "demandFuelKgPerDay">;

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
  return component(demand.supplyO2KgPerDay, demand.demandO2KgPerDay) + component(demand.supplyH2KgPerDay, demand.demandFuelKgPerDay);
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
  // Only product something uses saves launch mass.
  const usedKgPerDay = deployable ? (flows.usedKgPerDay ?? deliveredKgPerDay) : 0;
  const sortieIntervalDays = flows.usedKgPerDay === null ? null : flows.sortieIntervalDays;
  const resupplyKgPerYear = deployable ? params.sparesFracPerYear * basis.totalInfraMassKg : 0;
  // Feed is consumed with production, so downtime reduces it too.
  const feedKgPerYear = deployable ? flows.importedFeedKgPerDay * params.plantAvailability * DAYS_PER_YEAR : 0;

  const infraLeoKg =
    params.deploymentManifest === "shared"
      ? leoMassPerLandedKg * basis.totalInfraMassKg
      : basis.nMissions * launchMassPerMissionKg(params);
  const savedPerDay = params.gearRatio * usedKgPerDay;
  const resupplyLeoPerDay = (leoMassPerLandedKg * (resupplyKgPerYear + feedKgPerYear)) / DAYS_PER_YEAR;

  const cumulativeProductKg = deliveredKgPerDay * operatingDays;
  const operatingYears = startDays.length === 1 ? params.missionYears : operatingDays / DAYS_PER_YEAR;
  const landedMassKg = deployable ? basis.totalInfraMassKg + (resupplyKgPerYear + feedKgPerYear) * operatingYears : 0;
  const leoMassSpentKg = infraLeoKg + resupplyLeoPerDay * operatingDays;
  let cumulativeUsedKg: number;
  let leoMassSavedKg: number;
  let paybackDays: number | null;
  if (sortieIntervalDays === null) {
    cumulativeUsedKg = usedKgPerDay * operatingDays;
    leoMassSavedKg = savedPerDay * operatingDays;
    // Trains can earn before the last lander is paid for, but payback is on the whole plant.
    paybackDays =
      savedPerDay > resupplyLeoPerDay
        ? Math.max(deploymentDays, dayAtOutput(startDays, infraLeoKg / (savedPerDay - resupplyLeoPerDay)))
        : null;
  } else {
    // Saved launch mass arrives a sortie at a time, while spares accrue
    // daily, so payback falls on the first sortie that clears the spend.
    const usedPerSortieKg = usedKgPerDay * sortieIntervalDays;
    const usedBy = (sorties: number): number => usedBySortie(sorties, sortieIntervalDays, startDays, usedKgPerDay, flows.refuel);
    cumulativeUsedKg = deployable ? usedBy(sortiesBy(campaignEndDay - firstProductDay, sortieIntervalDays)) : 0;
    leoMassSavedKg = params.gearRatio * cumulativeUsedKg;
    const netPerSortieKg = params.gearRatio * usedPerSortieKg - resupplyLeoPerDay * sortieIntervalDays;
    if (netPerSortieKg > 0) {
      const rampDays = fullProductionDay - firstProductDay;
      const netBy = (sorties: number): number =>
        params.gearRatio * usedBy(sorties) - resupplyLeoPerDay * outputDaysBy(startDays, firstProductDay + sorties * sortieIntervalDays);
      // Past the ramp every sortie earns the same; within it each earns at least as much as the last.
      let paying = 0;
      const steadyFrom = rampDays > 0 ? Math.ceil(rampDays / sortieIntervalDays) : 0;
      const earnedKg = steadyFrom > 0 ? netBy(steadyFrom) : 0;
      if (earnedKg < infraLeoKg) {
        paying = steadyFrom + Math.max(1, Math.ceil((infraLeoKg - earnedKg) / netPerSortieKg - 1e-9));
      } else {
        let short = 0;
        paying = Math.max(1, steadyFrom);
        while (paying - short > 1) {
          const middle = Math.floor((short + paying) / 2);
          if (netBy(middle) < infraLeoKg) short = middle;
          else paying = middle;
        }
      }
      const landed = Math.ceil((deploymentDays - firstProductDay) / sortieIntervalDays - 1e-9);
      paybackDays = firstProductDay + Math.max(paying, landed) * sortieIntervalDays;
    } else {
      paybackDays = null;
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

  return {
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
}

function ledgerAt(
  params: SimParams,
  { logistics: basis, campaign, refuel }: CampaignSource,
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
  const usedKg =
    campaign.sortieIntervalDays === null
      ? campaign.usedKgPerDay * operatingDays
      : usedBySortie(
          sortiesBy(sinceStartDays, campaign.sortieIntervalDays) + sortieOffset,
          campaign.sortieIntervalDays,
          campaign.trainStartDays,
          campaign.usedKgPerDay,
          refuel
        );
  return {
    tDays,
    landers,
    landedMassKg: plantLandedKg + suppliesKg,
    productKg,
    usedKg,
    // Grouped as simulateCampaign groups it, so the end point equals its total exactly.
    leoMassSpentKg:
      (params.deploymentManifest === "shared" ? campaign.leoMassPerLandedKg * plantLandedKg : landers * launchMassPerMissionKg(params)) +
      ((campaign.leoMassPerLandedKg * (campaign.resupplyKgPerYear + campaign.feedKgPerYear)) / DAYS_PER_YEAR) * operatingDays,
    leoMassSavedKg: params.gearRatio * usedKg
  };
}

/**
 * The ledger at `tDays`, counting landings and sorties at exactly `tDays`.
 * Uses the same terms as `simulateCampaign`, so at `campaignEndDay` it
 * reproduces the totals and at `paybackDays` saved reaches spent: exactly
 * without a demand, at the sortie that clears it with one.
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
