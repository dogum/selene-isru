import { describe, expect, test } from "vitest";
import { campaignAt, campaignTimeline, DEFAULTS, normalizeParams, PHYSICAL_CONSTANTS, refuelTimeline, simulate } from "../src/index";
import type { SimParams } from "../src/types";

function run(input: Partial<SimParams>): { params: SimParams; result: ReturnType<typeof simulate> } {
  const params = normalizeParams(input).params;
  return { params, result: simulate(params) };
}

function expectRel(actual: number, expected: number, relTol: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(Math.max(1e-9, Math.abs(expected) * relTol));
}

const CASES: Array<[string, Partial<SimParams>]> = [
  ["equatorial default", {}],
  ["polar default", { site: "polar" }],
  ["multi-lander", { targetKgPerDay: 10000, landingsPerYear: 2 }],
  ["shared pilot", { site: "polar", targetKgPerDay: 10, deploymentManifest: "shared" }]
];

describe("campaign ledger agrees with itself", () => {
  test.each(CASES)("%s: the ledger at campaign end reproduces the totals", (_name, input) => {
    const { params, result } = run(input);
    const { campaign } = result;
    const end = campaignAt(params, result, campaign.campaignEndDay);
    expectRel(end.productKg, campaign.cumulativeProductKg, 1e-12);
    expectRel(end.landedMassKg, campaign.landedMassKg, 1e-12);
    expectRel(end.leoMassSpentKg, campaign.leoMassSpentKg, 1e-12);
    expectRel(end.leoMassSavedKg, campaign.leoMassSavedKg, 1e-12);
    expect(end.landers).toBe(result.logistics.nMissions);
    // Nothing accrues after the campaign ends.
    expect(campaignAt(params, result, campaign.campaignEndDay + 1000)).toEqual({ ...end, tDays: campaign.campaignEndDay + 1000 });
  });

  test.each(CASES)("%s: saved equals spent at the payback day", (_name, input) => {
    const { params, result } = run(input);
    const { campaign } = result;
    expect(campaign.paybackDays).not.toBeNull();
    const at = campaignAt(params, result, campaign.paybackDays!);
    expectRel(at.leoMassSavedKg, at.leoMassSpentKg, 1e-9);
    const before = campaignAt(params, result, campaign.paybackDays! - 1);
    expect(before.leoMassSavedKg).toBeLessThan(before.leoMassSpentKg);
  });

  test.each(CASES)("%s: the timeline is ordered, cumulative, and marks its events", (_name, input) => {
    const { params, result } = run(input);
    const timeline = campaignTimeline(params, result, 60);
    for (let i = 1; i < timeline.length; i += 1) {
      const [a, b] = [timeline[i - 1]!, timeline[i]!];
      expect(b.tDays).toBeGreaterThanOrEqual(a.tDays);
      expect(b.leoMassSpentKg).toBeGreaterThanOrEqual(a.leoMassSpentKg);
      expect(b.leoMassSavedKg).toBeGreaterThanOrEqual(a.leoMassSavedKg);
      expect(b.landedMassKg).toBeGreaterThanOrEqual(a.landedMassKg);
    }
    const events = timeline.map((point) => point.event).filter((event) => event !== "");
    expect(events).toContain("production start");
    expect(events.at(-1)).toBe("campaign end");
    expect(events.filter((event) => event.startsWith("landing "))).toHaveLength(result.logistics.nMissions);
    if (result.campaign.paysBackInCampaign) expect(events).toContain("payback");
  });
});

describe("campaign ledger behaviour", () => {
  test("nothing is produced before commissioning ends", () => {
    const { params, result } = run({ targetKgPerDay: 10000, landingsPerYear: 2 });
    const { campaign } = result;
    expect(result.logistics.nMissions).toBeGreaterThan(1);
    expectRel(campaign.deploymentDays, ((result.logistics.nMissions - 1) * 365) / 2, 1e-12);
    expectRel(campaign.firstProductDay, campaign.deploymentDays + params.commissioningDays, 1e-12);
    expect(campaignAt(params, result, campaign.firstProductDay).productKg).toBe(0);
    expect(campaignAt(params, result, campaign.firstProductDay + 1).productKg).toBeGreaterThan(0);
  });

  test("a dedicated landing steps the spend by one whole lander", () => {
    const { params, result } = run({ targetKgPerDay: 10000, landingsPerYear: 2 });
    const timeline = campaignTimeline(params, result, 90);
    const before = timeline.find((point) => point.event === "before landing 2")!;
    const after = timeline.find((point) => point.event === "landing 2")!;
    expect(after.tDays).toBe(before.tDays);
    expect(after.landers - before.landers).toBe(1);
    expectRel(after.leoMassSpentKg - before.leoMassSpentKg, params.M0leo, 1e-12);
  });

  test("a shared manifest charges only the plant's mass share", () => {
    const shared = run({ deploymentManifest: "shared" });
    const dedicated = run({});
    const { campaign } = shared.result;
    // Everything landed is charged at the same LEO cost per landed kg.
    expectRel(campaign.leoMassSpentKg, campaign.leoMassPerLandedKg * campaign.landedMassKg, 1e-12);
    expect(campaign.leoMassSpentKg).toBeLessThan(dedicated.result.campaign.leoMassSpentKg);
    expect(campaign.paybackDays!).toBeLessThan(dedicated.result.campaign.paybackDays!);
  });

  test("a dedicated lander for a pilot plant does not pay back; a shared one does", () => {
    const dedicated = run({ site: "polar", targetKgPerDay: 10 }).result.campaign;
    const shared = run({ site: "polar", targetKgPerDay: 10, deploymentManifest: "shared" }).result.campaign;
    expect(dedicated.paysBackInCampaign).toBe(false);
    expect(dedicated.returnRatio).toBeLessThan(1);
    expect(shared.paysBackInCampaign).toBe(true);
  });

  test("output that never outpaces spares has no payback", () => {
    const { result } = run({ site: "polar", targetKgPerDay: 10, gearRatio: 2, plantAvailability: 0.5, sparesFracPerYear: 0.3, chiIce: 0.005 });
    const { campaign } = result;
    const resupplyLeoPerDay = (campaign.leoMassPerLandedKg * campaign.resupplyKgPerYear) / 365;
    expect(2 * campaign.deliveredKgPerDay).toBeLessThanOrEqual(resupplyLeoPerDay);
    expect(campaign.paybackDays).toBeNull();
    expect(campaign.paysBackInCampaign).toBe(false);
  });

  test("the Sabatier loop delivers its products and lands its CO2 feed", () => {
    const { params, result } = run({ site: "polar", enableSabatier: true });
    const { production, campaign, logistics } = result;
    expectRel(
      campaign.deliveredKgPerDay,
      (production.o2KgPerDay + production.ch4KgPerDay + production.h2KgPerDay) * params.plantAvailability,
      1e-12
    );
    expectRel(campaign.feedKgPerYear, production.co2ImportedKgPerDay * params.plantAvailability * 365, 1e-12);
    expectRel(
      campaign.landedMassKg,
      logistics.totalInfraMassKg + (campaign.resupplyKgPerYear + campaign.feedKgPerYear) * params.missionYears,
      1e-12
    );
    // Earth-supplied CO2 costs more LEO mass per day than the products save.
    expect(params.gearRatio * campaign.deliveredKgPerDay).toBeLessThan((campaign.leoMassPerLandedKg * campaign.feedKgPerYear) / 365);
    expect(campaign.paybackDays).toBeNull();
    // Water-only and equatorial plants import nothing.
    expect(run({ site: "polar" }).result.campaign.feedKgPerYear).toBe(0);
    expect(run({}).result.campaign.feedKgPerYear).toBe(0);
  });

  test("a near-empty lander keeps the timeline bounded", () => {
    // About 0.05 kg of payload per lander: well over a million landings.
    const dvTotal = 380 * PHYSICAL_CONSTANTS.g0.value * Math.log(1_100_000 / (200_000 + 20_000 + 0.05));
    const { params, result } = run({ M0leo: 1_100_000, IspLander: 380, MdryLander: 200_000, MresidProp: 20_000, dvTotal });
    expect(result.logistics.nMissions).toBeGreaterThan(1_000_000);
    const started = performance.now();
    const timeline = campaignTimeline(params, result, 30);
    expect(performance.now() - started).toBeLessThan(2000);
    expect(timeline.length).toBeLessThanOrEqual(2010);
    expect(timeline.filter((point) => point.event.startsWith("landing "))).toHaveLength(2);
    const end = timeline.at(-1)!;
    expect(end.event).toBe("campaign end");
    expectRel(end.leoMassSpentKg, result.campaign.leoMassSpentKg, 1e-12);
  });

  test("storage losses are not delivered, and lost feed is landed again", () => {
    const equatorial = run({ cryoControlMode: "passive" });
    const lost = equatorial.result.cryo.inventories.reduce((total, inventory) => total + inventory.actualLossKgPerDay, 0);
    expect(lost).toBeGreaterThan(10);
    expectRel(
      equatorial.result.campaign.deliveredKgPerDay,
      (equatorial.result.production.o2KgPerDay - lost) * equatorial.params.plantAvailability,
      1e-12
    );
    expect(equatorial.result.campaign.paybackDays!).toBeGreaterThan(run({}).result.campaign.paybackDays!);

    const sabatier = run({ site: "polar", enableSabatier: true, cryoControlMode: "passive" });
    const feedLost = sabatier.result.cryo.inventories.find((inventory) => inventory.role === "feed")!.actualLossKgPerDay;
    const bufferLost = sabatier.result.cryo.inventories.find((inventory) => inventory.role === "buffer")!.actualLossKgPerDay;
    expect(feedLost).toBeGreaterThan(0);
    expectRel(
      sabatier.result.campaign.feedKgPerYear,
      (sabatier.result.production.co2ImportedKgPerDay * (1 - bufferLost / sabatier.result.production.waterKgPerDay) + feedLost) *
        sabatier.params.plantAvailability * 365,
      1e-12
    );
  });

  test("a CO2-only storage what-if charges its losses to landed feed", () => {
    const { params, result } = run({ site: "polar", enableSabatier: true, cryoControlMode: "passive", storageStream: "co2-feed" });
    const [selected] = result.cryo.inventories;
    expect(selected!.stream).toBe("co2-feed");
    expect(selected!.actualLossKgPerDay).toBeGreaterThan(0);
    const { production, campaign } = result;
    expectRel(
      campaign.deliveredKgPerDay,
      (production.o2KgPerDay + production.ch4KgPerDay + production.h2KgPerDay) * params.plantAvailability,
      1e-12
    );
    expectRel(campaign.feedKgPerYear, (production.co2ImportedKgPerDay + selected!.actualLossKgPerDay) * params.plantAvailability * 365, 1e-12);

    // Without the loop there is no CO2 feed: the what-if tank's loss is lost product.
    const equatorial = run({ cryoControlMode: "passive", storageStream: "co2-feed" });
    const [tank] = equatorial.result.cryo.inventories;
    expect(tank!.actualLossKgPerDay).toBeGreaterThan(0);
    expect(equatorial.result.campaign.feedKgPerYear).toBe(0);
    expectRel(
      equatorial.result.campaign.deliveredKgPerDay,
      (equatorial.result.production.o2KgPerDay - tank!.actualLossKgPerDay) * equatorial.params.plantAvailability,
      1e-12
    );
  });

  test("water lost from the Sabatier buffer slows the loop's products and CO2 draw", () => {
    // v0.47: tanks beside a crater mine are in shadow, so the tanks that boil off stand on the ridge.
    const { params, result } = run({ site: "polar", polarLayout: "ridge", enableSabatier: true, cryoControlMode: "passive" });
    const { production, campaign, cryo } = result;
    const bufferLost = cryo.inventories.find((inventory) => inventory.role === "buffer")!.actualLossKgPerDay;
    const productLost = cryo.inventories
      .filter((inventory) => inventory.role === "product")
      .reduce((total, inventory) => total + inventory.actualLossKgPerDay, 0);
    const feedLost = cryo.inventories.find((inventory) => inventory.role === "feed")!.actualLossKgPerDay;
    expect(bufferLost).toBeGreaterThan(1);
    const throughput = 1 - bufferLost / production.waterKgPerDay;
    expectRel(
      campaign.deliveredKgPerDay,
      ((production.o2KgPerDay + production.ch4KgPerDay + production.h2KgPerDay) * throughput - productLost) * params.plantAvailability,
      1e-12
    );
    expectRel(campaign.feedKgPerYear, (production.co2ImportedKgPerDay * throughput + feedLost) * params.plantAvailability * 365, 1e-12);

    // A water-only storage what-if is the same buffer, not a product.
    const whatIf = run({ site: "polar", polarLayout: "ridge", enableSabatier: true, cryoControlMode: "passive", storageStream: "water-ice" });
    const [tank] = whatIf.result.cryo.inventories;
    expect(tank!.stream).toBe("water-ice");
    expect(tank!.actualLossKgPerDay).toBeGreaterThan(0);
    const whatIfThroughput = 1 - tank!.actualLossKgPerDay / whatIf.result.production.waterKgPerDay;
    const p = whatIf.result.production;
    expectRel(
      whatIf.result.campaign.deliveredKgPerDay,
      (p.o2KgPerDay + p.ch4KgPerDay + p.h2KgPerDay) * whatIfThroughput * whatIf.params.plantAvailability,
      1e-12
    );

    // Without the loop, stored water is the product and its loss is lost product.
    const water = run({ site: "polar", cryoControlMode: "passive" });
    const [waterTank] = water.result.cryo.inventories;
    expectRel(
      water.result.campaign.deliveredKgPerDay,
      (water.result.production.waterKgPerDay - waterTank!.actualLossKgPerDay) * water.params.plantAvailability,
      1e-12
    );
  });

  test("propellant storage losses reduce the usable propellant, not just the total", () => {
    const { params, result } = run({ site: "polar", polarProduct: "propellant", cryoControlMode: "passive" });
    const lost = (stream: string) => result.cryo.inventories.find((inventory) => inventory.stream === stream)!.actualLossKgPerDay;
    // Water lost from the electrolyser's buffer is never split.
    const throughput = 1 - lost("water-ice") / result.production.waterKgPerDay;
    const o2 = result.production.o2KgPerDay * throughput - lost("lox");
    const h2 = result.production.h2KgPerDay * throughput - lost("lh2");
    expect(lost("lh2")).toBeGreaterThan(0);
    expect(lost("water-ice")).toBeGreaterThan(0);
    const usable = Math.min(o2, params.mixtureRatio * h2) + Math.min(h2, o2 / params.mixtureRatio);
    expectRel(result.campaign.deliveredKgPerDay, usable * params.plantAvailability, 1e-12);
  });

  test.each(["custom", "lox", "lh2"] as const)("a one-stream %s what-if loses both gases in proportion", (storageStream) => {
    const { params, result } = run({ site: "polar", polarProduct: "propellant", cryoControlMode: "passive", storageStream });
    const [selected] = result.cryo.inventories;
    expect(result.cryo.inventories).toHaveLength(1);
    expect(selected!.actualLossKgPerDay).toBeGreaterThan(1);
    const { o2KgPerDay: o2, h2KgPerDay: h2 } = result.production;
    // The stored product loses both gases in proportion, so usable propellant falls by the same share.
    const kept = 1 - selected!.actualLossKgPerDay / (o2 + h2);
    const usable = Math.min(o2, params.mixtureRatio * h2) + Math.min(h2, o2 / params.mixtureRatio);
    expectRel(result.campaign.deliveredKgPerDay, usable * kept * params.plantAvailability, 1e-12);
  });

  test("a lander with no payload deploys nothing and says so", () => {
    const { params, result } = run({ M0leo: 500_000, dvTotal: 6500, IspLander: 310, MdryLander: 200_000 });
    expect(result.logistics.payloadPerMissionKg).toBeLessThan(0);
    expect(result.warnings.some((warning) => warning.id === "lander-no-payload")).toBe(true);
    const { campaign } = result;
    expect(campaign.leoMassSpentKg).toBe(0);
    expect(campaign.leoMassSavedKg).toBe(0);
    expect(campaign.paybackDays).toBeNull();
    expect(campaign.returnRatio).toBe(0);
    expect(campaignTimeline(params, result).every((point) => point.leoMassSpentKg === 0 && point.productKg === 0)).toBe(true);
  });
});

describe("cargo on lunar propellant (v0.45)", () => {
  const HAULED: Array<[string, Partial<SimParams>]> = [
    ["spares alone", {}],
    ["later landings of a train plant", { site: "ridge", landerPayloadKg: 12000, nPlantTrains: 8 }],
    ["more cargo than it has product for", { site: "ridge", landerPayloadKg: 12000, nPlantTrains: 8, landingsPerYear: 12, commissioningDays: 5, targetKgPerDay: 400 }],
    ["shared landers", { equatorialProcess: "ilmenite", landerPayloadKg: 12000, nPlantTrains: 8, deploymentManifest: "shared" }],
    ["one crew sortie a year", { site: "ridge", landerPayloadKg: 12000, nPlantTrains: 8, refuelDemand: "lander", sortiesPerYear: 1 }],
    ["crew sorties that take most of it", { site: "ridge", landerPayloadKg: 12000, nPlantTrains: 8, refuelDemand: "lander", sortiesPerYear: 8.5 }],
    ["both propellants", { site: "polar", polarProduct: "propellant", landerPayloadKg: 12000, nPlantTrains: 8, refuelDemand: "lander", sortiesPerYear: 2 }]
  ];
  const hauled = (input: Partial<SimParams>) => run({ ...input, deliveryLander: "refuelled" });

  test.each(HAULED)("%s: an hour-by-hour count never burns product the plant has not made", (_name, input) => {
    const { params, result } = hauled(input);
    const { campaign, refuel, logistics } = result;
    const haul = result.haul!;
    const running = (t: number): number => campaign.trainStartDays.filter((start) => start <= t).length / params.nPlantTrains;
    const STEP = 1 / 24;
    const share = (component: number): number => component / (params.mixtureRatio + 1);
    const makesHydrogen = haul.earthFuelPerFlightKg === 0;
    // Oxygen, then hydrogen; without a demand the ledger counts one product.
    const o2PerKg = refuel === null ? haul.productPerCargoKg : share(params.mixtureRatio) * (haul.propellantPerFlightKg / haul.netCargoKg);
    const fuelPerKg = refuel === null || !makesHydrogen ? 0 : share(1) * (haul.propellantPerFlightKg / haul.netCargoKg);
    const rate = refuel === null ? [campaign.deliveredKgPerDay, 0] : [refuel.supplyO2KgPerDay, refuel.supplyFuelKgPerDay];
    const store = [0, 0];
    const sinceSortie = [0, 0];
    const suppliesPerDay = (campaign.resupplyKgPerYear + campaign.feedKgPerYear) / 365;
    let outputDays = 0;
    let cargoKg = 0;
    let suppliesLeoKg = 0;
    let landing = haul.firstLanding;
    let nextSortie = 1;
    let lowest = 0;
    const burn = (kg: number): void => {
      store[0]! -= kg * o2PerKg;
      store[1]! -= kg * fuelPerKg;
      cargoKg += kg;
      lowest = Math.min(lowest, ...store);
    };
    for (let hour = 0; ; hour += 1) {
      const t = campaign.firstProductDay + (hour + 1) * STEP;
      if (t > campaign.campaignEndDay + 1e-6) break;
      const made = running(t - STEP / 2) * STEP;
      outputDays += made;
      for (const k of [0, 1]) {
        store[k]! += rate[k]! * made;
        sinceSortie[k]! += rate[k]! * made;
      }
      const suppliesHauled = outputDays > haul.supplyFromOutputDays ? haul.supplyShare * suppliesPerDay * made : 0;
      burn(suppliesHauled);
      suppliesLeoKg += campaign.leoMassPerLandedKg * (suppliesPerDay * made - suppliesHauled) + haul.leoPerLandedKg * suppliesHauled;
      while (landing < logistics.nMissions && t >= (landing * 365) / params.landingsPerYear) {
        burn(haul.landingKg[landing - haul.firstLanding]!);
        landing += 1;
      }
      if (refuel !== null && t - campaign.firstProductDay >= nextSortie * campaign.sortieIntervalDays! - 1e-9) {
        store[0]! -= Math.min(sinceSortie[0]!, refuel.demandO2KgPerDay * campaign.sortieIntervalDays!);
        store[1]! -= Math.min(sinceSortie[1]!, refuel.demandFuelKgPerDay * campaign.sortieIntervalDays!);
        sinceSortie.fill(0);
        nextSortie += 1;
        lowest = Math.min(lowest, ...store);
      }
    }
    // An hour of output is the count's own resolution.
    expect(lowest).toBeGreaterThan(-(campaign.deliveredKgPerDay / 24) * 2);
    expectRel(haul.cargoKg, cargoKg, 2e-3);
    const plantHauledKg = haul.landingKg.reduce((total, kg) => total + kg, 0);
    const plantLeoKg =
      params.deploymentManifest === "shared"
        ? campaign.leoMassPerLandedKg * logistics.totalInfraMassKg
        : logistics.nMissions * logistics.launchMassPerMissionKg;
    expectRel(
      campaign.leoMassSpentKg,
      plantLeoKg - (campaign.leoMassPerLandedKg - haul.leoPerLandedKg) * plantHauledKg + haul.landerLeoKg + suppliesLeoKg,
      1e-3
    );
    if (refuel === null) expectRel(campaign.cumulativeUsedKg, campaign.cumulativeProductKg - haul.productPerCargoKg * cargoKg, 1e-3);
    const end = campaignAt(params, result, campaign.campaignEndDay);
    expectRel(end.leoMassSpentKg, campaign.leoMassSpentKg, 1e-12);
    expectRel(end.usedKg, campaign.cumulativeUsedKg, 1e-12);
  });

  test.each(HAULED)("%s: the gain is the difference from landers used once, and payback covers the spend", (_name, input) => {
    const { params, result } = hauled(input);
    const once = run(input).result;
    expect(once.haul).toBeNull();
    expectRel(result.haul!.netLeoGainKg, result.campaign.netLeoMassKg - once.campaign.netLeoMassKg, 1e-6);
    // A demand's lander is there anyway and takes only what is spare, so hauling cannot lose.
    if (result.refuel !== null) expect(result.haul!.netLeoGainKg).toBeGreaterThanOrEqual(0);
    const { paybackDays, sortieIntervalDays, deploymentDays, firstProductDay } = result.campaign;
    if (paybackDays === null || paybackDays > result.campaign.campaignEndDay) return;
    const covered = (t: number): boolean => {
      const point = campaignAt(params, result, t);
      return point.leoMassSavedKg >= point.leoMassSpentKg * (1 - 1e-9);
    };
    expect(covered(paybackDays)).toBe(true);
    const before = paybackDays - (sortieIntervalDays ?? 0.01);
    if (before >= Math.max(deploymentDays, firstProductDay)) expect(covered(before)).toBe(false);
  });

  test("a saved kilogram of launch mass depends on what the plant makes, not on how much", () => {
    const soil = hauled({}).result.haul!;
    const ice = hauled({ site: "polar", polarProduct: "propellant" }).result.haul!;
    // Without its own hydrogen, a soil plant's lander carries some down instead of cargo.
    expect(soil.netCargoKg).toBeLessThan(DEFAULTS.McargoDown);
    expect(ice.netCargoKg).toBe(DEFAULTS.McargoDown);
    expect(ice.leoPerLandedKg).toBe(ice.orbitLeoPerKg);
    expect(soil.leoSavedPerProductKg).toBeLessThan(ice.leoSavedPerProductKg);
    expectRel(hauled({ targetKgPerDay: 5000 }).result.haul!.leoSavedPerProductKg, soil.leoSavedPerProductKg, 1e-12);
  });

  test("it stands aside where it cannot help", () => {
    expect(hauled({ site: "polar" }).result.haul).toBeNull();
    expect(hauled({ site: "polar", polarProduct: "propellant", enableSabatier: true }).result.haul).toBeNull();
    const tooSmall = hauled({ McargoDown: 1000 }).result;
    expect(tooSmall.haul).toBeNull();
    expect(tooSmall.warnings.map((warning) => warning.id)).toContain("delivery-lander-no-gain");
    expect(tooSmall.campaign).toEqual(run({ McargoDown: 1000 }).result.campaign);
    const heavy = hauled({ McargoDown: 60_000 }).result;
    expect(heavy.warnings.map((warning) => warning.id)).toContain("refuel-tank-exceeded");
    // Nothing to haul: no lander is sent.
    const nothing = hauled({ sparesFracPerYear: 0 }).result;
    expect(nothing.haul!.landerLeoKg).toBe(0);
    expect(nothing.haul!.netLeoGainKg).toBe(0);
  });
});

describe("production trains (v0.44)", () => {
  const TRAINS: Array<[string, Partial<SimParams>]> = [
    ["ten tonnes a day", { targetKgPerDay: 10000, landingsPerYear: 2, nPlantTrains: 4 }],
    ["small landers", { site: "ridge", landerPayloadKg: 12000, nPlantTrains: 8 }],
    ["a long strip on one lander", { site: "polar", stripAheadDays: 365, nPlantTrains: 5 }],
    ["shared landers", { site: "polar", targetKgPerDay: 10000, nPlantTrains: 12, deploymentManifest: "shared" }],
    ["crew sorties", { site: "ridge", landerPayloadKg: 12000, nPlantTrains: 8, refuelDemand: "lander", sortiesPerYear: 12 }],
    ["more sorties than it can serve", { targetKgPerDay: 5000, landingsPerYear: 1, nPlantTrains: 6, refuelDemand: "lander", sortiesPerYear: 52 }],
    ["propellant for crew sorties", { site: "polar", polarProduct: "propellant", targetKgPerDay: 8000, landingsPerYear: 1, nPlantTrains: 6, refuelDemand: "lander", sortiesPerYear: 30 }]
  ];

  test.each(TRAINS)("%s: the ledger agrees with an hour-by-hour count of the running trains", (_name, input) => {
    const { params, result } = run(input);
    const { campaign, refuel } = result;
    expect(campaign.trainStartDays).toHaveLength(params.nPlantTrains);
    expect(campaign.fullProductionDay).toBeGreaterThan(campaign.firstProductDay);
    const running = (t: number): number => campaign.trainStartDays.filter((start) => start <= t).length / params.nPlantTrains;
    const STEP = 1 / 24;
    let productKg = 0;
    let usedKg = 0;
    let sinceSortie = 0;
    let nextSortie = 1;
    for (let hour = 0; ; hour += 1) {
      const t = campaign.firstProductDay + (hour + 0.5) * STEP;
      if (t >= campaign.campaignEndDay) break;
      productKg += campaign.deliveredKgPerDay * running(t) * STEP;
      sinceSortie += running(t) * STEP;
      if (refuel !== null && (hour + 1) * STEP >= nextSortie * campaign.sortieIntervalDays! - 1e-9) {
        usedKg +=
          Math.min(refuel.supplyO2KgPerDay * sinceSortie, refuel.demandO2KgPerDay * campaign.sortieIntervalDays!) +
          Math.min(refuel.supplyFuelKgPerDay * sinceSortie, refuel.demandFuelKgPerDay * campaign.sortieIntervalDays!);
        sinceSortie = 0;
        nextSortie += 1;
      }
    }
    expectRel(campaign.cumulativeProductKg, productKg, 1e-3);
    expectRel(campaign.cumulativeUsedKg, refuel === null ? productKg : usedKg, 3e-3);
    const end = campaignAt(params, result, campaign.campaignEndDay);
    expectRel(end.productKg, campaign.cumulativeProductKg, 1e-12);
    expectRel(end.usedKg, campaign.cumulativeUsedKg, 1e-12);
    expectRel(end.landedMassKg, campaign.landedMassKg, 1e-12);
    expectRel(end.leoMassSpentKg, campaign.leoMassSpentKg, 1e-12);
  });

  test.each(TRAINS)("%s: payback is the first day that covers the whole plant", (_name, input) => {
    const { params, result } = run(input);
    const { campaign } = result;
    const day = campaign.paybackDays!;
    expect(day).toBeGreaterThanOrEqual(campaign.deploymentDays);
    const covered = (t: number): boolean => {
      const point = campaignAt(params, result, t);
      return point.leoMassSavedKg >= point.leoMassSpentKg * (1 - 1e-9);
    };
    expect(covered(day)).toBe(true);
    const step = campaign.sortieIntervalDays ?? 0.01;
    if (day - step >= campaign.deploymentDays) expect(covered(day - step)).toBe(false);
    // Landing holds these plants up, so trains pay back sooner. The strip is another matter, below.
    if (result.logistics.nMissions > 1) {
      expect(day).toBeLessThanOrEqual(run({ ...input, nPlantTrains: 1 }).result.campaign.paybackDays! + (campaign.sortieIntervalDays ?? 0));
    }
  });

  test("trains change when the plant runs, and nothing else about it", () => {
    const whole = run({ targetKgPerDay: 10000, landingsPerYear: 2 }).result;
    const split = run({ targetKgPerDay: 10000, landingsPerYear: 2, nPlantTrains: 4 }).result;
    expect({ ...split, campaign: null }).toEqual({ ...whole, campaign: null });
    expect(split.campaign.campaignEndDay).toBe(whole.campaign.campaignEndDay);
    expect(split.campaign.deploymentDays).toBe(whole.campaign.deploymentDays);
    expect(split.campaign.fullProductionDay).toBe(whole.campaign.firstProductDay);
  });

  test("a plant on one lander starts at once, however many trains it has", () => {
    const one = run({}).result.campaign;
    const eight = run({ nPlantTrains: 8 }).result.campaign;
    expect(eight.trainStartDays).toEqual(Array(8).fill(one.firstProductDay));
    expectRel(eight.paybackDays!, one.paybackDays!, 1e-12);
    expectRel(eight.cumulativeProductKg, one.cumulativeProductKg, 1e-12);
  });

  test("the first train waits for a reactor, but not for solar arrays", () => {
    const fission = run({ site: "ridge", landerPayloadKg: 12000, nPlantTrains: 8 }).result;
    expect(fission.power.architecture).toBe("nuclear");
    expect(fission.campaign.sharedMassFraction).toBeGreaterThan(fission.power.nuclearMassKg / fission.logistics.totalInfraMassKg);
    const solar = run({ site: "polar", polarLayout: "ridge", targetKgPerDay: 10, landerPayloadKg: 1000, nPlantTrains: 8 }).result;
    expect(solar.power.architecture).toBe("solar");
    expect(solar.campaign.sharedMassFraction).toBeLessThan(0.3);
  });

  test("only running trains take diggers from the strip", () => {
    // Every train is down and commissioning until day 30: the whole fleet strips all eight faces in 12 days.
    const { params, result } = run({ site: "polar", nPlantTrains: 8 });
    const { trainStartDays } = result.campaign;
    expect(result.logistics.nMissions).toBe(1);
    expect(result.excavation.initialStripDays).toBeLessThan(params.commissioningDays);
    expect(trainStartDays).toEqual(Array(8).fill(params.commissioningDays));
    // A strip that outlasts commissioning: an hour of digging at a time, by whatever the running trains leave.
    const slow = run({ site: "polar", stripAheadDays: 365, commissioningDays: 60, nPlantTrains: 5 }).result;
    const starts = slow.campaign.trainStartDays;
    let stripped = 0;
    let t = 0;
    for (; stripped < slow.excavation.initialStripDays - 1e-9; t += 1 / 24) {
      stripped += (1 - starts.filter((start) => start <= t).length / 5) / 24;
    }
    expect(starts[0]).toBe(60);
    expect(Math.abs(t - starts[4]!)).toBeLessThan(1);
  });

  test("a plant that cannot be landed credits no sorties, whatever its trains", () => {
    const { params, result } = run({
      site: "polar", polarProduct: "propellant", nPlantTrains: 8, refuelDemand: "lander",
      M0leo: 500_000, dvTotal: 6500, IspLander: 310, MdryLander: 200_000
    });
    expect(result.campaign.cumulativeUsedKg).toBe(0);
    const timeline = campaignTimeline(params, result, 30);
    expect(timeline.every((point) => point.usedKg === 0 && point.leoMassSavedKg === 0)).toBe(true);
  });

  test("sorties flown over a deployment of millennia keep the timeline bounded", () => {
    const dvTotal = 380 * PHYSICAL_CONSTANTS.g0.value * Math.log(1_100_000 / (200_000 + 20_000 + 0.05));
    const { params, result } = run({
      M0leo: 1_100_000, IspLander: 380, MdryLander: 200_000, MresidProp: 20_000, dvTotal,
      nPlantTrains: 8, refuelDemand: "lander", sortiesPerYear: 52
    });
    expect(result.campaign.campaignEndDay - result.campaign.firstProductDay).toBeGreaterThan(1_000_000);
    const timeline = campaignTimeline(params, result, 30);
    expect(timeline.length).toBeLessThanOrEqual(2020);
    expect(timeline.filter((point) => point.event.startsWith("sortie "))).toHaveLength(2);
    expectRel(timeline.at(-1)!.usedKg, result.campaign.cumulativeUsedKg, 1e-12);
    // Weekly sorties for the longest life still get a step each.
    const longest = run({ refuelDemand: "lander", sortiesPerYear: 52, missionYears: 20 });
    expect(campaignTimeline(longest.params, longest.result).filter((point) => point.event.startsWith("sortie "))).toHaveLength(1040);
  });

  test("trains cannot dig faster: a plant held up by its strip gains nothing", () => {
    const stripped = { site: "polar", stripAheadDays: 365, commissioningDays: 0 } as const;
    const whole = run(stripped).result.campaign;
    const split = run({ ...stripped, nPlantTrains: 5 }).result.campaign;
    expect(split.firstProductDay).toBeLessThan(whole.firstProductDay);
    expect(split.fullProductionDay).toBeGreaterThan(whole.firstProductDay);
    // Every tonne mined early is a tonne of cover not stripped, so the output evens out.
    expectRel(split.paybackDays!, whole.paybackDays!, 1e-9);
    expectRel(split.cumulativeProductKg, whole.cumulativeProductKg, 1e-9);
  });

  test("payback during the ramp counts, even when spares outrun the sorties at full output", () => {
    // Monthly sorties are met by a few of the trains; spares for the whole plant then cost more than they save.
    const { params, result } = run({
      site: "polar", chiIce: 0.05, polarProduct: "propellant", nPlantTrains: 12, landerPayloadKg: 12_000, targetKgPerDay: 20_000,
      landingsPerYear: 6, refuelDemand: "lander", sortiesPerYear: 12, sparesFracPerYear: 0.3, gearRatio: 10
    });
    const { campaign } = result;
    const interval = campaign.sortieIntervalDays!;
    const net = (t: number): number => {
      const point = campaignAt(params, result, t);
      return point.leoMassSavedKg - point.leoMassSpentKg;
    };
    const late = campaign.fullProductionDay + interval;
    expect(net(late + 10 * interval)).toBeLessThan(net(late));
    // Counted sortie by sortie: the first after the last landing that covers the plant.
    let sortie = 1;
    while (campaign.firstProductDay + sortie * interval < campaign.deploymentDays || net(campaign.firstProductDay + sortie * interval) < 0) sortie += 1;
    expectRel(campaign.paybackDays!, campaign.firstProductDay + sortie * interval, 1e-12);
    expectRel(campaign.paybackDays!, 8060, 1e-9); // v0.47: less heat into shadowed tanks, two sorties sooner than 8,121; and in test_campaign.py
    expect(campaign.paysBackInCampaign).toBe(true);
  });

  test("a train the strip holds back past the end of the campaign is not on the timeline", () => {
    const { params, result } = run({ site: "polar", stripAheadDays: 730, nPlantTrains: 12, missionYears: 1 });
    expect(result.campaign.fullProductionDay).toBeGreaterThan(result.campaign.campaignEndDay);
    const timeline = campaignTimeline(params, result);
    expect(timeline.at(-1)).toMatchObject({ tDays: result.campaign.campaignEndDay, event: "campaign end" });
    expect(timeline.some((point) => /^train \d+ starts$/.test(point.event))).toBe(true);
  });

  test("the drawdown marks later trains and never overfills a store", () => {
    const { params, result } = run({ site: "ridge", landerPayloadKg: 12000, nPlantTrains: 8, refuelDemand: "lander", sortiesPerYear: 12 });
    const points = refuelTimeline(params, result);
    const starts = points.filter((point) => /^train \d+ starts$/.test(point.event)).map((point) => point.tDays);
    expect(starts).toEqual([...new Set(result.campaign.trainStartDays)].slice(1));
    for (let i = 1; i < points.length; i += 1) {
      expect(points[i]!.tDays).toBeGreaterThanOrEqual(points[i - 1]!.tDays - 1e-9);
      const madeKg = result.refuel!.supplyO2KgPerDay * (points[i]!.tDays - points[i - 1]!.tDays);
      expect(points[i]!.o2Kg - points[i - 1]!.o2Kg).toBeLessThanOrEqual(madeKg + 1e-6);
    }
  });
});
