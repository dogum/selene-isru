import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import type { SimParams } from "../src/types";
import { depotFlight, wheelDustReachM, beamCapture, beamEfficiency, beamHardware, braytonCycleAt, braytonOperating, cableDesign, cableLink, cableMassKg, converterEfficiencies, conversionKgPerKwe, DEFAULTS, feedSoil, fissionEfficiency, cableInputKw, fissionShieldKg, galacticDoseMSvPerDay, horizonKm, landingDustMgCm2, landingPadDesign, landingZoneGeometry, lineEfficiency, fissionScaleFactor, nightStore, nuclearMassAtKwe, PARAM_META, PHYSICAL_CONSTANTS, radiatorFluxWPerM2, radiatorM2PerKw, radiatorTemperaturesK, reactorEarthworkKg, RIDGE_SUNLIGHT, RIDGE_TEMPERATURES, secElecJPerKg, secSubJPerKg, shieldMassKg, simulate, soilOxygenKgPerKg, sortiePropellantKg, terrainClearKm } from "../src/index";

const J_PER_KWH = 3_600_000;
const suite = JSON.parse(
  readFileSync(new URL("./fixtures/external-benchmarks.json", import.meta.url), "utf8")
) as {
  benchmarks: Array<{
    id: string;
    kind: string;
    inputs?: Record<string, number>;
    expected: number | string | Record<string, number>;
    relativeTolerance?: number;
  }>;
};

function benchmark(id: string): (typeof suite.benchmarks)[number] {
  const found = suite.benchmarks.find((item) => item.id === id);
  if (found === undefined) throw new Error(`Missing benchmark ${id}`);
  return found;
}

function expectRelative(actual: number, item: ReturnType<typeof benchmark>): void {
  expect(typeof item.expected).toBe("number");
  const expected = item.expected as number;
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(Math.abs(expected) * (item.relativeTolerance ?? 0));
}

/** Conversion and power management at the scaling reference, the converters' own radiators included [kg per generated kWe]. */
function conversionWithCooling(params: typeof DEFAULTS): number {
  const run = simulate(params);
  const sentKw = (run.power.fissionThermalW / 1000) * fissionEfficiency(params);
  return conversionKgPerKwe(params, params.QscaleRefKwt) + run.power.converterRadiatorKg / sentKw;
}

function expectRelative2(actual: number, expected: number, relTol: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(Math.abs(expected) * relTol);
}

describe("external analytical benchmarks (separate from implementation parity)", () => {
  test("Faraday oxygen SEC anchor", () => {
    const item = benchmark("faraday-o2-default");
    expectRelative(
      secElecJPerKg(item.inputs!.cellVoltageV!, item.inputs!.currentEfficiency!) / J_PER_KWH,
      item
    );
  });

  test.each(["polar-sublimation-5wt", "polar-sublimation-0p5wt"])("%s", (id) => {
    const item = benchmark(id);
    const input = item.inputs!;
    expectRelative(
      secSubJPerKg(
        input.iceMassFraction!,
        input.regolithHeatCapacity!,
        input.startTemperatureK!,
        input.sublimationTemperatureK!
      ) / J_PER_KWH,
      item
    );
  });

  test("polar defaults identify their site-profile anchor", () => {
    const item = benchmark("shackleton-rim-profile");
    const expected = item.expected as Record<string, number>;
    expect(DEFAULTS.polarIlluminationFraction).toBe(expected.illuminationFraction);
    expect(DEFAULTS.polarLongestShadowHours).toBe(expected.longestShadowHours);
  });

  test("polar defaults sit inside the best-site darkness range", () => {
    const expected = benchmark("connecting-ridge-best-site").expected as Record<string, number>;
    expect(DEFAULTS.polarLongestShadowHours).toBeLessThanOrEqual(expected.longestDarknessDaysMax! * 24);
    expect(DEFAULTS.polarIlluminationFraction).toBeLessThan(expected.illuminationFraction2m!);
  });

  test("named ridges sit above NASA's ground map and below the best mast site", () => {
    const ground = benchmark("mazarico-2011-ridge-sunlight").expected as Record<string, number>;
    const best = benchmark("connecting-ridge-best-site").expected as Record<string, number>;
    expect(Object.keys(ground).sort()).toEqual(Object.keys(RIDGE_SUNLIGHT).sort());
    for (const [ridge, light] of Object.entries(RIDGE_SUNLIGHT)) {
      const gain = light.fraction - ground[ridge]!;
      expect(gain, ridge).toBeGreaterThan(0.05);
      expect(gain, ridge).toBeLessThan(0.12);
      expect(light.fraction, ridge).toBeLessThan(best.illuminationFraction10m!);
    }
    expect(RIDGE_SUNLIGHT["connecting-ridge"].longestShadowHours).toBeLessThanOrEqual(best.longestDarknessDaysMax! * 24);
  });

  test("the molten regolith reactor tracks the MIT study across reactor sizes", () => {
    const i = benchmark("schreiner-2015-mre-reactor").inputs as unknown as Record<string, number[]> & { operatingDaysPerYear: number };
    const plant = (kgPerYear: number) => simulate({ soilType: "highTiMare", targetKgPerDay: kgPerYear / i.operatingDaysPerYear });
    const close = (actual: number, expected: number, tolerance: number) =>
      expect(Math.abs(actual / expected - 1), `${actual} vs ${expected}`).toBeLessThanOrEqual(tolerance);
    i.massKgPerYear!.forEach((size, n) => {
      const run = plant(size);
      expect(run.electrolysis.reactorCount).toBe(1);
      close(run.logistics.manifest.find((row) => row.subsystem === "reactor/plant")!.massKg, i.massKg![n]!, 0.03);
    });
    i.lossKgPerYear!.forEach((size, n) => close(plant(size).electrolysis.shellLossW / 1000, i.shellLossKw![n]!, 0.04));
    i.energyKgPerYear!.forEach((size, n) => {
      const run = plant(size);
      const kg = run.production.o2KgPerDay;
      const reactorKwh = (run.electrolysis.secElec_JPerKg + run.electrolysis.secThermal_JPerKg) / 3.6e6 + (run.electrolysis.shellLossW * 24) / 1000 / kg;
      close(reactorKwh, i.reactorKwhPerKg![n]!, 0.05);
    });
    // The study's highlands reactor leaks more heat at the same size.
    const highlands = simulate({ soilType: "highlands", targetKgPerDay: 10_000 / i.operatingDaysPerYear });
    close(highlands.electrolysis.shellLossW / 1000, benchmark("schreiner-2015-mre-reactor").inputs!.highlandsShellLossKw!, 0.04);
  });

  test("the Moon Base's soil is close to what Chandrayaan-3 measured on the highlands", () => {
    const measured = benchmark("chandrayaan-3-2024-highland-soil").inputs!;
    const soil = feedSoil({ ...DEFAULTS, site: "ridge" });
    expect(Math.abs(soil.oxideAl2O3 - measured.al2o3!)).toBeLessThanOrEqual(0.02);
    expect(Math.abs(soil.oxideFeO + soil.oxideMgO - measured.feoPlusMgo!)).toBeLessThanOrEqual(0.02);
    // The mare soil it used to melt is not.
    expect(Math.abs(feedSoil(DEFAULTS).oxideAl2O3 - measured.al2o3!)).toBeGreaterThan(0.1);
  });

  test("ridge and crater temperatures agree with Diviner's readings by season", () => {
    const item = benchmark("diviner-seasonal-ridge-check");
    expect(Object.keys(item.inputs!).sort()).toEqual(Object.keys(RIDGE_TEMPERATURES).sort());
    for (const [ridge, readK] of Object.entries(item.inputs!)) {
      const ground = RIDGE_TEMPERATURES[ridge as keyof typeof RIDGE_TEMPERATURES];
      expect(Math.abs(ground.warmestK / readK - 1), ridge).toBeLessThanOrEqual(item.relativeTolerance!);
    }
    const floors = item.expected as Record<string, number>;
    for (const floorK of Object.values(floors)) expect(Math.abs(DEFAULTS.Tpsr - floorK)).toBeLessThan(6);
  });

  test("polar extraction calibration reproduces the NASA baseline case", () => {
    const item = benchmark("kleinhenz-paz-2020-polar-water");
    const expected = item.expected as Record<string, number>;
    const result = simulate({ site: "polar", ...item.inputs });
    const tolerance = item.relativeTolerance ?? 0;
    const heaterPowerKW =
      ((result.thermal.secSub_JPerKg! + result.thermal.heaterLoss_JPerKg!) * item.inputs!.targetKgPerDay!) / 86_400 / 1000;
    expect(Math.abs(result.thermal.extractorMassKg - expected.extractorMassKg!)).toBeLessThanOrEqual(expected.extractorMassKg! * tolerance);
    expect(Math.abs(heaterPowerKW - expected.heaterPowerKW!)).toBeLessThanOrEqual(expected.heaterPowerKW! * tolerance);
  });

  test("the extractor's heat need fits inside NASA's newer auger dryer", () => {
    const item = benchmark("collins-2023-auger-dryer-heat");
    const i = item.inputs as Record<string, number>;
    const waterKgPerS = (i.wetSoilKgPerHour! * i.iceMassFraction!) / 3600;
    const needKW = (secSubJPerKg(i.iceMassFraction!, i.regolithHeatCapacity!, i.startTemperatureK!, i.sublimationTemperatureK!) * waterKgPerS) / 1000;
    const share = needKW / (item.expected as number);
    expect(share).toBeCloseTo(0.814, 3);
    // The calibrated flight unit is the more pessimistic of the two.
    expect(DEFAULTS.etaSubHeater).toBeLessThan(share);
  });

  test("polar propellant calibration reproduces the NASA baseline", () => {
    const item = benchmark("kleinhenz-paz-2020-polar-propellant");
    const expected = item.expected as Record<string, number>;
    const result = simulate({ site: "polar", polarProduct: "propellant", ...item.inputs });
    const stream = (name: string) => result.cryo.inventories.find((inventory) => inventory.stream === name)!;
    const plant = result.logistics.manifest.find((row) => row.subsystem === "reactor/plant")!.massKg;
    const actual: Record<string, number> = {
      electrolysisPowerKW: result.energy.balances.find((row) => row.id === "water-electrolysis-energy")!.electricalInputW / 1000,
      h2LiquefactionPowerKW: stream("lh2").conditioningPowerW / 1000,
      o2LiquefactionPowerKW: stream("lox").conditioningPowerW / 1000,
      electrolyzerMassKg: plant - result.thermal.extractorMassKg,
      h2LiquefierMassKg: stream("lh2").liquefierMassKg,
      o2LiquefierMassKg: stream("lox").liquefierMassKg
    };
    for (const [key, value] of Object.entries(expected)) {
      expect(Math.abs(actual[key]! - value), key).toBeLessThanOrEqual(value * item.relativeTolerance!);
    }
  });

  test("NASA's two water tankers and its mine and ridge loads (v0.43)", () => {
    const item = benchmark("kleinhenz-paz-2020-ridge-tankers");
    const { powerMargin, ...inputs } = item.inputs as Record<string, number>;
    const expected = item.expected as Record<string, number>;
    const result = simulate({ site: "polar", chiIce: 0.05, polarLayout: "ridge", polarProduct: "propellant", ...inputs });
    const plant = result.ridgePlant!;
    expect(plant.tankerCount).toBe(expected.tankers);
    expectRelative2(plant.tankerFleetKg, expected.tankersMassKg!, 0.03);
    expectRelative2((plant.minePowerW / 1000) * powerMargin!, expected.minePowerKW!, 0.03);
    const ridgeW = plant.ridgePowerW - result.cryo.cryocoolerPowerW;
    expectRelative2((ridgeW / 1000) * powerMargin!, expected.ridgePowerKW!, 0.02);
  });

  test("fission slope from NASA's surface Brayton systems, 100 to 500 kWe (v0.19)", () => {
    const item = benchmark("mason-2001-surface-brayton-scaling");
    expect(item.kind).toBe("calibration");
    const i = item.inputs as Record<string, number>;
    const mass100 = i.power100Kwe! * i.specificMass100KgPerKwe!;
    const mass500 = i.power500Kwe! * i.specificMass500KgPerKwe!;
    const marginal = (mass500 - mass100) / (i.power500Kwe! - i.power100Kwe!);
    expectRelative2(marginal, item.expected as number, 1e-9);
    // v0.21: the shield grows with power, so the model's marginal mass between the
    // two systems, shield included, is Mason's. v0.22: so does the reactor and
    // conversion's economy of scale; the model lands 2.55 t lighter at both.
    // v0.24: the radiator spans the gas cooler, so the refit lands 2.52 t lighter.
    // v0.25: the shield at its 1 km separation and the cable to the outpost; 2.55 t.
    // v0.27: the cable designed for its power; 2.46 t.
    // v0.28: the cable's fixed mass refitted to Mason 2025's 3 kVac cable; 2.53 t.
    // v0.30: the converters at each end of the cable, and AC by default; 2.49 t.
    // v0.31: four power strings at 234 kg each; 1.56 t. Under Mason's own three engines, two needed,
    // the model's marginal mass is 38.1 kg/kWe, 30% above Mason's: its 1,150/400 K radiator is larger
    // than Mason's 1,300 K one, and the calibration at the default layout absorbs the spare engine.
    // v0.32: the string masses refit at Mason 2025's own efficiencies, 261 kg for a Brayton; 1.45 t.
    const modelKg = (kwe: number) => nuclearMassAtKwe(DEFAULTS, kwe);
    const modelMarginal = (modelKg(i.power500Kwe!) - modelKg(i.power100Kwe!)) / (i.power500Kwe! - i.power100Kwe!);
    expectRelative2(modelMarginal, marginal, 0.001);
    expectRelative2(mass100 - modelKg(i.power100Kwe!), 1427, 0.01);
    expectRelative2(mass500 - modelKg(i.power500Kwe!), 1427, 0.01);
    const masonLayout = { ...DEFAULTS, powerStrings: "3x50" as const };
    expectRelative2((nuclearMassAtKwe(masonLayout, 500) - nuclearMassAtKwe(masonLayout, 100)) / 400, 37.64, 0.002);  // v0.42: 38.06 before the radiator's pumps and ducts
  });

  test("fission economy of scale from NASA's spacecraft Brayton systems, 0.1 to 10 MWe (v0.22)", () => {
    const item = benchmark("mason-2001-spacecraft-brayton-scaling");
    expect(item.kind).toBe("calibration");
    const i = item.inputs as Record<string, number>;
    const mass = [
      i.power100Kwe! * i.specificMass100KgPerKwe!,
      i.power1000Kwe! * i.specificMass1000KgPerKwe!,
      i.power10000Kwe! * i.specificMass10000KgPerKwe!
    ] as const;
    const exponent = Math.log10((mass[2] - mass[1]) / (mass[1] - mass[0]));
    expectRelative2(exponent, item.expected as number, 1e-3);
    expectRelative2(DEFAULTS.bFissionScale, exponent, 0.005);
    // Not fitted: the model's mass without its shield grows 9.4 times from 1 to
    // 10 MWe, against Mason's 8.9: its radiator stays linear.
    const variableKg = (kwe: number) =>
      nuclearMassAtKwe(DEFAULTS, kwe) -
      shieldMassKg(DEFAULTS.MshieldKg, DEFAULTS.QshieldRefKwt, DEFAULTS.nShield, kwe / fissionEfficiency(DEFAULTS));
    const fixed =
      mass[0] - ((mass[1] - mass[0]) / (i.power1000Kwe! ** exponent - i.power100Kwe! ** exponent)) * i.power100Kwe! ** exponent;
    const masonRatio = (mass[2] - fixed) / (mass[1] - fixed);
    expectRelative2(masonRatio, 8.88, 0.002);
    expectRelative2(variableKg(10000) / variableKg(1000), masonRatio, 0.08);
  });

  test("Stirling efficiency as a fraction of Carnot, from NASA's lunar Stirling designs (v0.23)", () => {
    const item = benchmark("mason-2006-lunar-stirling");
    expect(item.kind).toBe("calibration");
    const i = item.inputs as Record<string, number>;
    const nak = i.nakEfficiency! / (1 - i.nakColdK! / i.nakHotK!);
    const lithium = i.lithiumEfficiency! / (1 - i.lithiumColdK! / i.lithiumHotK!);
    expectRelative2(Math.sqrt(nak * lithium), item.expected as number, 0.001);
    // v0.32: a fraction of Carnot rising linearly with the Carnot efficiency, through both converters.
    const cNak = 1 - i.nakColdK! / i.nakHotK!;
    const cLithium = 1 - i.lithiumColdK! / i.lithiumHotK!;
    const slope = (lithium - nak) / (cLithium - cNak);
    expectRelative2(DEFAULTS.dfCarnotStirling, slope, 0.01);
    expectRelative2(DEFAULTS.fCarnotStirling, nak + slope * (0.5 - cNak), 0.002);
    const at = (hot: number, cold: number) => fissionEfficiency({ ...DEFAULTS, fissionConverter: "stirling", Tsource: hot, Tsink: cold });
    expectRelative2(at(i.nakHotK!, i.nakColdK!), i.nakEfficiency!, 0.002);
    expectRelative2(at(i.lithiumHotK!, i.lithiumColdK!), i.lithiumEfficiency!, 0.002);
    // Not fitted: Fig. 7(a)'s 850 K Stirling, efficiency relative to its 460 K design point.
    expectRelative2(at(i.fig7aHotK!, 370) / at(i.fig7aHotK!, 460), i.fig7aKwtAt460K! / i.fig7aKwtAt370K!, 0.04);
    expectRelative2(at(i.fig7aHotK!, 550) / at(i.fig7aHotK!, 460), i.fig7aKwtAt460K! / i.fig7aKwtAt550K!, 0.04);
  });

  test("Stirling mass from NASA's Stirling systems, 0.1 to 10 MWe (v0.23)", () => {
    const item = benchmark("mason-2001-stirling-scaling");
    expect(item.kind).toBe("calibration");
    const i = item.inputs as Record<string, number>;
    const marginal = (500 * i.surface500SpecificKgPerKwe! - 100 * i.surface100SpecificKgPerKwe!) / 400;
    expectRelative2(marginal, item.expected as number, 1e-9);
    const stirling = { ...DEFAULTS, fissionConverter: "stirling" as const, Tsource: 1050, Tsink: 500 };
    expectRelative2((nuclearMassAtKwe(stirling, 500) - nuclearMassAtKwe(stirling, 100)) / 400, marginal, 0.001);
    const mass = [100 * i.spacecraft100SpecificKgPerKwe!, 1000 * i.spacecraft1000SpecificKgPerKwe!, 10000 * i.spacecraft10000SpecificKgPerKwe!] as const;
    const exponent = Math.log10((mass[2] - mass[1]) / (mass[1] - mass[0]));
    expectRelative2(exponent, 0.996, 0.001);
    expectRelative2(DEFAULTS.bStirlingScale, exponent, 0.005);
    // Not used in calibration: NASA FSP's Stirling conversion and power management per kWe.
    // v0.25: 21.06 kg/kWe, 7% under FSP's 22.6 per user kWe, with v0.25's heavy 3 kV conductor charged on its own.
    // v0.27: the cable designed for its power is lighter, so 21.96 kg/kWe, back within 5%.
    // v0.30: the model charges conversion on the generated output, so it compares with FSP's mass per gross
    // kWe, 18.81 kg/kWe; with the converters' losses charged, the refit is 17.74 kg/kWe, 6% under.
    // v0.32: refit with the Stirling's efficiency from its Carnot fraction, 18.17 kg/kWe, 3% under.
    const fsp = (i.fspConversionKg! + i.fspPowerManagementKg!) / i.fspGrossPowerKwe!;
    // v0.41: the converters' radiators are charged on their own. FSP's power management includes its cooling,
    // so the two are compared together: 18.8 kg/kWe, within 1%, not fitted.
    // v0.42: 17.0 kg/kWe, 9% under, since the radiator's pumps and ducts now carry part of the mass.
    expectRelative2(conversionWithCooling({ ...DEFAULTS, fissionConverter: "stirling" }) / fsp, 0.906, 0.005);
    // Stirling is heavier than Brayton at megawatt scale, as Mason 2001 finds above 50 kWe.
    // v0.31: 1.17, with the Brayton's heavier strings (Mason 2001: 1.15).
    // v0.32: 1.16, with the Stirling's efficiency rising with its Carnot fraction and the strings refit.
    expectRelative2(nuclearMassAtKwe(stirling, 500) / nuclearMassAtKwe(DEFAULTS, 500), 1.162, 0.005);
  });

  test("fission shield and cable against separation, from NASA's 40 kWe surface power design (v0.25)", () => {
    const item = benchmark("mason-2025-fsp-separation");
    expect(item.kind).toBe("calibration");
    const i = item.inputs as Record<string, number>;
    const exponent = Math.log(i.shield05Kg! / i.shield2Kg!) / Math.log(i.separation2Km! / i.separation05Km!);
    expectRelative2(DEFAULTS.nShieldDistance, exponent, 0.005);
    expect(DEFAULTS.MshieldKg).toBe(i.shield1Kg);
    // v0.28: Mason's own cable, 3 kVac: an AC line whose peak voltage to ground is 3 kV x sqrt(2/3).
    const masonCable = { cableForm: "ac" as const, VCableMaxV: 2 * i.cableVoltsAc! * Math.sqrt(2 / 3) };
    const at = (km: number) => ({ ...DEFAULTS, ...masonCable, dSeparationKm: km });
    // v0.30: the cable carries Mason's 40 kWe grossed up for its loss and the outpost's converter.
    const cable = (km: number) => cableMassKg(at(km), cableInputKw(at(km), i.userPowerKwe!));
    expectRelative2(cableDesign(at(1), i.userPowerKwe!).voltageV, i.cableVoltsAc!, 1e-9);
    expectRelative2(fissionShieldKg(at(i.separation05Km!), i.reactorThermalKwt!), i.shield05Kg!, 0.01);
    expectRelative2(fissionShieldKg(at(i.separation2Km!), i.reactorThermalKwt!), i.shield2Kg!, 0.01);
    // The cable grows as Mason's user interface pallet does: 385 kg/km by least squares.
    const xs = [i.separation05Km!, i.separation1Km!, i.separation2Km!];
    const ys = [i.pallet05Kg!, i.pallet1Kg!, i.pallet2Kg!];
    const mx = xs.reduce((a, b) => a + b, 0) / 3;
    const my = ys.reduce((a, b) => a + b, 0) / 3;
    const slope = xs.reduce((a, x, k) => a + (x - mx) * (ys[k]! - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
    expectRelative2(cable(1), slope, 0.005);
    expectRelative2(cable(2) - cable(0.5), i.pallet2Kg! - i.pallet05Kg!, 0.02);
    // Not fitted: the shield-plus-cable minimum, against Mason's 1.8 km.
    const system = (km: number) => fissionShieldKg(at(km), i.reactorThermalKwt!) + cable(km);
    let best = 0.2;
    for (let k = 20; k < 500; k++) {
      if (system(k / 100) < system(best)) best = k / 100;
    }
    expectRelative2(best, i.optimumSeparationKm!, 0.05);
  });

  test("thermoelectric conversion from a figure of merit, from NASA's lunar fission study (v0.32)", () => {
    const item = benchmark("mason-2006-thermoelectric");
    expect(item.kind).toBe("calibration");
    const i = item.inputs as Record<string, number>;
    const te = (hot: number, cold: number, zT = DEFAULTS.zTThermoelectric) =>
      fissionEfficiency({ ...DEFAULTS, fissionConverter: "thermoelectric", Tsource: hot, Tsink: cold, zTThermoelectric: zT });
    // Fitted: one figure of merit per material.
    expectRelative2(DEFAULTS.zTThermoelectric, item.expected as number, 1e-9);
    expectRelative2(te(i.sigeHotK!, i.sigeColdK!), i.sigeEfficiency!, 0.01);
    expectRelative2(te(i.pbteHotK!, i.pbteColdK!, 0.97), i.pbteEfficiency!, 0.01);
    // Not fitted: Fig. 7(a)'s 850 K thermoelectric, efficiency relative to its 530 K design point.
    expectRelative2(te(850, 420, 0.97) / te(850, 530, 0.97), i.fig7aKwtAt530K! / i.fig7aKwtAt420K!, 0.12);
    expectRelative2(te(850, 600, 0.97) / te(850, 530, 0.97), i.fig7aKwtAt530K! / i.fig7aKwtAt600K!, 0.2);
    // Conversion mass, read from Fig. 8 as a share of the Stirling's.
    // v0.41: with each one's converter radiators, which Mason's power management includes.
    const share = conversionWithCooling({ ...DEFAULTS, fissionConverter: "thermoelectric" }) / conversionWithCooling({ ...DEFAULTS, fissionConverter: "stirling" });
    expectRelative2(share, i.conversionToStirlingRatio!, 0.005);
    // DC output: one switching stage at the cable.
    expect(converterEfficiencies({ ...DEFAULTS, fissionConverter: "thermoelectric" }).sending).toBe(DEFAULTS.etaDcDcConverter);
    // Disclosed: Mason 2006's 50 kWe systems, buried, 500 m at 98%, against the model's.
    const m06 = { ...DEFAULTS, fissionSiting: "buried" as const, dSeparationKm: 0.5, fCableLossPerKm: 0.04 };
    const sige = { ...m06, fissionConverter: "thermoelectric" as const, Tsource: i.sigeHotK!, Tsink: i.sigeColdK! };
    const lithium = { ...m06, fissionConverter: "stirling" as const, Tsource: 1050, Tsink: 500, powerStrings: "2x50" as const };
    expectRelative2(nuclearMassAtKwe(sige, 50) / nuclearMassAtKwe(lithium, 50), 1.694, 0.01);  // v0.42: 1.47 before it paid to move its waste heat, 16 kW per kWe
    expect(i.sigeSystemKg! / i.lithiumStirlingSystemKg!).toBeLessThan(1.2);
  });

  test("laser beaming reproduces NASA's lunar station (v0.33)", () => {
    const item = benchmark("oleson-2026-laser-beaming");
    const i = item.inputs as Record<string, number>;
    // etaWire stands for the receiver's 95% power management.
    expectRelative2(beamEfficiency(DEFAULTS) * DEFAULTS.etaWire, item.expected as number, item.relativeTolerance!);
    expectRelative2(i.beamW! * beamCapture(DEFAULTS), i.collectedW!, 0.002);
    const station = beamHardware(DEFAULTS, i.laserInputW!);
    expect(station.links).toBe(1);
    expectRelative2(station.massKg, i.laserSystemKg! + i.receiverKg!, 0.002);
    // Not fitted: diffraction leaves the spot alone out to NASA's 25 km design range, and past about 29 km it costs light.
    expect(beamCapture({ ...DEFAULTS, zCraterDrop: i.designRangeM! })).toBe(beamCapture(DEFAULTS));
    expect(beamCapture({ ...DEFAULTS, zCraterDrop: 30_000 })).toBeLessThan(beamCapture(DEFAULTS));
  });

  test("storage follows NASA's regenerative fuel cell analyses (v0.33, v0.53)", () => {
    const item = benchmark("smith-2022-regenerative-fuel-cell");
    const i = item.inputs as Record<string, number>;
    expect(DEFAULTS.etaRoundTrip).toBeGreaterThan(i.poleRoundTrip10kW!);
    expect(DEFAULTS.etaRoundTrip).toBeLessThan(i.equatorRoundTrip500psi!);
    expect(DEFAULTS.etaRoundTrip).toBeLessThan(i.goalRoundTrip!);
    const { kgPerKwh, kgPerKw } = nightStore(DEFAULTS);
    const delivered = (hours: number) => (1000 * hours) / (kgPerKw + kgPerKwh * hours);
    expectRelative2(delivered(i.poleHours!), (i.poleWhPerKg10kW! + i.poleWhPerKg50kW!) / 2, item.relativeTolerance!);
    expectRelative2(delivered(i.equatorHours!), (i.equatorWhPerKg10kW! + i.equatorWhPerKg50kW!) / 2, item.relativeTolerance!);
    // Disclosed miss: a kilowatt-class cell weighs more than this.
    expect(delivered(i.poleHours!)).toBeGreaterThan(1.2 * i.poleWhPerKg1kW!);
  });

  test("batteries give way to fuel cells inside NASA's range for a small store (v0.53)", () => {
    const item = benchmark("jakupca-2024-battery-crossover");
    const rfc = benchmark("smith-2022-regenerative-fuel-cell").inputs as Record<string, number>;
    const range = item.expected as Record<string, number>;
    const batteryKgPerKwh = 1000 / (item.inputs as Record<string, number>).batteryWhPerKg!;
    // NASA's 1 kW designs at the two dark spells, as machinery plus tanks.
    const pole = (1000 * rfc.poleHours!) / rfc.poleWhPerKg1kW!;
    const equator = (1000 * rfc.equatorHours!) / rfc.equatorWhPerKg1kW!;
    const tanks = (equator - pole) / (rfc.equatorHours! - rfc.poleHours!);
    const hours = (pole - tanks * rfc.poleHours!) / (batteryKgPerKwh - tanks);
    expect(hours).toBeGreaterThan(range.lowHours!);
    expect(hours).toBeLessThan(range.highHours!);
    // At plant size the stacks spread over more power and the change comes sooner.
    const cell = nightStore(DEFAULTS);
    const plant = cell.kgPerKw / (nightStore({ ...DEFAULTS, storageType: "battery" }).kgPerKwh - cell.kgPerKwh);
    expect(plant).toBeGreaterThan(3);
    expect(plant).toBeLessThan(range.lowHours!);
  });

  test("near-term reactor masses follow NASA's ten systems, and splitting one costs what NASA finds (v0.54)", () => {
    const item = benchmark("mason-2025-system-masses");
    expect(item.kind).toBe("calibration");
    const i = item.inputs as Record<string, number>;
    const nasa = item.expected as unknown as { powerKwe: number[]; braytonT: number[]; stirlingT: number[]; stirlingSplits: Array<[number, number, number]> };
    const at = (fissionConverter: "brayton" | "stirling", fissionMassBasis: SimParams["fissionMassBasis"] = "nearTerm"): SimParams => ({
      ...DEFAULTS,
      fissionMassBasis,
      fissionConverter,
      cableForm: "ac",
      VCableMaxV: 2 * i.cableVoltsAc! * Math.sqrt(2 / 3),
      dSeparationKm: i.separationKm!,
      Tsource: fissionConverter === "brayton" ? i.braytonHotK! : i.stirlingHotK!,
      Tsink: fissionConverter === "brayton" ? i.braytonColdK! : i.stirlingColdK!
    });
    const dryKg = (tonnes: number) => (1000 * tonnes) / i.growthAllowance!;
    nasa.powerKwe.forEach((kwe, k) => {
      for (const [converter, table] of [["brayton", nasa.braytonT], ["stirling", nasa.stirlingT]] as const) {
        expect(Math.abs(nuclearMassAtKwe(at(converter), kwe) / dryKg(table[k]!) - 1), `${converter} ${kwe}`).toBeLessThan(0.055);
        // Megawatt-class masses run far too light at 40 kWe and up.
        if (kwe >= 40) expect(nuclearMassAtKwe(at(converter, "megawatt"), kwe) / dryKg(table[k]!)).toBeLessThan(0.7);
      }
    });
    // Not fitted: several small Stirling systems against one, by mass alone.
    for (const [count, totalKwe, ratio] of nasa.stirlingSplits) {
      const split = (count * nuclearMassAtKwe(at("stirling"), totalKwe / count)) / nuclearMassAtKwe(at("stirling"), totalKwe);
      expect(Math.abs(split / ratio - 1), `${count} for ${totalKwe} kWe`).toBeLessThan(0.065);
    }
  });

  test("doses from several reactors add, at NASA's distances for one, three, and six (v0.54)", () => {
    const item = benchmark("colozza-2020-reactor-distance");
    const { reactors } = item.inputs as unknown as { reactors: number[] };
    const { distanceKm } = item.expected as unknown as { distanceKm: number[] };
    const shield = (nReactors: number, dSeparationKm: number) => fissionShieldKg({ ...DEFAULTS, nReactors, dSeparationKm }, 200);
    reactors.forEach((count, k) => {
      expect(Math.abs(shield(count, distanceKm[k]!) / shield(1, distanceKm[0]!) - 1)).toBeLessThan(0.01);
      if (count > 1) expect(shield(count, distanceKm[0]!)).toBeGreaterThan(1.3 * shield(1, distanceKm[0]!));
    });
  });

  test("a fixed mass per power string, from NASA's power-string trade (v0.31)", () => {
    const item = benchmark("mason-2025-power-strings");
    expect(item.kind).toBe("calibration");
    const i = item.inputs as Record<string, number>;
    const mason = { ...DEFAULTS, cableForm: "ac" as const, VCableMaxV: 2 * i.cableVoltsAc! * Math.sqrt(2 / 3), dSeparationKm: i.separationKm! };
    // v0.32: each converter at Mason's own efficiency, gross output over reactor heat.
    const braytonAt = { ...mason, fissionConverter: "brayton" as const, Tsource: i.braytonHotK!, Tsink: i.braytonColdK! };
    const brayton = { ...braytonAt, etaAlternator: (DEFAULTS.etaAlternator * (i.braytonGrossKwe! / i.braytonReactorKwt!)) / fissionEfficiency(braytonAt) };
    const carnot = 1 - i.stirlingColdK! / i.stirlingHotK!;
    const stirling = {
      ...mason,
      fissionConverter: "stirling" as const,
      Tsource: i.stirlingHotK!,
      Tsink: i.stirlingColdK!,
      fCarnotStirling: i.stirlingGrossKwe! / i.stirlingReactorKwt! / carnot - DEFAULTS.dfCarnotStirling * (carnot - 0.5)
    };
    expectRelative2(fissionEfficiency(brayton), i.braytonGrossKwe! / i.braytonReactorKwt!, 1e-9);
    expectRelative2(fissionEfficiency(stirling), i.stirlingGrossKwe! / i.stirlingReactorKwt!, 1e-9);
    const change = (p: typeof brayton | typeof stirling, layout: SimParams["powerStrings"]) =>
      nuclearMassAtKwe({ ...p, powerStrings: layout }, i.userPowerKwe!) / nuclearMassAtKwe(p, i.userPowerKwe!) - 1;
    // Fitted: two 50% strings save Mason's 12% (Brayton) and 7% (Stirling) against four 25% strings.
    expectRelative2(-change(brayton, "2x50"), i.braytonTwoStringSaving!, 0.01);
    expectRelative2(-change(stirling, "2x50"), i.stirlingTwoStringSaving!, 0.01);
    // Not fitted: spare capacity, carrying its own conversion and radiator, within 5 points of Mason's.
    expect(Math.abs(change(brayton, "4x50") - i.braytonFourBy50Increase!)).toBeLessThan(0.06);
    expect(Math.abs(change(stirling, "4x50") - i.stirlingFourBy50Increase!)).toBeLessThan(0.05);
    expect(Math.abs(change(brayton, "2x100") - i.braytonTwoBy100Increase!)).toBeLessThan(0.05);
    expect(Math.abs(change(stirling, "2x100") - i.stirlingTwoBy100Increase!)).toBeLessThan(0.05);
    // Not fitted: the Stirling is lighter at small power and heavier at large. Disclosed miss: the
    // crossover is 116 kWe against Mason's 90, since the model's Stirling radiator (cold end, no
    // heat-pipe drop) is 88 m^2 at 40 kWe against Mason's 140 m^2.
    let lo = 10;
    let hi = 500;
    for (let k = 0; k < 60; k++) {
      const mid = (lo + hi) / 2;
      if (nuclearMassAtKwe(stirling, mid) < nuclearMassAtKwe(brayton, mid)) lo = mid;
      else hi = mid;
    }
    expectRelative2(lo, 116.4, 0.02);  // v0.42: 141 before the radiator's pumps and ducts; v0.41: 148 before the converters paid for their cooling
    expect(lo).toBeGreaterThan(i.crossoverKwe!);
    expectRelative2(radiatorM2PerKw(stirling) * i.userPowerKwe!, 87.7, 0.01);
    const at10 = nuclearMassAtKwe(stirling, 10) / nuclearMassAtKwe(brayton, 10);
    expect(at10).toBeLessThan(1);
    expectRelative2(at10, i.mason2001Stirling10KweKgPerKwe! / i.mason2001Brayton10KweKgPerKwe!, 0.02);
  });

  test("the converters at each end of the cable, from NASA's surface power designs (v0.30)", () => {
    const item = benchmark("nasa-fsp-pmad-chain");
    expect(item.kind).toBe("calibration");
    const i = item.inputs as Record<string, number>;
    expect(DEFAULTS.etaTransformer).toBe(i.transformerEfficiency);
    expect(DEFAULTS.etaRectifier).toBe(i.olesonRectifierEfficiency);
    expect(DEFAULTS.etaDcDcConverter).toBe(i.olesonDcDcEfficiency);
    expect(DEFAULTS.etaPowerDistribution).toBe(i.olesonDistributionEfficiency);
    // The AC outpost end, a buck transformer and the distribution unit, against Mason 2006's 97% module.
    expectRelative2(converterEfficiencies(DEFAULTS).receiving, i.mason2006DistributionModuleEfficiency!, 0.01);
    // Mason 2006, Table 1: conversion output for 50 kWe over a 500 m AC cable at 98%, plus auxiliary loads.
    const mason2006 = (converter: "brayton" | "stirling") => ({
      ...DEFAULTS,
      fissionConverter: converter,
      cableForm: "ac" as const,
      dSeparationKm: i.mason2006CableKm!,
      fCableLossPerKm: (1 - i.mason2006CableEfficiency!) / i.mason2006CableKm!
    });
    const output = (converter: "brayton" | "stirling", aux: number) => i.mason2006DeliveredKwe! / lineEfficiency(mason2006(converter)) + aux;
    expectRelative2(output("brayton", i.mason2006BraytonAuxKwe!), i.mason2006BraytonOutputKwe!, 0.01);
    expectRelative2(output("stirling", i.mason2006StirlingAuxKwe!), i.mason2006StirlingOutputKwe!, 0.025);
    // FSP 2008: a DC Stirling about 100 m from the outpost generates 48 kWe for 40.
    const fsp = { ...DEFAULTS, fissionConverter: "stirling" as const, cableForm: "dc" as const, dSeparationKm: i.fspSeparationKm! };
    expectRelative2(i.fspUserKwe! / lineEfficiency(fsp), i.fspGrossKwe!, 0.01);
    // Oleson et al. 2022: a DC Stirling over 1 km at 95%, about 78% from the Stirling terminals to the user.
    const oleson = {
      ...DEFAULTS,
      fissionConverter: "stirling" as const,
      cableForm: "dc" as const,
      dSeparationKm: i.olesonCableKm!,
      fCableLossPerKm: (1 - i.olesonCableEfficiency!) / i.olesonCableKm!
    };
    expectRelative2(lineEfficiency(oleson) * i.olesonStirlingCableEfficiency!, i.olesonEndToEndEfficiency!, 0.03);
    // Mason 2025: the Stirling's extra converter stage, against the Brayton's direct transformer.
    const ratio = converterEfficiencies({ ...DEFAULTS, fissionConverter: "stirling" }).sending / converterEfficiencies(DEFAULTS).sending;
    expectRelative2(ratio, i.mason2025StirlingPmadEfficiency! / i.mason2025BraytonPmadEfficiency!, 0.02);
  });

  test("the hole a buried reactor is emplaced in, from NASA's lunar fission study (v0.30)", () => {
    const item = benchmark("mason-2006-reactor-excavation");
    expect(item.kind).toBe("documentation-only");
    const i = item.inputs as Record<string, number>;
    expect(DEFAULTS.dReactorHoleM).toBe(i.holeDiameterM);
    expect(DEFAULTS.zReactorHoleM).toBe(i.holeDepthM);
    const volume = Math.PI * (i.holeDiameterM! / 2) ** 2 * i.holeDepthM!;
    expectRelative2(volume, item.expected as number, 0.001);
    const buried = { ...DEFAULTS, fissionSiting: "buried" as const };
    expectRelative2(reactorEarthworkKg(buried, i.referenceThermalKwt!), DEFAULTS.rhoReg * volume, 1e-12);
    // The default plant's fleet digs its larger hole well inside commissioning.
    const run = simulate({ fissionSiting: "buried", dSeparationKm: 0.1 });
    expect(run.excavation.reactorEarthworkDays).toBeLessThan(DEFAULTS.commissioningDays);
    expect(run.campaign.firstProductDay).toBe(DEFAULTS.commissioningDays);
  });

  test("landing dust follows NASA CR-4404's model 2 (v0.37)", () => {
    const item = benchmark("katzan-edwards-1991-landing-dust");
    const i = item.inputs as Record<string, number>;
    expect(landingDustMgCm2(i.referenceDistanceKm!)).toBeCloseTo(i.referenceMgCm2!, 9);
    // The report prints two figures: 0.148 against its 0.14.
    expect(Math.abs(landingDustMgCm2(i.distanceKm!) - (item.expected as number))).toBeLessThan(0.01);
    const light = (mg: number) => Math.exp(-DEFAULTS.kDustCm2PerMg * mg);
    expectRelative2(light(i.cubicGrainDustMgCm2!), i.cubicGrainTransmittance!, 0.005);
    expect(light(1)).toBeLessThan(i.transmittanceAt1MgCm2Below!);
  });

  test("a camp's power follows NASA's base camp comparison in ranking, not mass (v0.38)", () => {
    const i = benchmark("colozza-2020-base-camp").inputs as Record<string, number>;
    expect(DEFAULTS.outpostLoadKw).toBe(i.campKw);
    const stirling = { ...DEFAULTS, fissionConverter: "stirling" as const, dSeparationKm: i.separationKm! };
    const camp = nuclearMassAtKwe(stirling, i.campKw!);
    const both = nuclearMassAtKwe(stirling, i.campKw! + i.oxygenPlantKw!);
    const equator = simulate({ targetKgPerDay: 39.1 });
    const solar = (equator.power.solarMassKg / equator.energy.gridPowerW) * i.campKw! * 1000;
    expect(camp).toBeLessThan(solar);
    expect(i.campFissionKg!).toBeLessThan(i.campSolarFuelCellKg!);
    expect(both).toBeLessThan(camp + nuclearMassAtKwe(stirling, i.oxygenPlantKw!));
    // Disclosed miss: both options sit on fission's side of the study's masses.
    expectRelative2(camp / i.campFissionKg!, 0.589, 0.01);
    expectRelative2(both / i.bothScaledFissionKg!, 0.419, 0.01);
    expectRelative2(solar / i.campSolarFuelCellKg!, 1.59, 0.01); // v0.53: from 1.88, the store's machinery and tanks at NASA's figures
  });

  test("landing pads follow the pad study's other systems (v0.36)", () => {
    const item = benchmark("metzger-autry-2022-landing-pads");
    const i = item.inputs as Record<string, number>;
    expect([DEFAULTS.rPadInnerM, DEFAULTS.rPadOuterM]).toEqual([i.innerRadiusM, i.outerRadiusM]);
    const pad = (patch: Partial<typeof DEFAULTS>) => landingPadDesign({ ...DEFAULTS, nLandingPads: 1, ...patch });
    const grading = PHYSICAL_CONSTANTS.mPadGradeKg.value;
    const sintered = pad({ padPowerKw: i.sinteredPowerKw! });
    expectRelative2(sintered.days, item.expected as number, 0.03);
    expectRelative2(sintered.massKg - grading, i.sinteredEquipmentKg!, 0.01);
    const polymer = pad({ padPowerKw: i.polymerPowerKw!, padMethod: "polymer" });
    expectRelative2(polymer.days, i.polymerDays!, 0.03);
    expectRelative2(polymer.massKg - grading - PHYSICAL_CONSTANTS.mPadPolymerKg.value - i.polymerKg!, i.polymerEquipmentKg!, 0.015);
    // Disclosed miss: the study's schedule-limited systems run about 1.3 times longer than energy over power.
    const slow = pad({ padPowerKw: i.scheduleLimitedPowerKw! });
    expect(i.scheduleLimitedDays! / slow.days).toBeGreaterThan(1.25);
    expect(i.scheduleLimitedDays! / slow.days).toBeLessThan(1.4);
  });

  test("a landing zone and its berm reproduce NASA's site plan (v0.35)", () => {
    const item = benchmark("nasa-lunar-innovation-park");
    expect(item.kind).toBe("independent");
    const i = item.inputs as Record<string, number>;
    expect([DEFAULTS.dLanderM, DEFAULTS.aLandingM, DEFAULTS.zLandingZoneM, DEFAULTS.hLandingBermM])
      .toEqual([i.landerDiameterM, i.landingAccuracyM, i.zoneDepthM, i.bermHeightM]);
    expect(PHYSICAL_CONSTANTS.ejectaAngleDeg.value).toBe(i.expectedEjectaDeg);
    const zone = landingZoneGeometry(DEFAULTS);
    expect(zone.zoneDiameterM).toBe(i.zoneDiameterM);
    expectRelative2(zone.spacingM, i.zoneSpacingM!, 0.001);
    expectRelative2(zone.spacingM - zone.zoneDiameterM, i.bermBaseM!, 0.002);
    expectRelative2(zone.ejectaAngleDeg, item.expected as number, 0.01);
    // The plan sized the cut to fill the berm; nothing here was fitted to that.
    expectRelative2(zone.bermM3, zone.cutM3, 0.01);
  });

  test("a reactor inside a regolith berm, from NASA's four shield layouts (v0.34)", () => {
    const item = benchmark("nasa-2010-fsp-berm");
    const i = item.inputs as Record<string, number>;
    expectRelative2(i.bermShieldKg! / i.buriedShieldKg!, item.expected as number, 0.001);
    expectRelative2(DEFAULTS.MshieldBermKg / DEFAULTS.MshieldBuriedKg, item.expected as number, 0.001);
    expect(PHYSICAL_CONSTANTS.dBermRefKm.value).toBe(i.bermSeparationKm);
    expect(PHYSICAL_CONSTANTS.rhoBerm.value).toBe(i.bermDensityKgPerM3);
    expect([DEFAULTS.hReactorBermM, DEFAULTS.rReactorBermM]).toEqual([i.bermHeightM, i.bermRadiusM]);
    // The ring is half-round: pi^2 h^2 R of regolith whatever the reactor's heat.
    const berm = { ...DEFAULTS, fissionSiting: "berm" as const };
    const ring = i.bermDensityKgPerM3! * Math.PI ** 2 * i.bermHeightM! ** 2 * i.bermRadiusM!;
    expectRelative2(reactorEarthworkKg(berm, 186), ring, 1e-12);
    expectRelative2(reactorEarthworkKg(berm, 4000), ring, 1e-12);
  });

  test("crew dose from a reactor hidden by terrain (v0.41)", () => {
    const item = benchmark("levinsky-2026-terrain-dose");
    const i = item.inputs as Record<string, number>;
    const dose = i.unshieldedNeutronRemPerYr! + i.unshieldedPhotonRemPerYr!;
    expectRelative2(dose, item.expected as number, 1e-9);
    expect(PHYSICAL_CONSTANTS.HTerrainRemPerYr.value).toBe(item.expected);
    expect(PHYSICAL_CONSTANTS.HCrewLimitRemPerYr.value).toBe(i.crewLimitRemPerYr);
    // Even with no shield at all, 1 km leaves the dose 52 times under the limit.
    expect(i.crewLimitRemPerYr! / dose).toBeGreaterThan(50);
    const clear = terrainClearKm(DEFAULTS, DEFAULTS.QshieldRefKwt);
    expectRelative2(dose / clear ** 2, i.crewLimitRemPerYr!, 1e-9);
    expectRelative2(clear, 0.1386, 0.001);
  });

  test("the converters' heat and radiators, from NASA's 40 kWe design (v0.41)", () => {
    const item = benchmark("oleson-2022-converter-heat");
    const i = item.inputs as Record<string, number>;
    const mass = i.reactorEndRadiatorKg! + i.reactorEndHeatPipesKg! + i.reactorEndColdPlatesKg! + i.outpostEndRadiatorKg! + i.outpostEndHeatPipesKg! + i.outpostEndColdPlatesKg!;
    const area = i.reactorEndAreaM2! + i.outpostEndAreaM2!;
    expectRelative2(mass / area, item.expected as number, 0.005);
    expect(DEFAULTS.kConverterRadiatorKgPerM2).toBe(item.expected);
    // Not fitted: a DC Stirling plant's losses at each end, and the area they need at 333 K.
    const plant = { ...DEFAULTS, fissionConverter: "stirling" as const, cableForm: "dc" as const };
    const { sending, receiving } = converterEfficiencies(plant);
    const load = i.userPowerKwe! + plant.PControlKw;
    const reactorEnd = (load / lineEfficiency(plant)) * (1 - sending);
    const outpostEnd = load / receiving - i.userPowerKwe!;
    expectRelative2(reactorEnd, i.reactorEndHeatKw!, 0.06);
    expectRelative2(outpostEnd - plant.PControlKw, i.outpostEndHeatKw!, 0.17);
    const flux = 0.85 * 0.85 * PHYSICAL_CONSTANTS.sigma.value * (333 ** 4 - 250 ** 4);
    expectRelative2(((reactorEnd + outpostEnd) * 1000) / flux, area, 0.13);
  });

  test("the lunar horizon a surface reactor hides behind, from NASA's transmission study (v0.29)", () => {
    const item = benchmark("barth-pike-2022-lunar-horizon");
    expect(item.kind).toBe("documentation-only");
    const i = item.inputs as Record<string, number>;
    expect(DEFAULTS.hOutpostM).toBe(i.eyeHeightM);
    expect(DEFAULTS.hReactorM).toBe(0);
    // A crew member's eyes see 2.4 km over a smooth Moon; 3 km puts the reactor beyond it.
    expectRelative2(horizonKm(DEFAULTS), i.horizonKm!, 0.02);
    const far = simulate({ dSeparationKm: i.separationKm! });
    expect(far.warnings.some((w) => w.id === "outpost-beyond-horizon")).toBe(true);
    // A surface siting is not credited for the horizon (v0.41 adds a siting that is); the shield is the same as without the note.
    expect(far.power.shieldMassKg).toBe(fissionShieldKg({ ...DEFAULTS, dSeparationKm: i.separationKm! }, far.power.fissionThermalW / 1000));
  });

  test("cable voltage and mass, from NASA's lunar transmission studies (v0.27)", () => {
    const item = benchmark("barth-pike-2022-cable-voltage");
    expect(item.kind).toBe("documentation-only");
    const i = item.inputs as Record<string, number>;
    const design = (kw: number, km: number, efficiency: number) =>
      cableDesign({ ...DEFAULTS, cableForm: "dc", fCableLossPerKm: (1 - efficiency) / km, VCableMaxV: 30000 }, kw);
    const barth = design(i.barthPowerKw!, i.barthLengthKm!, i.barthEfficiency!);
    expectRelative2(barth.voltageV / 2, item.expected as number, 0.02);
    // v0.28: the three-phase AC line, insulated for its peak voltage, and heavier than the DC line.
    const barthAc = cableDesign(
      { ...DEFAULTS, cableForm: "ac", fCableLossPerKm: (1 - i.barthEfficiency!) / i.barthLengthKm!, VCableMaxV: 30000 },
      i.barthPowerKw!
    );
    expectRelative2(barthAc.voltageV / Math.sqrt(3), i.barthAcOptimumVoltsToNeutral!, 0.02);
    const perKm = (d: { conductorKgPerKm: number; insulationKgPerKm: number; jacketKgPerKm: number }) =>
      d.conductorKgPerKm + d.insulationKgPerKm + d.jacketKgPerKm;
    expect(perKm(barthAc)).toBeGreaterThan(perKm(barth));
    const oleson = design(i.olesonPowerKwe!, i.olesonLengthKm!, i.olesonEfficiency!);
    expect(oleson.conductorAreaM2).toBe(PHYSICAL_CONSTANTS.AConductorMinM2.value);
    expectRelative2(oleson.voltageV / 2, i.olesonOptimumVoltsToNeutral!, 0.12);
    const mass = (oleson.conductorKgPerKm + oleson.insulationKgPerKm + oleson.jacketKgPerKm) * i.olesonLengthKm!;
    expectRelative2(mass, i.olesonCableMassKg!, 0.15);
  });

  test("buried fission shield, from NASA FSP's emplaced reactor (v0.26)", () => {
    const item = benchmark("mason-2008-fsp-emplaced-shield");
    expect(item.kind).toBe("calibration");
    const i = item.inputs as Record<string, number>;
    expect(DEFAULTS.MshieldBuriedKg).toBe(i.shieldKg);
    expect(item.expected).toBe(i.shieldKg);
    expect(DEFAULTS.QshieldRefKwt).toBe(i.reactorThermalKwt);
    // The regolith shields the outpost, so separation does not size the shield.
    for (const km of [i.separationKm!, 1, 5]) {
      expect(fissionShieldKg({ ...DEFAULTS, fissionSiting: "buried", dSeparationKm: km }, i.reactorThermalKwt!)).toBe(i.shieldKg);
    }
    // Not reproduced: older on-board shields made landed systems about twice as heavy; the model's
    // surface shield is Mason 2025's directional shield, lighter at 1 km than the buried one.
    expectRelative2(fissionShieldKg(DEFAULTS, i.reactorThermalKwt!) / i.shieldKg!, 0.817, 0.002);
  });

  test("fission design point and a 50 kWe cross-check, from NASA's lunar Brayton study (v0.19)", () => {
    const item = benchmark("mason-2006-lunar-brayton-50kwe");
    expect(item.kind).toBe("documentation-only");
    const i = item.inputs as Record<string, number>;
    expect(DEFAULTS.Tsource).toBe(i.hotEndK);
    expect(DEFAULTS.Tsink).toBe(i.coldEndK);
    expectRelative2(fissionEfficiency(DEFAULTS), i.converterEfficiency!, 0.002);
    // v0.24 fitted the gas cooler's approach to Mason's flux, 158.6 kWt over 140 m^2 before margin,
    // in 250 K surroundings. v0.42: nothing is fitted, and at Mason's own noon surroundings the flux is 9% high.
    const masonFlux = ((i.reactorThermalKwt! - i.converterOutputKwe!) * 1000) / (i.radiatorAreaWithMarginM2! / (1 + i.areaMargin!));
    const noon = { ...DEFAULTS, Tenv: i.noonSinkK! };
    expectRelative2(radiatorFluxWPerM2(noon) / masonFlux, 1.086, 0.002);
    // Not calibrated: the model's radiator and system mass at 50 kWe, against Mason's before margin.
    // It rejects less heat than Mason's system, so sizes 114 m^2 against 140.
    const areaM2 = radiatorM2PerKw(noon) * i.outputKwe!;
    expectRelative2(areaM2 / (i.radiatorAreaWithMarginM2! / (1 + i.areaMargin!)), 0.813, 0.002);
    // v0.31: Mason's Brayton is one unit carrying the whole output.
    const massKg = nuclearMassAtKwe({ ...DEFAULTS, powerStrings: "1x100" }, i.outputKwe!);
    expectRelative2(i.systemMassWithMarginKg! / (1 + i.massMargin!), item.expected as number, 0.001);
    // v0.21: 3.0 t against 3.49 t, 14% light (10% before the shield scaled with power).
    // v0.22: 3.09 t, 12% light, with the small reactor's diseconomy of scale.
    // v0.24: 3.11 t, 11% light, with the radiator over the gas span.
    // v0.31: 3.41 t, 2.5% light, as one unit with its fixed string mass.
    expectRelative2(massKg, item.expected as number, 0.15);
    expect(massKg).toBeLessThan(item.expected as number);
  });

  test("fission radiator mass per area, from NASA's 40 kWe surface power design", () => {
    const item = benchmark("mason-2008-fsp-radiator");
    expect(item.kind).toBe("calibration");
    const i = item.inputs as Record<string, number>;
    // 615 kg, less the pumps and ducts for its waste heat, over the 159 m^2 before FSP's 10% area margin.
    const transportKg = DEFAULTS.kHeatTransportKgPerKwt * (i.reactorThermalKw! - i.grossPowerKwe!);
    const arealKgPerM2 = (i.heatRejectionMassKg! - transportKg) / (i.radiatingAreaWithMarginM2! / (1 + i.areaMargin!));
    expectRelative2(arealKgPerM2, item.expected as number, 0.001);
    expectRelative2(DEFAULTS.kRadiatorPanelKgPerM2, arealKgPerM2, 0.005);
    // At FSP's temperatures and 27.4% gross conversion, the model's radiator
    // for 40 kWe is within 6% of FSP's area before margin (150.7 m^2 against 159).
    // FSP is a Stirling: its 27.4% gross conversion as a fraction of Carnot, rejecting at
    // its 380 K effective radiator (v0.24; v0.20-v0.23 pinned it through a Brayton cycle).
    const temps = { Tsource: i.stirlingHotK!, Tsink: i.radiatorEffectiveK!, Tenv: i.sinkK! };
    const carnot = 1 - i.radiatorEffectiveK! / i.stirlingHotK!;
    // v0.32: FSP's efficiency pinned as a fixed fraction of Carnot.
    const fsp = { ...temps, fissionConverter: "stirling" as const, fCarnotStirling: i.grossPowerKwe! / i.reactorThermalKw! / carnot, dfCarnotStirling: 0 };
    const areaM2 = radiatorM2PerKw({ ...DEFAULTS, ...fsp }) * i.userPowerKwe!;
    const fspAreaM2 = i.radiatingAreaWithMarginM2! / (1 + i.areaMargin!);
    expectRelative2(areaM2, fspAreaM2, 0.06);
    // v0.18: the default reactor/conversion split is FSP's: the reactor is half
    // of reactor, conversion and power management at the default efficiency.
    const fspReactorShare = i.reactorMassKg! / (i.reactorMassKg! + i.conversionMassKg! + i.powerManagementMassKg!);
    const defaultReactorPerKwe = DEFAULTS.kReactorKgPerKwt / fissionEfficiency(DEFAULTS);
    expectRelative2(defaultReactorPerKwe / (defaultReactorPerKwe + DEFAULTS.kConversionKgPerKwe), fspReactorShare, 0.005);
    // The engine charges that area to the fission system.
    const run = simulate(fsp);
    const rejectedKw = (run.power.radiatorM2 * radiatorFluxWPerM2({ ...DEFAULTS, ...fsp })) / 1000;
    expectRelative2(
      run.power.radiatorMassKg,
      run.power.radiatorM2 * DEFAULTS.kRadiatorPanelKgPerM2 + rejectedKw * DEFAULTS.kHeatTransportKgPerKwt,
      1e-12
    );
    expectRelative2(
      run.power.nuclearMassKg,
      run.power.shieldMassKg +
        DEFAULTS.kReactorKgPerKwt * (run.power.fissionThermalW / 1000) * fissionScaleFactor(DEFAULTS, run.power.fissionThermalW / 1000) +
        conversionKgPerKwe({ ...DEFAULTS, ...fsp }, run.power.fissionThermalW / 1000) *
          ((run.energy.gridPowerW + run.power.cableLossW + run.power.converterLossW) / 1000) +
        run.power.radiatorMassKg +
        run.power.converterRadiatorKg +
        run.power.cableMassKg +
        run.power.stringFixedKg,
      1e-12
    );
  });

  test("radiator pumps and ducts by their heat, checked on a second NASA radiator (v0.42)", () => {
    const item = benchmark("siamidis-2006-lunar-radiator");
    const i = item.inputs as Record<string, number>;
    expectRelative2((i.totalKg! - i.panelsKg!) / i.heatKwt!, item.expected as number, 0.001);
    expectRelative2(DEFAULTS.kHeatTransportKgPerKwt, item.expected as number, 0.005);
    // Not fitted: a 100 kWe Brayton radiator for Jupiter, 854 kg.
    const jimoKg = i.jimoAreaM2! * DEFAULTS.kRadiatorPanelKgPerM2 + i.jimoHeatKwt! * DEFAULTS.kHeatTransportKgPerKwt;
    expectRelative2(jimoKg, i.jimoKg!, 0.005);
    expect(PHYSICAL_CONSTANTS.TWaterHeatPipeMaxK.value).toBe(i.jimoHotK);
  });

  test("a Brayton converter off its design temperature, from NASA's 100 kWe study (v0.42)", () => {
    const item = benchmark("johnson-mason-2005-brayton-off-design");
    const i = item.inputs as Record<string, number>;
    const p = {
      ...DEFAULTS,
      Tsource: i.designHotK!,
      Tsink: i.coldK!,
      etaCompressor: i.etaCompressor!,
      etaTurbine: i.etaTurbine!,
      epsRecuperator: i.epsRecuperator!,
      fPressureLoss: 1 - i.turbinePressureRatio! / i.pressureRatio!
    };
    // The study's state points, from its component efficiencies.
    const design = braytonCycleAt(p, i.pressureRatio!);
    expectRelative2(design.compressorExitK, i.compressorExitK!, 0.002);
    expectRelative2(design.turbineExitK, i.turbineExitK!, 0.002);
    expectRelative2(design.coolerInletK, i.recuperatorHotExitK!, 0.015);
    // Its gas cooler, from its effectiveness and flow ratio.
    const gasK = i.recuperatorHotExitK! - i.coldK!;
    expectRelative2((gasK / DEFAULTS.epsGasCooler - gasK), i.coldK! - i.coolantInK!, 0.25);
    expectRelative2(DEFAULTS.crGasCooler, gasK / (i.coolantOutK! - i.coolantInK!), 0.005);
    // Not fitted: 250 K cooler, 28% of its power from 76% of its heat, against 25% and 70%.
    const derated = braytonCycleAt({ ...p, Tsource: i.designHotK! - i.deratedByK! }, i.pressureRatio!);
    expectRelative2(derated.netWorkK / design.netWorkK, 0.280, 0.002);
    expect(Math.abs(derated.netWorkK / design.netWorkK - i.deratedKwe! / i.designKwe!)).toBeLessThan(0.035);
    expectRelative2(derated.heatInK / design.heatInK, 0.757, 0.002);
    expect(Math.abs(derated.heatInK / design.heatInK - i.deratedKwt! / i.designKwt!)).toBeLessThan(0.065);
    // The engine runs the same model at its own design point.
    const run = braytonOperating({ ...DEFAULTS, dTBraytonDerateK: i.deratedByK! });
    expect(run.cycle.pressureRatio).toBe(run.design.pressureRatio);
    expectRelative2(radiatorTemperaturesK(DEFAULTS).hotK, i.coolantOutK!, 0.005);
  });

  test("electrolysis balance of plant: NASA's small lunar design sits above DOE's terrestrial systems", () => {
    const item = benchmark("doe-pem-electrolysis-bop");
    expect(item.kind).toBe("documentation-only");
    const i = item.inputs as Record<string, number>;
    const bop = [
      i.system2022KWhPerKg! / i.stack2022KWhPerKg! - 1,
      i.system2026KWhPerKg! / i.stack2026KWhPerKg! - 1,
      i.systemUltimateKWhPerKg! / i.stackUltimateKWhPerKg! - 1
    ];
    expectRelative2(bop[0]!, item.expected as number, 0.01);
    for (const value of bop) {
      expect(value).toBeGreaterThan(0.05);
      expect(value).toBeLessThan(DEFAULTS.fElectrolysisBop);
    }
    // The NASA-calibrated term is within a factor of two of DOE's.
    expect(DEFAULTS.fElectrolysisBop / bop[0]!).toBeLessThan(2);
    // It closes the old gap: stack power alone ran about 10% under NASA's 17.5 kW.
    const stackOnly = simulate({ site: "polar", polarProduct: "propellant", targetKgPerDay: 67.26, fElectrolysisBop: 0 });
    const stackKw = stackOnly.energy.balances.find((row) => row.id === "water-electrolysis-energy")!.electricalInputW / 1000;
    expectRelative2(stackKw * (1 + DEFAULTS.fElectrolysisBop), 17.5, 0.005);
    // Balance of plant leaves as heat: the water's chemical energy is the
    // stack's alone, and every added watt is rejected.
    const withBop = simulate({ site: "polar", polarProduct: "propellant", targetKgPerDay: 67.26 });
    const ledger = (r: typeof withBop) => r.energy.balances.find((row) => row.id === "water-electrolysis-energy")!;
    expectRelative2(ledger(withBop).usefulOutputW, ledger(stackOnly).usefulOutputW, 1e-12);
    expectRelative2(
      ledger(withBop).rejectedHeatW - ledger(stackOnly).rejectedHeatW,
      ledger(withBop).electricalInputW - ledger(stackOnly).electricalInputW,
      1e-9
    );
    expect(ledger(withBop).residualW).toBe(0);
  });

  test("polar excavation compares with the NASA mine: whole margined vehicles, not a different rate", () => {
    const item = benchmark("kleinhenz-paz-2020-polar-excavation");
    expect(item.kind).toBe("documentation-only");
    const expected = item.expected as Record<string, number>;
    const { excavation } = simulate({ site: "polar", chiIce: 0.05, ...item.inputs });
    // 398 t of icy regolith over the 223 production days, plus its overburden.
    expectRelative2(excavation.soilMovedKgPerDay, (67.26 / (0.05 * 0.75)) * (5 / 3), 1e-12);
    // The model lands the study's two whole RASSORs (v0.12); its 20% growth
    // margin closes the gap to the Fig. 8 bar.
    expect(excavation.excavatorCount).toBe(2);
    expect(excavation.fleetMassKg).toBe(132);
    expectRelative2(excavation.fleetMassKg * 1.2, expected.excavatorMassKg!, 0.05);
    // Mining power is the same order: within a factor of two.
    const miningPowerW = (DEFAULTS.eMining * excavation.soilMovedKgPerDay) / 86_400;
    expect(miningPowerW / expected.excavatorPowerW!).toBeGreaterThan(0.5);
    expect(miningPowerW / expected.excavatorPowerW!).toBeLessThan(2);
  });

  test("Sabatier block mass comes from NASA's Mars plant; the reactor alone is a small part of it", () => {
    const block = benchmark("kleinhenz-paz-2017-sabatier-block");
    expect(block.kind).toBe("calibration");
    const input = block.inputs as Record<string, number>;
    const methaneKgPerDay = input.methaneKg! / input.productionDays!;
    expectRelative((input.atmosphereProcessingKg! + input.methaneDryerKg!) / methaneKgPerDay, block);
    expectRelative(DEFAULTS.kSabatierMass, block);
    // The methane liquefier is a separate bar, charged in the cryo block.
    expectRelative2(DEFAULTS.kLiquefierCh4, input.methaneLiquefactionKg! / methaneKgPerDay, 0.05);
    const reactor = benchmark("pnnl-2005-sabatier-reactor");
    expect(reactor.kind).toBe("documentation-only");
    const r = reactor.inputs as Record<string, number>;
    const reactorMethaneKgPerDay = r.propellantKg! / (1 + r.oxygenToMethane!) / r.productionDays!;
    expectRelative2(r.reactorKg! / reactorMethaneKgPerDay, reactor.expected as number, 0.05);
    // The input's range reaches the reactor alone; the default carries the whole block.
    expect(PARAM_META.kSabatierMass.min).toBeLessThan(reactor.expected as number);
    expect(DEFAULTS.kSabatierMass / (reactor.expected as number)).toBeGreaterThan(10);
    // The loop's plant is the water electrolyzer plus this block on the methane made.
    const sabatier = simulate({ site: "polar", enableSabatier: true });
    const plant = sabatier.logistics.manifest.find((row) => row.subsystem === "reactor/plant")!.massKg;
    expectRelative2(
      plant,
      sabatier.thermal.extractorMassKg + DEFAULTS.kElectrolyzerMass * DEFAULTS.targetKgPerDay + DEFAULTS.kSabatierMass * sabatier.production.ch4KgPerDay,
      1e-12
    );
    const methaneStore = sabatier.cryo.inventories.find((item) => item.stream === "lch4")!;
    expectRelative2(methaneStore.liquefierMassKg, DEFAULTS.kLiquefierCh4 * sabatier.production.ch4KgPerDay, 1e-12);
  });

  test("one RASSOR moves Guerrero-Gonzalez & Zabel's 2.7 t/day on 100 m hauls", () => {
    const item = benchmark("guerrero-zabel-2023-rassor-rate");
    expect(item.kind).toBe("calibration");
    for (const [key, value] of Object.entries(item.inputs!)) expect(DEFAULTS[key as keyof typeof DEFAULTS], key).toBe(value);
    const { excavation } = simulate(item.inputs as Partial<typeof DEFAULTS>);
    // A 300 m loop at 0.27 m/s plus 9 min of digging and dumping is 27.5 min:
    // 34 whole trips in 16 h.
    expect(excavation.excavatorTripsPerDay).toBe(34);
    expectRelative(excavation.excavatorKgPerDay, item);
  });

  test("ilmenite bed mass reproduces Eagle's no-separation trade", () => {
    const item = benchmark("eagle-1988-no-separation-trade");
    const input = item.inputs!;
    const reactor = (ilmConcentrateGrade: number) =>
      simulate({ equatorialProcess: "ilmenite", targetKgPerDay: input.targetKgPerDay!, fIlmenite: input.soilGrade!, ilmConcentrateGrade })
        .ilmenite!.reactorMassKg;
    // A grade equal to the soil's is no separation: the sized soil is fed whole.
    expectRelative(reactor(input.soilGrade!) - reactor(input.concentrateGrade!), item);
  });

  test("the ilmenite activation energy defaults to Zhao & Shadman's, inside a range that holds the other anchors", () => {
    const item = benchmark("ilmenite-reduction-activation-energy");
    const expected = item.expected as Record<string, number>;
    expect(DEFAULTS.EaIlmReduction / 1000).toBeCloseTo(expected.zhaoShadmanKJPerMol!, 1);
    // Eagle's cited complete-reduction times, 2 h at 873 K and 0.25 h at 1,073 K.
    const fromTimes = (PHYSICAL_CONSTANTS.R.value * Math.log(2 / 0.25)) / (1 / 873 - 1 / 1073) / 1000;
    expectRelative2(fromTimes, expected.eagleCitedTimesKJPerMol!, 0.005);
    // A bed held near gas equilibrium: Eagle's per-pass 10.5% at 1,000 °C and 7% at 900 °C.
    const fromEquilibrium = (PHYSICAL_CONSTANTS.R.value * Math.log(10.5 / 7)) / (1 / 1173 - 1 / 1273) / 1000;
    expectRelative2(fromEquilibrium, expected.gasLimitedBedKJPerMol!, 0.01);
    const bounds = PARAM_META.EaIlmReduction;
    for (const value of [fromEquilibrium, fromTimes, expected.zhaoShadmanKJPerMol!, expected.briggsSaccoKJPerMol!]) {
      expect(value * 1000).toBeGreaterThanOrEqual(bounds.min!);
      expect(value * 1000).toBeLessThanOrEqual(bounds.max!);
    }
  });

  test("the basalt chain and comminution reproduce Eagle's basalt plants", () => {
    const item = benchmark("eagle-1988-basalt-feed");
    const expected = item.expected as Record<string, number>;
    const o2 = item.inputs!.runningO2KgPerDay!;
    const ilmenite = simulate({ equatorialProcess: "ilmenite", ilmFeed: "basalt", targetKgPerDay: o2 }).ilmenite!;
    const actual: Record<string, number> = {
      basaltFedPerKgO2: ilmenite.basaltFedKgPerDay / o2,
      minedPerKgO2: ilmenite.soilPerKgO2,
      beneficiationKW: (ilmenite.secBeneficiation_JPerKg * o2) / 86_400 / 1000,
      beneficiationMassKg: ilmenite.beneficiationMassKg
    };
    for (const [key, value] of Object.entries(expected)) {
      expectRelative2(actual[key]!, value, item.relativeTolerance!);
    }
  });

  test("basalt against soil: the power ratio follows Eagle, the mass ratio is disclosed", () => {
    const expected = benchmark("eagle-1988-basalt-vs-soil").expected as Record<string, number>;
    const run = (ilmFeed: "soil" | "basalt") => simulate({ equatorialProcess: "ilmenite", ilmFeed, targetKgPerDay: 3044.1 });
    const soil = run("soil");
    const basalt = run("basalt");
    expectRelative2(basalt.energy.gridPowerW / soil.energy.gridPowerW, expected.powerRatio!, 0.05);
    const massRatio = basalt.logistics.totalInfraMassKg / soil.logistics.totalInfraMassKg;
    expect(massRatio).toBeLessThan(1);
    expect(massRatio).toBeGreaterThan(expected.landedMassRatio!);
  });

  test("Bond's law puts grinding alone well under the calibrated comminution energy", () => {
    const item = benchmark("bond-law-basalt-grinding");
    const grindingKJPerKg = (10 * 20.41 * (1 / Math.sqrt(100) - 1 / Math.sqrt(100_000)) * 3.6);
    expectRelative2(grindingKJPerKg, item.expected as number, 0.01);
    expect(grindingKJPerKg * 1000).toBeLessThan(DEFAULTS.eIlmComminution);
  });

  test("a lander refuelled at the plant burns what NASA's surface-based landers do", () => {
    const item = benchmark("borowski-2020-surface-lander");
    const { tankerDryKg, tankerUpKg, tankerDownKg, cargoLanderDryKg, cargoLanderDownKg, ...flight } = item.inputs!;
    const expected = item.expected as Record<string, number>;
    const load = (MdryReusable: number, McargoUp: number, McargoDown: number): number =>
      sortiePropellantKg({ ...DEFAULTS, ...flight, MdryReusable, McargoUp, McargoDown }).totalKg;
    const tanker = load(tankerDryKg!, tankerUpKg!, tankerDownKg!);
    expectRelative2(tanker, expected.tankerPropellantKg!, 0.035);
    expect(tanker).toBeLessThan(expected.tankerPropellantKg!);
    const cargoLander = load(cargoLanderDryKg!, 0, cargoLanderDownKg!);
    expectRelative2(cargoLander, expected.cargoLanderPropellantKg!, 0.16);
    expect(cargoLander).toBeLessThan(expected.cargoLanderPropellantKg!);
    // The study's 6 kg in LEO per kg landed is the default gear ratio.
    expect(DEFAULTS.gearRatio).toBe(expected.leoKgPerLandedKg);
  });

  test("a methane stage burns what NASA's Mars ascent vehicle does", () => {
    const item = benchmark("polsgrove-2015-methane-ascent");
    const { ascentMS, liftoffKg, firstStageKg, secondStageUsableKg, ...engine } = item.inputs!;
    const expected = item.expected as Record<string, number>;
    const params: SimParams = { ...DEFAULTS, ...engine, landerFuel: "methane", McargoUp: 0, McargoDown: 0, dvDescent: 0 };
    expect(engine).toEqual({ IspMethalox: DEFAULTS.IspMethalox, mixtureRatioMethalox: DEFAULTS.mixtureRatioMethalox });
    // The second stage gives what its propellant allows; the first makes up the rest of the ascent.
    const secondStageKg = liftoffKg! - firstStageKg!;
    const secondStageMS = engine.IspMethalox! * PHYSICAL_CONSTANTS.g0.value * Math.log(secondStageKg / (secondStageKg - secondStageUsableKg!));
    const load = sortiePropellantKg({ ...params, MdryReusable: liftoffKg! - expected.firstStageUsableKg!, dvAscent: ascentMS! - secondStageMS });
    expectRelative2(load.totalKg, expected.firstStageUsableKg!, 0.02);
    expectRelative2(load.oxidizerKg / load.fuelKg, expected.firstStageLoxPerMethane!, 0.03);
  });

  test("a mare melt leaves the metal Colson & Haskin work out", () => {
    const { inputs, expected } = benchmark("colson-haskin-1993-melt-metals");
    const { tonnesOxygen, ...oxides } = inputs as Record<string, number>;
    const run = (fExtract: number) => simulate({ ...oxides, soilType: "custom", fExtract, metalUsedKgPerYear: 0 });
    const oxygenShare = 1 / (expected as Record<string, number>).feedTonnes!;
    // Stop the melt where theirs stops: at the oxygen it takes to use 6.0 t of feed per tonne.
    const total = run(1).electrolysis.oxideYield.length > 0 ? soilOxygenKgPerKg({ ...feedSoil({ ...DEFAULTS, ...oxides, soilType: "custom" }) }) : 0;
    const result = run(oxygenShare / total);
    const perTonne = (metal: string): number =>
      ((result.metal.byMetal.find((flow) => flow.metal === metal)?.kgPerDay ?? 0) / result.production.o2KgPerDay) * tonnesOxygen!;
    const want = expected as Record<string, number>;
    expect(Math.abs(perTonne("Fe") / want.ironTonnes! - 1)).toBeLessThan(0.02);
    expect(Math.abs(perTonne("Si") / want.siliconTonnes! - 1)).toBeLessThan(0.06);
    expect(perTonne("Ti")).toBeCloseTo(2 * want.titaniumTonnes!, 2);
    expect(Math.abs(result.metal.madeKgPerDay / result.production.o2KgPerDay / want.metalTonnes! - 1)).toBeLessThan(0.03);
  });

  test("a highland plant leaves about the metal Guerrero-Gonzalez & Zabel's does", () => {
    const { expected } = benchmark("guerrero-zabel-2023-ferrosilicon");
    const { metalTonnesPerYear, oxygenTonnesPerYear, plantKg } = expected as Record<string, number>;
    const { metal, production } = simulate({ site: "ridge" });
    expect(Math.abs(metal.madeKgPerDay / production.o2KgPerDay / (metalTonnesPerYear! / oxygenTonnesPerYear!) - 1)).toBeLessThan(0.02);
    // Their whole plant per kg/day of metal bounds the casting shop from above.
    expect(PARAM_META.kMetalShopMass.max).toBeCloseTo(plantKg! / ((metalTonnesPerYear! * 1000) / 365), -1);
  });

  test("cosmic ray dose behind regolith follows the published curves", () => {
    const table = benchmark("matthia-berger-2024-regolith-dose");
    const { mSvPerYear, dobyndeGuoMSvPerYear } = table.expected as Record<string, number[]>;
    (table.inputs!.coverGPerCm2 as unknown as number[]).forEach((cover, i) => {
      const model = galacticDoseMSvPerDay(cover) * 365;
      expectRelative2(model, mSvPerYear![i]!, 0.1);
      // A second group's model, behind aluminium, runs about 40% higher.
      expect(model).toBeLessThan(dobyndeGuoMSvPerYear![i]!);
      expect(model).toBeGreaterThan(dobyndeGuoMSvPerYear![i]! * 0.65);
    });
    const thick = benchmark("horst-2022-thick-regolith");
    const x = thick.inputs!.coverGPerCm2 as unknown as number[];
    const y = (thick.expected as Record<string, number[]>).relativeDose!;
    const at180 = y[3]! + ((180 - x[3]!) / (x[4]! - x[3]!)) * (y[4]! - y[3]!);
    x.forEach((cover, i) => {
      // Joined at 180 g/cm^2: the same curve beyond it, and within a fifth of the surface study before it.
      expectRelative2(galacticDoseMSvPerDay(cover) / galacticDoseMSvPerDay(180), y[i]! / at180, cover > 180 ? 0.003 : 0.2);
    });
    const early = benchmark("simonsen-1991-regolith-dose");
    (early.inputs!.coverGPerCm2 as unknown as number[]).forEach((cover, i) => {
      const ratio = (galacticDoseMSvPerDay(cover) * 365) / (early.expected as Record<string, number[]>).mSvPerYear![i]!;
      expect(ratio).toBeGreaterThan(1.9);
      expect(ratio).toBeLessThan(2.4);
    });
  });

  test("excavator drive power and wheel dust follow NASA's tests and geometry", () => {
    const power = benchmark("zhang-2024-rassor-drive-power");
    (power.inputs!.speedMps as unknown as number[]).forEach((speed, i) => {
      const modelled = PHYSICAL_CONSTANTS.PDriveW.value + PHYSICAL_CONSTANTS.FDriveN.value * speed;
      expectRelative2(modelled, (power.expected as Record<string, number[]>).powerW![i]!, 0.05);
      // What the engine charges for the haul is that power over the loop's time.
      const { driveJPerKg } = simulate({ excavatorSpeedMps: speed }).excavation;
      expectRelative2((driveJPerKg * DEFAULTS.excavatorPayloadKg * speed) / (3 * DEFAULTS.haulDistanceM), modelled, 1e-9);
    });
    const dust = benchmark("katzan-edwards-1991-wheel-dust");
    expectRelative2(wheelDustReachM(dust.inputs!.speedMps as number), (dust.expected as Record<string, number>).reachM!, 0.01);
  });

  test("depot tankers burn what NASA's two do, within 4%", () => {
    const item = benchmark("borowski-2020-depot-tankers");
    const { oxygenLoadKg, oxygenTankKg, hydrogenLoadKg, hydrogenTankKg, ...lander } = item.inputs! as Record<string, number>;
    const expected = item.expected as Record<string, number>;
    // An ice plant makes the tanker's hydrogen, as theirs does.
    const tanker = (loadKg: number, tankKg: number) =>
      depotFlight({ ...DEFAULTS, ...lander, site: "polar", polarProduct: "propellant", depotLoadKg: loadKg, fDepotTank: tankKg / loadKg })!;
    expectRelative2(tanker(oxygenLoadKg!, oxygenTankKg!).propellantPerFlightKg, expected.oxygenTankerBurnKg!, 0.04);
    expectRelative2(tanker(hydrogenLoadKg!, hydrogenTankKg!).propellantPerFlightKg, expected.hydrogenTankerBurnKg!, 0.04);
    expect(DEFAULTS.depotLoadKg).toBe(oxygenLoadKg);
    expect(DEFAULTS.fDepotTank).toBe(oxygenTankKg! / oxygenLoadKg!);
  });

  test("a crater cable weighs what one of NASA's three does, within half", () => {
    const item = benchmark("robertson-2021-crater-cable");
    const { distanceKm, routing, cables, voltageDrop } = item.inputs! as Record<string, number>;
    const expected = item.expected as Record<string, number>;
    const lengthKm = distanceKm! * routing!;
    const line = { ...DEFAULTS, cableForm: "dc" as const };
    for (const kw of [10, 25, 50]) {
      const link = cableLink(line, lengthKm, voltageDrop! / lengthKm, kw * 1000);
      const efficiency = (kw * 1000) / link.sentW;
      // Their converters are 28 V and this plant's 120 V; the two chains land within 4%.
      expectRelative2(efficiency, expected[`efficiency${kw}kW`]!, 0.04);
      const cableKg = cableMassKg({ ...line, dSeparationKm: lengthKm, fCableLossPerKm: voltageDrop! / lengthKm }, kw / 0.9);
      const theirs = expected[`cablesKg${kw}kW`]! / cables!;
      expect(cableKg / theirs).toBeGreaterThan(0.75);
      expect(cableKg / theirs).toBeLessThan(1.5);
    }
  });

  test("open benchmarks remain visibly unresolved", () => {
    expect(benchmark("mli-layer-density-units").kind).toBe("open");
  });
});
