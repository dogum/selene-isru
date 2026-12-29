import { describe, expect, test } from "vitest";
import { campaignAt, campaignTimeline, DEFAULTS, landerEngine, normalizeParams, PARAM_META, PHYSICAL_CONSTANTS, refuelTimeline, simulate, sizeToDemand, sortiePropellantKg } from "../src/index";
import type { SimResult, SimParams } from "../src/types";

function run(input: Partial<SimParams>): { params: SimParams; result: ReturnType<typeof simulate> } {
  const params = normalizeParams(input).params;
  return { params, result: simulate(params) };
}

function expectRel(actual: number, expected: number, relTol: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(Math.max(1e-9, Math.abs(expected) * relTol));
}

const EQUATORIAL: Partial<SimParams> = { refuelDemand: "lander" };
const PROPELLANT: Partial<SimParams> = { site: "polar", polarProduct: "propellant", refuelDemand: "lander" };

describe("refuelling demand", () => {
  test("each leg of a sortie closes the rocket equation", () => {
    const { params } = run(EQUATORIAL);
    const sortie = sortiePropellantKg(params);
    const massRatio = (dvMPerS: number) => Math.exp(dvMPerS / (params.IspReusable * PHYSICAL_CONSTANTS.g0.value));
    // Landing: wet mass with the down cargo over dry mass with it.
    const landed = params.MdryReusable + params.McargoDown;
    expectRel((landed + sortie.descentKg) / landed, massRatio(params.dvDescent), 1e-12);
    // Climbing: it carries the up cargo and the propellant for its return.
    const atOrbit = params.MdryReusable + params.McargoUp + sortie.descentKg;
    expectRel((atOrbit + sortie.ascentKg) / atOrbit, massRatio(params.dvAscent), 1e-12);
    expectRel(sortie.oxidizerKg / sortie.fuelKg, params.mixtureRatio, 1e-12);
    expectRel(sortie.oxidizerKg + sortie.fuelKg, sortie.totalKg, 1e-12);
  });

  test("the plant supplies each component up to its demand and Earth the rest", () => {
    for (const input of [EQUATORIAL, { ...EQUATORIAL, sortiesPerYear: 20 }, PROPELLANT, { ...PROPELLANT, sortiesPerYear: 8 }]) {
      const { params, result } = run(input);
      const refuel = result.refuel!;
      expect(refuel.isruO2KgPerDay).toBe(Math.min(refuel.supplyO2KgPerDay, refuel.demandO2KgPerDay));
      expect(refuel.isruFuelKgPerDay).toBe(Math.min(refuel.supplyFuelKgPerDay, refuel.demandFuelKgPerDay));
      const demand = refuel.demandO2KgPerDay + refuel.demandFuelKgPerDay;
      expectRel(refuel.usedKgPerDay + refuel.earthPropellantKgPerYear / 365, demand, 1e-12);
      expectRel(refuel.demandO2KgPerDay * 365, refuel.oxidizerPerSortieKg * params.sortiesPerYear, 1e-12);
      expect(refuel.surplusKgPerDay).toBeGreaterThanOrEqual(0);
    }
    // The equatorial plant makes no hydrogen, so all the fuel comes from Earth.
    const equatorial = run(EQUATORIAL).result.refuel!;
    expect(equatorial.isruFuelKgPerDay).toBe(0);
    expectRel(equatorial.isruShare, run(EQUATORIAL).params.mixtureRatio / (1 + run(EQUATORIAL).params.mixtureRatio), 1e-12);
  });

  test("the ledger credits only the product the demand uses", () => {
    const { params, result } = run(EQUATORIAL);
    const { campaign, refuel } = result;
    expect(campaign.usedKgPerDay).toBe(refuel!.usedKgPerDay);
    expect(campaign.usedKgPerDay).toBeLessThan(campaign.deliveredKgPerDay);
    const operatingDays = params.missionYears * 365;
    expectRel(campaign.leoMassSavedKg, params.gearRatio * campaign.usedKgPerDay * operatingDays, 1e-12);
    expectRel(campaign.cumulativeUsedKg, campaign.usedKgPerDay * operatingDays, 1e-12);
    // One crewed sortie a year uses about a ninth of a 1 t/day plant.
    expect(campaign.paysBackInCampaign).toBe(false);

    // Without a demand every delivered kilogram counts.
    const free = run({}).result.campaign;
    expect(free.usedKgPerDay).toBe(free.deliveredKgPerDay);
  });

  test("with a demand, oxygen beyond the mixture ratio is useful because Earth tops up the hydrogen", () => {
    const water = run({ ...PROPELLANT, refuelDemand: "none" }).result.campaign;
    const tanker = run({ ...PROPELLANT, sortiesPerYear: 20 }).result;
    // At 20 sorties a year both components are short, so all of each is used.
    expect(tanker.refuel!.surplusKgPerDay).toBeCloseTo(0, 9);
    expectRel(
      tanker.campaign.usedKgPerDay,
      tanker.refuel!.supplyO2KgPerDay + tanker.refuel!.supplyFuelKgPerDay,
      1e-12
    );
    expect(tanker.campaign.usedKgPerDay).toBeGreaterThan(water.usedKgPerDay);
  });

  test("the LOX and LH2 stores hold at least one sortie's load, and their mass follows", () => {
    const base = run({ site: "polar", polarProduct: "propellant" }).result;
    const { params, result } = run(PROPELLANT);
    const store = (r: typeof result, stream: string) => r.cryo.inventories.find((inventory) => inventory.stream === stream)!;
    expect(store(result, "lox").reserveInventoryKg).toBeGreaterThanOrEqual(result.refuel!.oxidizerPerSortieKg);
    expect(store(result, "lh2").reserveInventoryKg).toBe(result.refuel!.fuelPerSortieKg);
    // The LH2 store grows past its reserve days, and its mass with it.
    expect(store(base, "lh2").reserveInventoryKg).toBeLessThan(result.refuel!.fuelPerSortieKg);
    expectRel(store(result, "lh2").storageMassKg, (params.kCryoMass * result.refuel!.fuelPerSortieKg) / params.reserveDays, 1e-12);
    expect(result.logistics.totalInfraMassKg).toBeGreaterThan(base.logistics.totalInfraMassKg);
  });

  test("a one-stream storage what-if holds the whole sortie load of the plant's product", () => {
    for (const storageStream of ["custom", "lh2", "lox"] as const) {
      const equatorial = run({ ...EQUATORIAL, storageStream }).result;
      const [store] = equatorial.cryo.inventories;
      // At the equator the product is oxygen, whatever the stored stream is called.
      expect(store!.reserveInventoryKg, storageStream).toBe(equatorial.refuel!.oxidizerPerSortieKg);
      const propellant = run({ ...PROPELLANT, storageStream }).result;
      const [tank] = propellant.cryo.inventories;
      expectRel(tank!.reserveInventoryKg, propellant.refuel!.oxidizerPerSortieKg + propellant.refuel!.fuelPerSortieKg, 1e-12);
    }
  });

  test("a one-stream store's loss comes off both gases the demand draws on", () => {
    for (const storageStream of ["lox", "lh2"] as const) {
      const { params, result } = run({ ...PROPELLANT, storageStream, cryoControlMode: "passive" });
      const [store] = result.cryo.inventories;
      expect(store!.actualLossKgPerDay, storageStream).toBeGreaterThan(1);
      const { o2KgPerDay: o2, h2KgPerDay: h2 } = result.production;
      const kept = 1 - store!.actualLossKgPerDay / (o2 + h2);
      expectRel(result.refuel!.supplyO2KgPerDay, o2 * kept * params.plantAvailability, 1e-12);
      expectRel(result.refuel!.supplyFuelKgPerDay, h2 * kept * params.plantAvailability, 1e-12);
    }
  });

  test("a demand changes nothing where the plant makes no lander propellant", () => {
    for (const site of [{ site: "polar" as const }, { site: "polar" as const, enableSabatier: true }]) {
      const without = run(site).result;
      const withDemand = run({ ...site, refuelDemand: "lander", sortiesPerYear: 12, McargoDown: 1000 }).result;
      expect(withDemand.refuel).toBeNull();
      expect(withDemand).toEqual(without);
    }
  });

  test("a sortie larger than the lander's tanks is flagged", () => {
    const fits = run(EQUATORIAL).result;
    expect(fits.warnings.some((warning) => warning.id === "refuel-tank-exceeded")).toBe(false);
    const nrho = run({ ...EQUATORIAL, dvDescent: 2700, dvAscent: 2700 }).result;
    const warning = nrho.warnings.find((item) => item.id === "refuel-tank-exceeded")!;
    expect(warning.value).toBe(nrho.refuel!.propellantPerSortieKg);
    expect(warning.limit).toBe(68040);
  });
});

describe("the ledger credits a sortie when it flies", () => {
  test("a campaign shorter than a sortie interval credits nothing", () => {
    const { result } = run({ ...EQUATORIAL, missionYears: 1, sortiesPerYear: 0.5 });
    expect(result.campaign.sortieIntervalDays).toBe(730);
    expect(result.campaign.cumulativeUsedKg).toBe(0);
    expect(result.campaign.leoMassSavedKg).toBe(0);
    expect(result.campaign.paysBackInCampaign).toBe(false);
  });

  test("only whole sorties count, as in the drawdown", () => {
    // Five years at one sortie every two years: two sorties fly, not 2.5.
    const { params, result } = run({ ...EQUATORIAL, sortiesPerYear: 0.5 });
    const perSortieKg = result.campaign.usedKgPerDay * result.campaign.sortieIntervalDays!;
    expectRel(result.campaign.cumulativeUsedKg, 2 * perSortieKg, 1e-12);
    expectRel(result.campaign.leoMassSavedKg, params.gearRatio * 2 * perSortieKg, 1e-12);
    const drawn = refuelTimeline(params, result).filter((point) => /^sortie \d+$/.test(point.event));
    expect(drawn).toHaveLength(2);
  });

  test("used product steps at each sortie and stays flat between", () => {
    const { params, result } = run({ ...EQUATORIAL, sortiesPerYear: 4 });
    const { firstProductDay, sortieIntervalDays, usedKgPerDay } = result.campaign;
    const perSortieKg = usedKgPerDay * sortieIntervalDays!;
    for (const k of [1, 2, 7]) {
      const t = firstProductDay + k * sortieIntervalDays!;
      expectRel(campaignAt(params, result, t).usedKg, k * perSortieKg, 1e-12);
      expectRel(campaignAt(params, result, t - 1).usedKg, (k - 1) * perSortieKg, 1e-12);
    }
    const timeline = campaignTimeline(params, result);
    const before = timeline.find((point) => point.event === "before sortie 3")!;
    const at = timeline.find((point) => point.event === "sortie 3")!;
    expect(before.tDays).toBe(at.tDays);
    expectRel(at.usedKg - before.usedKg, perSortieKg, 1e-12);
    expect(timeline.filter((point) => point.event.startsWith("sortie "))).toHaveLength(20);
  });

  test("every sortie is marked, even at the highest cadence over the longest campaign", () => {
    const { params, result } = run({ ...EQUATORIAL, sortiesPerYear: 52, missionYears: 20 });
    const timeline = campaignTimeline(params, result);
    const sorties = timeline.filter((point) => /^sortie \d+$/.test(point.event));
    expect(sorties).toHaveLength(1040);
    expect(timeline.filter((point) => point.event.startsWith("before sortie "))).toHaveLength(1040);
    expectRel(sorties.at(-1)!.usedKg, result.campaign.cumulativeUsedKg, 1e-12);
  });

  test("payback falls on the first sortie that clears the spend", () => {
    for (const input of [{ ...EQUATORIAL, sortiesPerYear: 9 }, { ...PROPELLANT, sortiesPerYear: 8, McargoDown: 5000 }]) {
      const { params, result } = run(input);
      const { firstProductDay, sortieIntervalDays, paybackDays } = result.campaign;
      const k = (paybackDays! - firstProductDay) / sortieIntervalDays!;
      expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-9);
      const at = campaignAt(params, result, paybackDays!);
      const previous = campaignAt(params, result, paybackDays! - sortieIntervalDays!);
      expect(at.leoMassSavedKg).toBeGreaterThanOrEqual(at.leoMassSpentKg * (1 - 1e-12));
      expect(previous.leoMassSavedKg).toBeLessThan(previous.leoMassSpentKg);
      expect(campaignAt(params, result, paybackDays! - 1).leoMassSavedKg).toBeLessThan(at.leoMassSpentKg);
    }
  });
});

describe("tank drawdown agrees with the demand", () => {
  test.each([
    ["oversized plant", EQUATORIAL],
    ["plant short of demand", { ...EQUATORIAL, sortiesPerYear: 20 }],
    ["propellant tanker", { ...PROPELLANT, sortiesPerYear: 8, McargoDown: 5000 }]
  ] as Array<[string, Partial<SimParams>]>)("%s: stores stay in bounds and sorties draw the demand's use", (_name, input) => {
    const { params, result } = run(input);
    const refuel = result.refuel!;
    const timeline = refuelTimeline(params, result);
    const capacity = (stream: string, load: number) =>
      Math.max(load, result.cryo.inventories.find((inventory) => inventory.stream === stream)?.reserveInventoryKg ?? 0);
    for (const point of timeline) {
      expect(point.o2Kg).toBeGreaterThanOrEqual(0);
      expect(point.fuelKg).toBeGreaterThanOrEqual(0);
      expect(point.o2Kg).toBeLessThanOrEqual(capacity("lox", refuel.oxidizerPerSortieKg) * (1 + 1e-12));
      expect(point.fuelKg).toBeLessThanOrEqual(capacity("lh2", refuel.fuelPerSortieKg) * (1 + 1e-12));
    }
    expect(timeline[0]!.tDays).toBe(result.campaign.firstProductDay);
    // Starting empty, the draw per sortie matches the use at steady rate.
    const befores = timeline.filter((point) => point.event.startsWith("before sortie"));
    const afters = timeline.filter((point) => /^sortie \d+$/.test(point.event));
    expect(befores.length).toBe(afters.length);
    expect(befores.length).toBeGreaterThanOrEqual(1);
    const interval = 365 / params.sortiesPerYear;
    for (let i = 1; i < befores.length; i += 1) {
      const drawnO2 = befores[i]!.o2Kg - afters[i]!.o2Kg;
      const drawnH2 = befores[i]!.fuelKg - afters[i]!.fuelKg;
      expectRel(drawnO2, refuel.isruO2KgPerDay * interval, 1e-9);
      expectRel(drawnH2, refuel.isruFuelKgPerDay * interval, 1e-9);
    }
  });

  test("a one-stream store larger than a sortie shares its capacity between the gases", () => {
    for (const storageStream of ["custom", "lox", "lh2"] as const) {
      const { params, result } = run({ ...PROPELLANT, storageStream, reserveDays: 120 });
      const refuel = result.refuel!;
      const [store] = result.cryo.inventories;
      const capacityKg = store!.reserveInventoryKg;
      const loadKg = refuel.oxidizerPerSortieKg + refuel.fuelPerSortieKg;
      expect(capacityKg, storageStream).toBeGreaterThan(2 * loadKg);
      const timeline = refuelTimeline(params, result);
      for (const point of timeline) expect(point.o2Kg + point.fuelKg).toBeLessThanOrEqual(capacityKg * (1 + 1e-12));
      // A year between sorties fills both shares, and a sortie takes only its load.
      const before = timeline.find((point) => point.event === "before sortie 1")!;
      const after = timeline.find((point) => point.event === "sortie 1")!;
      expectRel(before.o2Kg, (capacityKg * refuel.oxidizerPerSortieKg) / loadKg, 1e-12);
      expectRel(before.fuelKg, (capacityKg * refuel.fuelPerSortieKg) / loadKg, 1e-12);
      expectRel(after.o2Kg, before.o2Kg - refuel.oxidizerPerSortieKg, 1e-12);
      expectRel(after.fuelKg, before.fuelKg - refuel.fuelPerSortieKg, 1e-12);
    }
    // At the equator the one store holds only oxygen.
    const { params, result } = run({ ...EQUATORIAL, storageStream: "custom", reserveDays: 120 });
    const before = refuelTimeline(params, result).find((point) => point.event === "before sortie 1")!;
    expect(before.o2Kg).toBe(result.cryo.inventories[0]!.reserveInventoryKg);
    expect(before.fuelKg).toBe(0);
  });

  test("no demand, no drawdown", () => {
    const { params, result } = run({});
    expect(refuelTimeline(params, result)).toEqual([]);
  });
});

describe("sizing the plant to its demand", () => {
  test.each([
    ["equatorial crewed sortie", EQUATORIAL, "oxygen"],
    ["equatorial tanker", { ...EQUATORIAL, sortiesPerYear: 8, McargoDown: 5000 }, "oxygen"],
    ["ilmenite on basalt", { ...EQUATORIAL, equatorialProcess: "ilmenite", ilmFeed: "basalt" }, "oxygen"],
    ["polar propellant", PROPELLANT, "hydrogen"],
    ["polar propellant, passive storage", { ...PROPELLANT, cryoControlMode: "passive", sortiesPerYear: 4 }, "hydrogen"]
  ] as [string, Partial<SimParams>, string][])("%s: the smallest plant that meets the demand for all it makes", (_name, input, limitedBy) => {
    const sizing = sizeToDemand(input)!;
    expect(sizing.bound).toBe("within");
    expect(sizing.limitedBy).toBe(limitedBy);
    const at = (scale: number) => simulate({ ...input, targetKgPerDay: sizing.targetKgPerDay * scale }).refuel!;
    const sized = at(1);
    // Each component the plant makes meets its demand...
    expectRel(sized.isruO2KgPerDay, sized.demandO2KgPerDay, 1e-9);
    if (sized.supplyFuelKgPerDay > 0) expectRel(sized.isruFuelKgPerDay, sized.demandFuelKgPerDay, 1e-9);
    // ...a larger plant adds nothing the lander burns, and a smaller one supplies less.
    expectRel(at(1.01).usedKgPerDay, sized.usedKgPerDay, 1e-9);
    expect(at(0.99).usedKgPerDay).toBeLessThan(sized.usedKgPerDay * (1 - 1e-4));
  });

  test("without storage losses the equatorial plant is the oxygen demand over availability", () => {
    const { params, result } = run(EQUATORIAL);
    const sizing = sizeToDemand(EQUATORIAL)!;
    expectRel(sizing.targetKgPerDay, result.refuel!.demandO2KgPerDay / params.plantAvailability, 1e-9);
    // Sized from below, so no float residue shows as surplus.
    expect(simulate({ ...EQUATORIAL, targetKgPerDay: sizing.targetKgPerDay }).refuel!.surplusKgPerDay).toBe(0);
  });

  test("the polar plant sized to its hydrogen leaves oxygen over", () => {
    // Water splits richer in oxygen than the lander's O/F 6 burns it, so the
    // hydrogen sets the size and the plant meets the whole demand.
    const sized = simulate({ ...PROPELLANT, targetKgPerDay: sizeToDemand(PROPELLANT)!.targetKgPerDay }).refuel!;
    expectRel(sized.surplusKgPerDay, sized.supplyO2KgPerDay - sized.demandO2KgPerDay, 1e-9);
    expect(sized.surplusKgPerDay).toBeGreaterThan(0);
    expect(sized.earthPropellantKgPerYear).toBeLessThan(1e-6);
    expectRel(sized.isruShare, 1, 1e-9);
  });

  test("the target is held at its bounds when the demand lies outside them", () => {
    const light = sizeToDemand({
      ...EQUATORIAL, sortiesPerYear: 0.5, McargoDown: 0, McargoUp: 0, MdryReusable: 2000, dvDescent: 1800, dvAscent: 1700, IspReusable: 465
    })!;
    expect(light).toEqual({ targetKgPerDay: PARAM_META.targetKgPerDay.min, limitedBy: "oxygen", bound: "min" });
    const heavy = sizeToDemand({
      ...EQUATORIAL, sortiesPerYear: 52, McargoDown: 60000, McargoUp: 30000, dvDescent: 3200, dvAscent: 3000, IspReusable: 350
    })!;
    expect(heavy).toEqual({ targetKgPerDay: PARAM_META.targetKgPerDay.max, limitedBy: "oxygen", bound: "unmet" });
    // Passive stores with the thinnest blanket boil off all the hydrogen at any
    // size: the demand cannot be met, so the target holds at its maximum.
    const thin = { ...PROPELLANT, polarLayout: "ridge", cryoControlMode: "passive", Nmli: 5 } as const;
    expect(simulate({ ...thin, targetKgPerDay: PARAM_META.targetKgPerDay.max }).refuel!.supplyFuelKgPerDay).toBe(0);
    expect(sizeToDemand(thin)).toEqual({ targetKgPerDay: PARAM_META.targetKgPerDay.max, limitedBy: "hydrogen", bound: "unmet" });
  });

  // v0.47: tanks beside a crater mine are in shadow, so the tanks that boil off stand on the ridge.
  const COOLED = { ...PROPELLANT, polarLayout: "ridge", cryoControlMode: "capacity-limited", Nmli: 5, coolerCapacityW: 5000, reserveDays: 120 } as const;
  const coveredAt = (input: Partial<SimParams>, targetKgPerDay: number): number => {
    const refuel = simulate({ ...input, targetKgPerDay }).refuel!;
    return Math.min(refuel.supplyO2KgPerDay / refuel.demandO2KgPerDay, refuel.supplyFuelKgPerDay / refuel.demandFuelKgPerDay);
  };

  test("a window narrower than a grid step: the peak between grid sizes is searched", () => {
    // Coverage meets the demand only from about 287 to 288 kg/day, where the
    // stores reach the cooler's capacity; the grid sizes either side fall short.
    const narrow = { ...COOLED, sortiesPerYear: 1.72 };
    expect(coveredAt(narrow, 278.1)).toBeLessThan(1);
    expect(coveredAt(narrow, 313.2)).toBeLessThan(1);
    const sizing = sizeToDemand(narrow)!;
    expect(sizing.bound).toBe("within");
    expect(sizing.limitedBy).toBe("hydrogen");
    expectRel(sizing.targetKgPerDay, 286.75, 0.001);
    expectRel(coveredAt(narrow, sizing.targetKgPerDay), 1, 1e-9);
    expect(coveredAt(narrow, sizing.targetKgPerDay * 0.99)).toBeLessThan(1);
  });

  test("a demand no size meets: the size that comes closest, not the largest", () => {
    // Two sorties a year peak short of the demand at the cooler's knee and
    // fall away beyond it, so the maximum would be the worst choice.
    const short = { ...COOLED, sortiesPerYear: 2 };
    const sizing = sizeToDemand(short)!;
    expect(sizing.bound).toBe("unmet");
    expect(sizing.limitedBy).toBe("hydrogen");
    expectRel(sizing.targetKgPerDay, 287.92, 0.001);
    const closest = coveredAt(short, sizing.targetKgPerDay);
    expect(closest).toBeLessThan(1);
    for (const scale of [0.98, 1.02]) expect(coveredAt(short, sizing.targetKgPerDay * scale)).toBeLessThan(closest);
    expect(coveredAt(short, PARAM_META.targetKgPerDay.max)).toBeLessThan(closest);
  });

  test("a capacity-limited cooler: the smallest plant that meets the demand, not the largest", () => {
    // Above about 200 kg/day the stores outgrow a 3 kW cooler and boil off all
    // their hydrogen, so the largest plant meets nothing while a small one does.
    const cooled = { ...PROPELLANT, polarLayout: "ridge", sortiesPerYear: 0.5, cryoControlMode: "capacity-limited", Nmli: 10, coolerCapacityW: 3000, reserveDays: 120 } as const;
    expect(simulate({ ...cooled, targetKgPerDay: PARAM_META.targetKgPerDay.max }).refuel!.supplyFuelKgPerDay).toBe(0);
    const sizing = sizeToDemand(cooled)!;
    expect(sizing.bound).toBe("within");
    expect(sizing.limitedBy).toBe("hydrogen");
    expectRel(sizing.targetKgPerDay, 84, 0.05);
    const sized = simulate({ ...cooled, targetKgPerDay: sizing.targetKgPerDay }).refuel!;
    expectRel(sized.isruFuelKgPerDay, sized.demandFuelKgPerDay, 1e-9);
    expect(simulate({ ...cooled, targetKgPerDay: sizing.targetKgPerDay * 0.99 }).refuel!.supplyFuelKgPerDay).toBeLessThan(sized.demandFuelKgPerDay);
  });

  test("inputs are clamped before sizing, and the current target does not matter", () => {
    expect(sizeToDemand({ ...EQUATORIAL, sortiesPerYear: 500 })).toEqual(sizeToDemand({ ...EQUATORIAL, sortiesPerYear: 52 }));
    expect(sizeToDemand({ ...EQUATORIAL, targetKgPerDay: 50 })).toEqual(sizeToDemand(EQUATORIAL));
  });

  test("no demand applies: nothing to size", () => {
    expect(sizeToDemand({})).toBeNull();
    expect(sizeToDemand({ site: "polar", refuelDemand: "lander" })).toBeNull();
    expect(sizeToDemand({ site: "polar", enableSabatier: true, polarProduct: "propellant", refuelDemand: "lander" })).toBeNull();
  });
});

describe("methane landers (v0.55)", () => {
  const METHANE = { refuelDemand: "lander", landerFuel: "methane" } as const;
  const SABATIER = { ...METHANE, site: "polar", enableSabatier: true, sortiesPerYear: 8, McargoDown: 5000 } as const;

  test("a soil plant gives oxygen, and twice as much fuel comes from Earth", () => {
    const hydrogen = simulate(EQUATORIAL).refuel!;
    const { refuel: methane, warnings } = simulate(METHANE);
    expectRel(methane!.propellantPerSortieKg, 55438, 0.001);
    expectRel(methane!.oxidizerPerSortieKg / methane!.fuelPerSortieKg, 3.5, 1e-12);
    expect(methane!.supplyFuelKgPerDay).toBe(0);
    expectRel(methane!.earthPropellantKgPerYear, methane!.fuelPerSortieKg, 1e-9);
    expectRel(methane!.earthPropellantKgPerYear / hydrogen.earthPropellantKgPerYear, 2.02, 0.01);
    expect(warnings.some((warning) => warning.id === "refuel-tank-exceeded")).toBe(false);
  });

  test("only a methane lander can use a Sabatier plant, whose products balance", () => {
    expect(simulate({ ...SABATIER, landerFuel: "hydrogen" }).refuel).toBeNull();
    const { refuel, production, campaign, cryo } = simulate(SABATIER);
    expect(refuel!.isruShare).toBe(1);
    expect(refuel!.supplyFuelKgPerDay).toBeGreaterThan(0);
    // Everything stored is used, left over, or lost: hydrogen the loop did not react is left over.
    expectRel(refuel!.usedKgPerDay + refuel!.surplusKgPerDay, campaign.deliveredKgPerDay, 1e-9);
    expect(refuel!.surplusKgPerDay).toBeGreaterThan(refuel!.supplyO2KgPerDay + refuel!.supplyFuelKgPerDay - refuel!.usedKgPerDay);
    const methaneStore = cryo.inventories.find((store) => store.stream === "lch4")!;
    expect(methaneStore.reserveInventoryKg).toBeGreaterThanOrEqual(refuel!.fuelPerSortieKg * (1 - 1e-12));
    // The loop's carbon is landed from Earth, and weighs more than the methane it makes.
    expectRel(production.co2ImportedKgPerDay / production.ch4KgPerDay, 2.75, 1e-9);
    expect(campaign.paybackDays).toBeNull();
  });

  test("the polar plant that splits its water gives a methane lander oxygen alone", () => {
    const { refuel } = simulate({ ...PROPELLANT, landerFuel: "methane" });
    expect(refuel!.supplyO2KgPerDay).toBeGreaterThan(0);
    expect(refuel!.supplyFuelKgPerDay).toBe(0);
  });

  test("each lander reads its own engine", () => {
    expect(simulate({ ...METHANE, IspReusable: 380, mixtureRatio: 5 }).refuel).toEqual(simulate(METHANE).refuel);
    expect(simulate({ ...EQUATORIAL, IspMethalox: 340, mixtureRatioMethalox: 3 }).refuel).toEqual(simulate(EQUATORIAL).refuel);
  });

  test("a Sabatier plant is sized by its methane, and its store draws down to zero or more", () => {
    const sizing = sizeToDemand(SABATIER)!;
    expect(sizing.limitedBy).toBe("methane");
    expectRel(sizing.targetKgPerDay, 566.9, 0.001);
    const { params } = normalizeParams({ ...SABATIER, targetKgPerDay: sizing.targetKgPerDay });
    const result = simulate(params);
    expectRel(result.refuel!.isruFuelKgPerDay, result.refuel!.demandFuelKgPerDay, 1e-9);
    for (const point of refuelTimeline(params, result)) {
      expect(point.o2Kg).toBeGreaterThanOrEqual(0);
      expect(point.fuelKg).toBeGreaterThanOrEqual(0);
    }
  });

  test("hauling cargo carries methane down where the plant makes none", () => {
    const soil = simulate({ deliveryLander: "refuelled", landerFuel: "methane" }).haul!;
    expect(soil.earthFuelPerFlightKg).toBeGreaterThan(simulate({ deliveryLander: "refuelled" }).haul!.earthFuelPerFlightKg * 1.8);
    const loop = simulate({ site: "polar", enableSabatier: true, deliveryLander: "refuelled", landerFuel: "methane" }).haul!;
    expect(loop.earthFuelPerFlightKg).toBe(0);
    expect(simulate({ site: "polar", enableSabatier: true, deliveryLander: "refuelled" }).haul).toBeNull();
  });

  test("oxygen left over when hauling runs out of methane is still credited", () => {
    const { campaign, haul } = simulate({ site: "polar", enableSabatier: true, deliveryLander: "refuelled", landerFuel: "methane" });
    expect(haul!.supplyShare).toBeGreaterThan(0);
    expect(haul!.supplyShare).toBeLessThan(1);
    const made = (campaign.cumulativeUsedKg / campaign.usedKgPerDay) * campaign.deliveredKgPerDay;
    expectRel(campaign.cumulativeUsedKg, 255_500, 1e-3);
    expectRel(campaign.cumulativeUsedKg + haul!.productBurnedKg, made, 1e-9);
    // Oxygen alone, or both components in the engine's ratio, leave nothing.
    for (const params of [{}, { site: "polar" as const, polarProduct: "propellant" as const }]) {
      const all = simulate({ ...params, deliveryLander: "refuelled", sparesFracPerYear: 0.3, targetKgPerDay: 10 });
      expect(all.haul!.supplyShare).toBeLessThan(1);
      expect(all.campaign.usedKgPerDay).toBe(0);
    }
  });
});

describe("propellant sold to an orbiting depot (v0.56)", () => {
  const SOIL: Partial<SimParams> = { refuelDemand: "depot" };
  const ICE: Partial<SimParams> = { site: "polar", polarProduct: "propellant", refuelDemand: "depot" };

  test("a flight closes: what leaves the plant is lifted, burned, or came from orbit", () => {
    for (const params of [SOIL, ICE, { ...SOIL, landerFuel: "methane" as const }]) {
      const { params: full } = normalizeParams({ ...DEFAULTS, ...params });
      const depot = simulate(full).depot!;
      const { isp, mixtureRatio } = landerEngine(full);
      const ve = isp * PHYSICAL_CONSTANTS.g0.value;
      expectRel(depot.productPerFlightKg + depot.earthFuelPerFlightKg, full.depotLoadKg + depot.propellantPerFlightKg, 1e-12);
      // Fly it: up full, down with the empty tank and the next flight's fuel.
      const dry = full.MdryReusable + full.fDepotTank * full.depotLoadKg;
      const top = (dry + full.depotLoadKg + depot.propellantPerFlightKg) / Math.exp(full.dvAscent / ve) - full.depotLoadKg;
      const landed = (top + depot.earthFuelPerFlightKg) / Math.exp(full.dvDescent / ve);
      expectRel(landed, dry + depot.earthFuelPerFlightKg, 1e-9);
      const fuel = depot.propellantPerFlightKg / (1 + mixtureRatio);
      expect(depot.earthFuelPerFlightKg).toBeCloseTo(params === ICE ? 0 : fuel, 6);
    }
  });

  test("a kilogram sold in orbit is worth less than one used on the surface, and most from ice", () => {
    const soil = simulate(SOIL);
    const ice = simulate(ICE);
    expectRel(soil.depot!.leoSavedPerProductKg, 1.67, 0.003);
    expectRel(ice.depot!.leoSavedPerProductKg, 2.124, 0.003);
    expectRel(soil.campaign.paybackDays!, 1069, 0.003);
    expectRel(ice.campaign.paybackDays!, 1042, 0.003);
    expect(simulate({ ...SOIL, landerFuel: "methane" }).depot!.leoSavedPerProductKg).toBeLessThan(soil.depot!.leoSavedPerProductKg);
    // A higher depot costs more to reach, and less to supply from Earth.
    const high = simulate({ ...ICE, dvDescent: 2700, dvAscent: 2700 }).depot!;
    expect(high.leoSavedPerProductKg).toBeLessThan(ice.depot!.leoSavedPerProductKg);
    expect(high.orbitLeoPerKg).toBeLessThan(ice.depot!.orbitLeoPerKg);
    for (const { campaign, depot } of [soil, ice]) expect(campaign.creditPerProductKg).toBe(depot!.leoSavedPerProductKg);
    expect(simulate({}).campaign.creditPerProductKg).toBe(DEFAULTS.gearRatio);
  });

  test("the plant's output sets the flights, and enough tankers to fly them", () => {
    const { depot, campaign } = simulate(SOIL);
    expectRel(depot!.flightsPerYear * depot!.productPerFlightKg, campaign.usedKgPerDay * 365, 1e-9);
    expect(depot!.tankers).toBe(Math.ceil(depot!.flightsPerYear / DEFAULTS.depotFlightsPerTanker));
    const busier = simulate({ ...SOIL, depotFlightsPerTanker: 6 });
    expect(busier.depot!.tankers).toBe(1);
    expectRel(busier.depot!.tankersLeoKg, depot!.tankersLeoKg / 2, 1e-9);
    expect(campaign.leoMassSpentKg - busier.campaign.leoMassSpentKg).toBeGreaterThan(depot!.tankersLeoKg / 2);
    expect(busier.campaign.resupplyKgPerYear).toBeLessThan(campaign.resupplyKgPerYear);
  });

  test("the timeline charges the tankers when production starts and ends on the totals", () => {
    for (const params of [SOIL, ICE, { ...SOIL, deliveryLander: "refuelled" as const }]) {
      const { params: full } = normalizeParams({ ...DEFAULTS, ...params });
      const result = simulate(full);
      const end = campaignTimeline(full, result).at(-1)!;
      expectRel(end.leoMassSpentKg, result.campaign.leoMassSpentKg, 1e-9);
      expectRel(end.leoMassSavedKg, result.campaign.leoMassSavedKg, 1e-9);
    }
  });

  test("hauling cargo with the depot's tankers sends no other lander", () => {
    expect(simulate({ ...SOIL, deliveryLander: "refuelled" }).haul!.landerLeoKg).toBe(0);
    expect(simulate({ deliveryLander: "refuelled" }).haul!.landerLeoKg).toBeGreaterThan(0);
  });

  test("the fleet flies the hauled cargo as well as the sales", () => {
    // Sales alone nearly fill one tanker's year; a few hauling flights need a second.
    const full: Partial<SimParams> = { ...SOIL, targetKgPerDay: 1030, depotFlightsPerTanker: 6 };
    const expendable = simulate(full);
    const hauled = simulate({ ...full, deliveryLander: "refuelled" });
    expect([expendable.depot!.tankers, expendable.depot!.haulTankers]).toEqual([1, 0]);
    expect([hauled.depot!.tankers, hauled.depot!.haulTankers]).toEqual([2, 1]);
    expectRel(hauled.depot!.tankersLeoKg, 2 * expendable.depot!.tankersLeoKg, 1e-12);
    // The extra tanker and its spares count against hauling: the gain is the ledger's own difference.
    const net = (r: SimResult): number => r.campaign.leoMassSavedKg - r.campaign.leoMassSpentKg;
    expectRel(hauled.haul!.netLeoGainKg, net(hauled) - net(expendable), 1e-6);
    // Any mix of plants flies within its fleet's yearly capacity.
    for (const params of [full, SOIL, ICE, { ...SOIL, landerPayloadKg: 3000, landingsPerYear: 12 }, { ...SOIL, McargoDown: 5000, depotFlightsPerTanker: 1 }]) {
      const { params: p } = normalizeParams({ ...DEFAULTS, ...params, deliveryLander: "refuelled" });
      const { depot, haul, campaign } = simulate(p);
      const supplies = (haul!.supplyShare * (campaign.resupplyKgPerYear + campaign.feedKgPerYear)) / haul!.netCargoKg;
      expect(depot!.flightsPerYear + supplies).toBeLessThanOrEqual(depot!.tankers * p.depotFlightsPerTanker + 1e-6);
    }
  });

  test("a flight that leaves nothing in orbit sells nothing, and says so", () => {
    const result = simulate({ ...SOIL, landerFuel: "methane", depotLoadKg: 5000, fDepotTank: 0.5, dvDescent: 3000, dvAscent: 3000 });
    expect(result.depot).toBeNull();
    expect(result.campaign.usedKgPerDay).toBe(0);
    expect(result.campaign.paybackDays).toBeNull();
    expect(result.warnings.map((warning) => warning.id)).toContain("depot-no-gain");
    // Oxygen for a plant whose lander it cannot fuel is not a sale either.
    const sabatier = simulate({ site: "polar", enableSabatier: true, refuelDemand: "depot" });
    expect(sabatier.depot).toBeNull();
    expect(sizeToDemand(normalizeParams({ ...DEFAULTS, ...SOIL }).params)).toBeNull();
  });
});
