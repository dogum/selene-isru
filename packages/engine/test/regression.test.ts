import { describe, expect, test } from "vitest";
import {
  PARAM_META,
  braytonCycle,
  cableDesign,
  cableInputKw,
  cableMassKg,
  converterEfficiencies,
  fissionShieldKg,
  horizonKm,
  reactorEarthworkKg,
  powerStrings,
  braytonCycleAt,
  DEFAULTS,
  fissionEfficiency,
  fissionScaleFactor,
  lineEfficiency,
  nuclearMassAtKwe,
  coldSoilMeanCpJPerKgK,
  campaignAt,
  campaignTimeline,
  normalizeParams,
  solarMassAtKwe,
  meltHeatJPerKg,
  oxideModelYield,
  payloadPerMissionKg,
  pCritKw,
  radiatorFluxWPerM2,
  radiatorTemperaturesK,
  sabatierKp,
  secElecJPerKg,
  secSubJPerKg,
  shieldFullBalanceM,
  shieldMassKg,
  shieldRefKwe,
  simulate,
  sizeToDemand,
  RIDGE_TEMPERATURES,
  simulateTimeseries,
  SOILS,
  soilCpJPerKgK,
  soilSensibleHeatJPerKg,
  MARE_SITES,
  RIDGE_LIGHT,
  PHYSICAL_CONSTANTS,
} from "../src/index";
import { galacticDoseMSvPerDay } from "../src/modules/dose";
import { simulateConstruction } from "../src/modules/construction";
import { simulatePower } from "../src/modules/power";
import { ridgeLightSpans, walkStore } from "../src/modules/light";
import type { MeasuredRidge, SimParams } from "../src/types";

const J_PER_KWH = 3_600_000;

function expectRel(actual: number, expected: number, relTol: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(Math.abs(expected) * relTol);
}

function warningIds(result: { warnings: Array<{ id: string }> }): Set<string> {
  return new Set(result.warnings.map((warning) => warning.id));
}

// v0.30 adds the converters at each end of the cable and makes AC the default form; the pinned
// fission inputs below keep the lossless converters and the DC line they were written for.
const PRE_V030_TRANSMISSION = {
  // v0.42 charges the radiator as panels plus pumps and ducts, with Mason 2006's emissivity.
  kRadiatorPanelKgPerM2: 3.87,
  kHeatTransportKgPerKwt: 0,
  epsRad: 0.85,
  // v0.41 charges the converters' radiators and the outpost's control power.
  kConverterRadiatorKgPerM2: 0,
  PControlKw: 0,
  cableForm: "dc" as const,
  etaTransformer: 1,
  etaRectifier: 1,
  etaDcDcConverter: 1,
  etaPowerDistribution: 1,
  // v0.31: and no mass per power string.
  mStringBraytonKg: 0,
  mStringStirlingKg: 0,
  // v0.32: and a fixed fraction of Carnot.
  dfCarnotStirling: 0
};

// v0.19 calibrated the fission defaults to Mason 2006/2001 and NASA FSP. The v0.17
// and v0.18 anchors pin the fission inputs they were written for, so what they test holds.
// Their model was 27.5% of efficiency, a fixed 0.55 of Carnot at 1200/600 K, with the radiator
// at the sink temperature: since v0.24 that is exactly the Stirling converter's model.
const V018_FISSION = {
  fissionConverter: "stirling" as const,
  fCarnotStirling: 0.55,
  Tsource: 1200,
  Tsink: 600,
  MshieldKg: 1500,
  kReactorKgPerKwt: 3.87,
  kConversionKgPerKwe: 13.93,
  kConversionStirlingKgPerKwe: 13.93,
  nShield: 0,
  bFissionScale: 1,
  bStirlingScale: 1,
  ...PRE_V030_TRANSMISSION
};

// v0.21 scales the shield with power and recalibrates the reactor and conversion
// masses; the v0.19 and v0.20 anchors pin the fission inputs they were written for.
// v0.25 rebases the shield on Mason 2025 at 1 km; the pins keep the 1,676 kg FSP shield they were written for.
const V020_FISSION = { kReactorKgPerKwt: 2.25, kConversionKgPerKwe: 8.47, nShield: 0, bFissionScale: 1, MshieldKg: 1676, ...PRE_V030_TRANSMISSION };
// v0.22 scales the reactor and conversion with size; the v0.21 anchors pin the linear ones.
const V021_FISSION = { kReactorKgPerKwt: 1.75, kConversionKgPerKwe: 6.58, bFissionScale: 1, MshieldKg: 1676, ...PRE_V030_TRANSMISSION };

describe("regression anchors", () => {
  test("matches the research-derived headline values", () => {
    const result = simulate({});

    expectRel(secElecJPerKg(4.2, 0.9) / J_PER_KWH, 15.63, 0.005);
    expectRel(result.electrolysis.xO2Effective, 0.2624, 1e-9);
    expectRel(
      result.electrolysis.oxideYield.reduce((total, row) => total + row.o2KgPerKg, 0),
      result.electrolysis.xO2Effective,
      1e-12
    );
    // v0.46: the easiest oxide goes first, so a mare melt gives up its iron, titanium, and most of its silicon.
    expect(result.electrolysis.oxideYield.filter((row) => row.decomposed).map((row) => row.oxide)).toEqual(["SiO2", "TiO2", "FeO"]);
    // v0.46 moved this from 2.577 MJ/kg: heat capacity from Apollo soils when cold and Schreiner's model when hot.
    // v0.47 moved it from 2,907,782 J/kg: the cold fit that also holds below 90 K (Hayne et al. 2017).
    expectRel(meltHeatJPerKg(DEFAULTS), 2908666.40802, 1e-9);
    // v0.46 moved these from 24.69 and 1,029 kW: mare soil at its own heat, yield, and oxide order.
    // v0.40 moved these from 23.76 and 990 kW: whole reactors with their own shell loss, near 2,200 K.
    // v0.6 moved these from 24.78 kWh/kg and 1,032 kW: LOX conditioning is now
    // 1.32 kWh/kg, derived from NASA's polar propellant case, not 2.2 (uncited).
    // v0.9 moved them from 23.89 and 996 kW: mining costs 10.1 kJ per kg of
    // soil moved (a RASSOR fleet), not 120 kJ.
    expectRel(result.energy.secTotal_kWhPerKg, 24.76, 0.001);
    expectRel(result.energy.gridPowerW / 1000, 1031.7, 0.001);
    expectRel(pCritKw(1500, 250, 30) ?? 0, 6.818, 0.001);
    expectRel(secSubJPerKg(0.005, 800, 40, 263) / J_PER_KWH, 10.7, 0.01);
    expectRel(secSubJPerKg(0.05, 800, 40, 263) / J_PER_KWH, 1.78, 0.01);
    expect(result.logistics.nMissions).toBe(1);
    expect(result.logistics.plantMassThroughputDays).toBe(result.logistics.totalInfraMassKg / 1000);
    // v0.9 moved this from 60.4: the excavation fleet is sized on soil moved,
    // 8.5 t -> 108 kg.
    expectRel(result.logistics.plantMassThroughputDays, 51.75, 0.001);  // v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.25: shield at its separation, cable to the outpost; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    expectRel(shieldFullBalanceM(101325, 3000), 20.85, 0.005);
    expect(payloadPerMissionKg(DEFAULTS)).toBeGreaterThanOrEqual(95_000);
    expect(payloadPerMissionKg(DEFAULTS)).toBeLessThanOrEqual(107_000);
    // v0.40 moved this out of 1.8-2.2: a higher oxygen yield leaves less slag to cast.
    expectRel(result.construction.padsPerYear, 1.785, 0.001);
    expect(sabatierKp(523)).toBeGreaterThan(sabatierKp(723));
    expect(sabatierKp(723)).toBeGreaterThan(0);
  });

  test("polar chain charges capture loss, heater loss, and extractor mass (v0.4)", () => {
    // v0.4 deliberately moved these from 2.814 kWh/kg and 19.5 t: the polar
    // chain had no capture loss, a lower-bound heater, and no extractor mass.
    // v0.9 moved them from 7.24 kWh/kg and 29.85 t: mining energy and fleet
    // scale with soil moved, overburden included. v0.12 moved landed mass
    // from 21.48 t: the fleet is 17 whole RASSORs, 1,122 kg against 1,085.
    const polar = simulate({ site: "polar", chiIce: 0.05 });
    expect(polar.production.regolithKgPerDay).toBeCloseTo(1000 / (0.05 * 0.75), 9);
    expectRel(polar.thermal.extractorMassKg, 4800, 1e-9);
    expectRel(polar.thermal.secSub_JPerKg! / J_PER_KWH, 1.306 / 0.75, 0.001); // v0.47: from 1.78, soil at its measured heat capacity
    expectRel(polar.energy.secTotal_kWhPerKg, 6.455, 0.001);
    expectRel(polar.logistics.totalInfraMassKg / 1000, 23.07, 0.001);  // v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    expect(polar.materials.maxAbsResidualKgPerDay).toBe(0);
  });

  test("campaign ledger pays the equatorial default back on day ~241 (v0.5)", () => {
    // v0.5 adds the ledger; no earlier number moves. Payback is commissioning
    // plus one 1,100 t lander divided by the daily net LEO-mass saving. v0.9
    // moved it from day 242.0 and the return from 6.63: a lighter fleet needs
    // fewer spares.
    const { logistics, campaign } = simulate({});
    const leoPerKg = DEFAULTS.M0leo / (DEFAULTS.etaPack * logistics.payloadPerMissionKg);
    const netPerDay =
      DEFAULTS.gearRatio * DEFAULTS.targetKgPerDay * DEFAULTS.plantAvailability -
      (leoPerKg * DEFAULTS.sparesFracPerYear * logistics.totalInfraMassKg) / 365;
    expectRel(campaign.leoMassPerLandedKg, leoPerKg, 1e-12);
    expectRel(campaign.paybackDays!, DEFAULTS.commissioningDays + DEFAULTS.M0leo / netPerDay, 1e-12);
    expectRel(campaign.paybackDays!, 240.8, 0.001);
    expectRel(campaign.returnRatio, 6.887, 0.001);  // v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.31: four power strings, each with its fixed mass
    expectRel(campaign.leoMassPerLandedKg, 12.82, 0.001);
    expect(campaign.paysBackInCampaign).toBe(true);
    // The Sabatier loop's CO2 is landed from Earth and outweighs its products' saving.
    // v0.13 moved the return from 0.796: the loop's own plant mass is lighter.
    const sabatier = simulate({ site: "polar", enableSabatier: true }).campaign;
    expect(sabatier.paybackDays).toBeNull();
    expectRel(sabatier.returnRatio, 0.7968, 0.001);  // v0.14: electrolysis balance of plant
  });

  test("polar propellant mode splits water into LOX and LH2 (v0.6)", () => {
    const propellant = simulate({ site: "polar", chiIce: 0.05, polarProduct: "propellant" });
    const { production, cryo, energy, logistics, campaign } = propellant;
    // 1,000 kg/day of water gives 888.9 kg O2 and 111.1 kg H2; at O/F 6 the
    // hydrogen sets 777.8 kg/day of propellant and 222.2 kg/day of O2 is surplus.
    expectRel(production.o2KgPerDay, 888.9, 0.001);
    expectRel(production.h2KgPerDay, 111.1, 0.001);
    expectRel(production.propellantKgPerDay, 7 * production.h2KgPerDay, 1e-12);
    expectRel(production.excessO2KgPerDay, production.o2KgPerDay - 6 * production.h2KgPerDay, 1e-12);
    expect(cryo.inventories.map((item) => item.stream)).toEqual(["water-ice", "lox", "lh2"]);
    expectRel(cryo.inventories[2]!.liquefierMassKg, 233 * production.h2KgPerDay, 1e-12);
    // v0.9 moved these from 20.78 kWh/kg, 82.35 t and day 311.3.
    expectRel(energy.secTotal_kWhPerKg, 19.87, 0.001);  // v0.14: electrolysis balance of plant
    expectRel(logistics.totalInfraMassKg / 1000, 74.04, 0.001);  // v0.14: electrolysis balance of plant; v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.25: shield at its separation, cable to the outpost; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    expectRel(campaign.paybackDays!, 309.4, 0.001);  // v0.14: electrolysis balance of plant
    // Leverage and throughput days are measured against usable propellant,
    // not the water processed (deliberately moved from 133x and 82.4 days;
    // v0.9 then moved leverage from 103.4x).
    expect(logistics.productKgPerDay).toBe(production.propellantKgPerDay);
    expectRel(logistics.plantMassThroughputDays, logistics.totalInfraMassKg / production.propellantKgPerDay, 1e-12);
    expectRel(logistics.leverageL, 115.0, 0.001);  // v0.14: electrolysis balance of plant; v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.25: shield at its separation, cable to the outpost; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    // The Sabatier loop is measured against its products, imported carbon included.
    const sabatier = simulate({ site: "polar", chiIce: 0.05, enableSabatier: true });
    const p = sabatier.production;
    expect(sabatier.logistics.productKgPerDay).toBe(p.o2KgPerDay + p.ch4KgPerDay + p.h2KgPerDay);
    // v0.13 moved it from 213.4x: the loop no longer borrows the MRE reactor mass.
    expectRel(sabatier.logistics.leverageL, 219.1, 0.001);  // v0.14: electrolysis balance of plant; v0.19: fission calibrated to Mason and FSP; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    expect(propellant.materials.maxAbsResidualKgPerDay).toBe(0);
    expect(energy.maxAbsResidualW).toBe(0);
  });

  test("refuelling demand: one crewed sortie a year leaves the default plant idle (v0.7)", () => {
    // Chen et al. 2021's LH2/LOX vehicle flying their crewed sortie (30 t down,
    // 5 t up) from LLO burns 42.6 t, of which 36.5 t is oxygen: 100 kg/day at
    // one sortie a year, a ninth of the plant's 900 kg/day after downtime.
    const crew = simulate({ refuelDemand: "lander" });
    expectRel(crew.refuel!.propellantPerSortieKg, 42_595, 0.001);
    expectRel(crew.refuel!.demandO2KgPerDay, 100.0, 0.001);
    expectRel(crew.refuel!.isruShare, 6 / 7, 1e-12);
    // v0.9 moved these from 61.69 t and 0.732.
    expectRel(crew.logistics.totalInfraMassKg / 1000, 53.05, 0.001);  // v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.25: shield at its separation, cable to the outpost; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    expect(crew.campaign.paysBackInCampaign).toBe(false);
    expectRel(crew.campaign.returnRatio, 0.761, 0.001);  // v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.31: four power strings, each with its fixed mass
    // Nine sorties a year use the whole plant. The ledger credits each sortie
    // when it flies, so payback falls on the sixth, on day 273, not on the
    // v0.5 day 242 that crediting by the day would give. (v0.9 moved the
    // return from 6.59.)
    const matched = simulate({ refuelDemand: "lander", sortiesPerYear: 9 });
    expectRel(matched.campaign.paybackDays!, 273.3, 0.001);
    expectRel(matched.campaign.returnRatio, 6.846, 0.001);  // v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.31: four power strings, each with its fixed mass
  });

  test("ilmenite reduction: Eagle's mare soil plant uses less power but lands more (v0.8)", () => {
    // New and deliberate: soil chain from Eagle 1988 Table 6-1, bulk mining
    // from Guerrero-Gonzalez & Zabel 2023, beneficiation and reactor from
    // Eagle Table 6-5.
    const ilmenite = simulate({ equatorialProcess: "ilmenite" });
    expectRel(ilmenite.ilmenite!.soilPerKgO2, 327.3, 0.001);
    expectRel(ilmenite.energy.secTotal_kWhPerKg, 20.49, 0.001);  // v0.14: electrolysis balance of plant
    expectRel(ilmenite.energy.gridPowerW / 1000, 853.6, 0.001);
    expectRel(ilmenite.logistics.totalInfraMassKg / 1000, 94.68, 0.001);  // v0.14: electrolysis balance of plant; v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    expectRel(ilmenite.campaign.paybackDays!, 585.8, 0.001);  // v0.14: electrolysis balance of plant
    // High-Ti mare soil halves the soil handled and matches MRE's payback.
    const highTi = simulate({ equatorialProcess: "ilmenite", fIlmenite: 0.15 });
    expectRel(highTi.campaign.paybackDays!, 243.3, 0.001);
  });

  test("excavation scales with soil moved, polar overburden included (v0.9)", () => {
    // Mining energy and fleet come from the RASSOR fleet of Guerrero-Gonzalez &
    // Zabel 2023; the polar pit mine also strips Kleinhenz & Paz 2020's 20 cm
    // of dry overburden over 30 cm of icy regolith.
    const equatorial = simulate({});
    const soil = equatorial.production.regolithKgPerDay;
    expect(equatorial.excavation.soilMovedKgPerDay).toBe(soil);
    expect(equatorial.excavation.overburdenKgPerDay).toBe(0);
    // v0.12: whole RASSORs (2 x 66 kg) replace the continuous 108.4 kg fleet.
    expect(equatorial.excavation.fleetMassKg).toBe(132);
    const polar = simulate({ site: "polar", chiIce: 0.05 });
    const ore = polar.production.regolithKgPerDay;
    // v0.49: NASA's 20 cm over 30 cm, no longer rounded to 0.667.
    expectRel(polar.excavation.overburdenKgPerDay, (2 / 3) * ore, 1e-12);
    expectRel(polar.excavation.soilMovedKgPerDay, (5 / 3) * ore, 1e-12);
    expect(polar.excavation.fleetMassKg).toBe(1122);
    // A lean deposit no longer pays 120 kJ per kg of soil: 24.54 -> 20.72 kWh/kg.
    expectRel(simulate({ site: "polar", chiIce: 0.01 }).energy.secTotal_kWhPerKg, 16.80, 0.001);
  });

  test("whole excavators sized from RASSOR kinematics (v0.12)", () => {
    // New and deliberate: Guerrero-Gonzalez & Zabel 2023's RASSOR makes 34
    // whole 300 m loops in a 16 h shift, 2.72 t/day, and only whole vehicles
    // land. Most landed masses move by tens of kilograms.
    const equatorial = simulate({});
    expect(equatorial.excavation.excavatorTripsPerDay).toBe(34);
    expect(equatorial.excavation.excavatorKgPerDay).toBe(2720);
    expect(equatorial.excavation.excavatorCount).toBe(2);
    expectRel(equatorial.logistics.totalInfraMassKg / 1000, 51.75, 0.001);  // v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.25: shield at its separation, cable to the outpost; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    // A small plant still lands a whole excavator.
    const small = simulate({ targetKgPerDay: 100 });
    expect(small.excavation.excavatorCount).toBe(1);
    expect(small.excavation.fleetMassKg).toBe(66);
    // Haul distance sets the fleet: 500 m legs leave 9 trips a day, so 6 vehicles (7 before v0.40's higher yield).
    const far = simulate({ haulDistanceM: 500 });
    expect(far.excavation.excavatorTripsPerDay).toBe(9);
    expect(far.excavation.excavatorCount).toBe(6);
    // v0.59: the driving in the mining energy follows the haul.
    expectRel(far.energy.secTotal_kWhPerKg - equatorial.energy.secTotal_kWhPerKg, (10536.67 * far.excavation.soilMovedKgPerDay) / 1000 / 3.6e6, 1e-5);
    // The ilmenite plant's 327 t/day takes 121 vehicles; its landing count
    // and payback do not move.
    const ilmenite = simulate({ equatorialProcess: "ilmenite" });
    expect(ilmenite.excavation.excavatorCount).toBe(121);
    expect(ilmenite.ilmenite!.miningMassKg).toBe(ilmenite.excavation.fleetMassKg);
    expectRel(ilmenite.campaign.paybackDays!, 585.8, 0.001);  // v0.14: electrolysis balance of plant
  });

  test("Sabatier plant mass is its own, sized on methane (v0.13)", () => {
    // New and deliberate: the loop no longer borrows the MRE reactor's 12 kg
    // per kg/day of water. It carries the water electrolyzer, a Sabatier block
    // of 33 kg per kg/day of methane, and a methane liquefier of 3.4
    // (Kleinhenz & Paz 2017).
    const sabatier = simulate({ site: "polar", chiIce: 0.05, enableSabatier: true });
    const plant = sabatier.logistics.manifest.find((row) => row.subsystem === "reactor/plant")!.massKg;
    expectRel(sabatier.production.ch4KgPerDay, 211.1, 0.001);
    expectRel(plant / 1000, 13.23, 0.001);
    expectRel(sabatier.logistics.totalInfraMassKg / 1000, 55.24, 0.001);  // v0.14: electrolysis balance of plant; v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    // MRE and polar water plants do not move.
    expectRel(simulate({}).logistics.totalInfraMassKg / 1000, 51.75, 0.001);  // v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.25: shield at its separation, cable to the outpost; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
  });

  test("the Stirling's fraction of Carnot never passes Carnot (v0.32)", () => {
    // At the box's edge the line would reach 1.375 of Carnot; it is held at Carnot itself.
    const edge = { fissionConverter: "stirling" as const, Tsource: 1600, Tsink: 300, fCarnotStirling: 0.75, dfCarnotStirling: 2 };
    expectRel(fissionEfficiency({ ...DEFAULTS, ...edge }), 1 - 300 / 1600, 1e-12);
    const result = simulate(edge);
    expect(result.power.radiatorM2).toBeGreaterThan(0);
    expect(result.power.nuclearMassKg).toBeGreaterThan(0);
  });

  test("a Stirling converter (v0.23)", () => {
    // New and deliberate: a Stirling converter at 0.59 of Carnot with its own conversion mass.
    // Brayton stays the default, and the default plant does not move.
    expectRel(simulate({}).logistics.totalInfraMassKg / 1000, 51.75, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    const lithium = simulate({ fissionConverter: "stirling", Tsource: 1050, Tsink: 500 });
    const sentW = lithium.energy.gridPowerW + lithium.power.cableLossW + lithium.power.converterLossW;
    expectRel(lithium.power.fissionThermalW / sentW, 1 / 0.321, 0.001);  // v0.32: Mason's 32.1%, the fraction of Carnot rising with Carnot
    expectRel(lithium.power.radiatorM2, 1065, 0.002);  // v0.25: shield at its separation, cable to the outpost; v0.30: converters at each end of the cable, AC by default; v0.32: the fraction of Carnot rising with Carnot
    expectRel(lithium.power.nuclearMassKg / 1000, 38.72, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass
    expectRel(lithium.logistics.totalInfraMassKg / 1000, 58.54, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.31: four power strings, each with its fixed mass
    expect(lithium.logistics.nMissions).toBe(1);
    expect(warningIds(lithium)).not.toContain("stirling-hot-end");
    // Above NASA's 1,050 K Stirling hot end it cautions; the Brayton alarm does not apply.
    const hot = simulate({ fissionConverter: "stirling" });
    expect(hot.warnings.find((w) => w.id === "stirling-hot-end")?.severity).toBe("caution");
    expect(warningIds(simulate({ fissionConverter: "stirling", Tsink: 650 }))).not.toContain("fission-no-net-work");
    // With a fixed fraction of Carnot the model's lightest Stirling radiator ran near 540 K behind a
    // 1,050 K hot end, against Mason's 500 K design. v0.32: a fraction that falls as the cold end warms
    // moves it to near 480 K. v0.42: pumps and ducts charged by the waste heat move it to near 440 K.
    const at = (Tsink: number) => simulate({ fissionConverter: "stirling", Tsource: 1050, Tsink }).power.nuclearMassKg;
    expect(at(440)).toBeLessThan(at(420));
    expect(at(440)).toBeLessThan(at(460));
  });

  test("fission economy of scale (v0.22)", () => {
    // New and deliberate: reactor and conversion scale as reactor heat^0.95 about 1 MWt
    // (Mason 2001, Table 4), recalibrated so Mason 2001's surface marginal mass holds.
    expect(fissionScaleFactor(DEFAULTS, DEFAULTS.QscaleRefKwt)).toBe(1);
    const base = simulate({});
    expectRel(base.power.nuclearMassKg / 1000, 31.93, 0.001);  // v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    expectRel(base.power.nuclearSpecificKgPerKw, 25.00, 0.001);  // v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.30: converters at each end of the cable, AC by default
    expectRel(base.logistics.totalInfraMassKg / 1000, 51.75, 0.001);  // v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    expect(base.logistics.nMissions).toBe(1);
    // The engine's fission mass is the curve the power chart draws.
    const kw = base.energy.gridPowerW / 1000;
    expectRel(nuclearMassAtKwe(DEFAULTS, kw), base.power.nuclearMassKg, 1e-12);
    // The crossover is where the solar line meets that curve.
    const pCrit = base.power.pCritW / 1000;
    const beta = base.power.solarMassKg / kw;
    expectRel(beta * pCrit, nuclearMassAtKwe(DEFAULTS, pCrit), 1e-9);
    expectRel(pCrit, 3.905, 0.001);  // v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit; v0.33: storage and beaming at NASA's designs; v0.37: natural dust on the arrays
    // A 10 t/day plant gains most: 261.4 t of fission system becomes 245.5 t.
    const big = simulate({ targetKgPerDay: 10000 });
    expectRel(big.power.nuclearMassKg / 1000, 258.0, 0.001);  // v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.31: four power strings, each with its fixed mass
    expect(big.logistics.nMissions).toBe(6);
    // A linear scale (bFissionScale 1) with v0.21's masses is the v0.21 model
    // (since v0.24, with the v0.24 cycle and radiator).
    expectRel(simulate(V021_FISSION).logistics.totalInfraMassKg / 1000, 46.68, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
  });

  test("the fission shield scales with power (v0.21)", () => {
    // New and deliberate: the shield is MshieldKg up to FSP's 175 kWt and grows as
    // power^0.33 above it, the exponent of Mason 2025's 1,370 and 1,500 kg shields.
    expectRel(shieldMassKg(1370, 175, DEFAULTS.nShield, 230) / 1500, 1, 0.005);
    expect(shieldMassKg(1676, 175, 0.33, 100)).toBe(1676);
    // v0.24: Brayton pressure ratio at its optimum, radiator over the gas span: the pinned v0.21 masses on the v0.24 cycle and radiator move
    // the shield from 4.615 t, the fission system from 29.82 t, the slope from 25.46 kg/kW,
    // landed mass from 50.46 t, and the crossover from 2.077 kW.
    const base = simulate(V021_FISSION);
    expectRel(base.power.shieldMassKg / 1000, 4.699, 0.001);  // v0.25: shield at its separation, cable to the outpost
    expectRel(base.power.nuclearMassKg / 1000, 26.86, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    expectRel(base.power.nuclearSpecificKgPerKw, 20.76, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power
    expectRel(base.logistics.totalInfraMassKg / 1000, 46.68, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    expect(base.logistics.nMissions).toBe(1);
    // The crossover satisfies the scaled shield (and, since v0.25, the cable's fixed mass).
    const kw = base.power.pCritW / 1000;
    const beta = base.power.solarMassKg / (base.energy.gridPowerW / 1000);
    const pinned = { ...DEFAULTS, ...V021_FISSION };
    const shield = shieldMassKg(pinned.MshieldKg, shieldRefKwe(pinned), pinned.nShield, kw);
    // v0.27: the whole cable, designed for the crossover's power.
    const cable = cableMassKg(pinned, kw / lineEfficiency(pinned));
    expectRel(beta * kw, shield + cable + base.power.nuclearSpecificKgPerKw * kw, 1e-9);
    expectRel(kw, 2.761, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.33: storage and beaming at NASA's designs; v0.37: natural dust on the arrays
    // A fixed shield (nShield 0) is the v0.20 model's.
    expect(simulate({ ...V021_FISSION, nShield: 0 }).power.shieldMassKg).toBe(V021_FISSION.MshieldKg);
  });

  test("reusable landing pads by method (v0.36)", () => {
    // New and deliberate: one pad in each method; off by default.
    const off = simulate({});
    expect(off.sitePrep.padMassKg).toBe(0);
    expect(off.logistics.manifest.some((row) => row.subsystem === "landing pad construction" && row.massKg > 0)).toBe(false);
    const expected = { sintered: [73.7, 1675], gravel: [52.6, 2675], polymer: [17.75, 8991] } as const;
    for (const [padMethod, [days, kg]] of Object.entries(expected)) {
      const run = simulate({ nLandingPads: 1, padMethod: padMethod as SimParams["padMethod"] });
      expectRel(run.sitePrep.padDays, days, 0.002);
      expectRel(run.sitePrep.padMassKg, kg, 0.001);
      expectRel(run.logistics.totalInfraMassKg - off.logistics.totalInfraMassKg, kg, 0.001);
      expect(run.campaign.firstProductDay).toBe(Math.max(DEFAULTS.commissioningDays, run.sitePrep.padDays));
    }
    // Four times the power finishes inside commissioning, for 3.5 t more landed.
    const fast = simulate({ nLandingPads: 1, padPowerKw: 200 });
    expect(fast.campaign.firstProductDay).toBe(DEFAULTS.commissioningDays);
    expectRel(fast.sitePrep.padMassKg, 5200, 0.001);
    // Equipment is landed once; polymer is landed for every pad.
    const two = simulate({ nLandingPads: 2 });
    expect(two.sitePrep.padMassKg).toBe(simulate({ nLandingPads: 1 }).sitePrep.padMassKg);
    expectRel(two.sitePrep.padDays, 2 * 73.7, 0.002);
    // A pad takes every landing, so bare zones no longer run short.
    const heavy = { targetKgPerDay: 10000, nLandingZones: 1 };
    expect(warningIds(simulate({ ...heavy, nLandingPads: 1 })).has("landing-zones-short")).toBe(false);
    expect(warningIds(simulate({ site: "polar", targetKgPerDay: 100, nLandingPads: 1, padPowerKw: 100 })).has("pad-power")).toBe(true);
  });

  test("site preparation by the plant's own fleet (v0.35)", () => {
    // New and deliberate: landing zones, ejecta berms, and habitat cover; off by default.
    const off = simulate({});
    expect(off.sitePrep.movedKg).toBe(0);
    expect(off.sitePrep.days).toBe(0);
    const works = { nLandingZones: 1, tHabitatCoverM: 2.5 };
    const mre = simulate(works);
    expectRel(mre.sitePrep.zoneCutKg / 1000, 254.5, 0.001);
    expectRel(mre.sitePrep.landingBermKg / 1000, 196.4, 0.001);
    expectRel(mre.sitePrep.habitatCoverKg / 1000, 617.6, 0.001);
    // The zone's cut fills its berm and part of the cover, so the fleet moves the fill, not cut plus fill.
    expect(mre.sitePrep.movedKg).toBe(mre.sitePrep.landingBermKg + mre.sitePrep.habitatCoverKg);
    // Two excavators need 150 days, which delays payback; the polar plant's 17 finish inside commissioning.
    expectRel(mre.sitePrep.days!, 149.6, 0.001);
    expect(mre.campaign.firstProductDay).toBe(mre.sitePrep.days);
    expectRel(mre.campaign.paybackDays!, 360.4, 0.001);
    expect(mre.logistics.totalInfraMassKg).toBe(off.logistics.totalInfraMassKg);
    const polar = simulate({ ...works, site: "polar", chiIce: 0.05 });
    expectRel(polar.sitePrep.days!, 17.61, 0.001);
    expect(polar.campaign.firstProductDay).toBe(DEFAULTS.commissioningDays);
    // Ten extra 66 kg excavators buy the MRE plant's delay back for 0.66 t landed.
    const crewed = simulate({ ...works, nPrepExcavators: 10 });
    expect(crewed.campaign.firstProductDay).toBe(DEFAULTS.commissioningDays);
    expectRel(crewed.logistics.totalInfraMassKg - off.logistics.totalInfraMassKg, 660, 1e-6);
    // Alongside production only spare capacity digs, and nothing waits.
    const alongside = simulate({ ...works, sitePrepTiming: "alongside" });
    expect(alongside.campaign.firstProductDay).toBe(DEFAULTS.commissioningDays);
    expectRel(alongside.sitePrep.days!, 499.7, 0.001);
    // A large lander landing loosely needs a taller berm: 6.9 degrees for 9 m at 10 m accuracy, under the caution at 15 m.
    expect(warningIds(simulate({ ...works, dLanderM: 9, aLandingM: 10 })).has("landing-ejecta")).toBe(false);
    expect(warningIds(simulate({ ...works, dLanderM: 9, aLandingM: 15 })).has("landing-ejecta")).toBe(true);
    expect(warningIds(simulate({ targetKgPerDay: 10000, nLandingZones: 1 })).has("landing-zones-short")).toBe(true);
  });

  test("a reactor inside a regolith berm (v0.34)", () => {
    // New and deliberate: a third siting. Its shield stops shrinking past 200 m and grows as a surface one inside it.
    const landed = (patch: Partial<SimParams>) => simulate(patch).logistics.totalInfraMassKg / 1000;
    const berm = simulate({ fissionSiting: "berm", dSeparationKm: 0.2 });
    expectRel(berm.power.reactorEarthworkKg / 1000, 552.7, 0.001);
    expectRel(berm.excavation.reactorEarthworkDays, 101.6, 0.001);
    expect(berm.campaign.firstProductDay).toBe(berm.excavation.reactorEarthworkDays);
    expectRel(landed({ fissionSiting: "berm", dSeparationKm: 0.2 }), 52.66, 0.001);
    expectRel(simulate({ fissionSiting: "berm", dSeparationKm: 0.1 }).power.shieldMassKg / berm.power.shieldMassKg, 2 ** DEFAULTS.nShieldDistance, 0.001);
    expectRel(fissionShieldKg({ ...DEFAULTS, fissionSiting: "berm", dSeparationKm: 2 }, 175), DEFAULTS.MshieldBermKg, 1e-12);
    // Never the lightest: burial needs a lighter shield and a tenth of the digging.
    for (const targetKgPerDay of [100, 1000, 10000]) {
      expect(landed({ targetKgPerDay, fissionSiting: "berm", dSeparationKm: 0.2 }))
        .toBeGreaterThan(landed({ targetKgPerDay, fissionSiting: "buried", dSeparationKm: 0.1 }));
    }
    // It beats a surface reactor only at the largest plants.
    expectRel(landed({ targetKgPerDay: 10000, fissionSiting: "berm", dSeparationKm: 0.2 }), 449.9, 0.001);
    expectRel(landed({ targetKgPerDay: 10000, dSeparationKm: 0.85 }), 453.8, 0.001);
  });

  test("a Brayton converter designed once, its gas cooler, and its radiator's plumbing (v0.42)", () => {
    // New and deliberate: the gas cooler comes from its effectiveness, the radiator is panels plus pumps and
    // ducts, and a reactor run below its converters' design temperature needs more of them.
    const base = simulate({});
    expect(base.power.converterOutputFraction).toBe(1);
    expectRel(base.power.radiatorHotK, 521.2, 0.001);
    expectRel(base.power.radiatorMassKg, 9164, 0.001);
    expectRel(base.logistics.totalInfraMassKg / 1000, 51.75, 0.001);
    // 100 K cooler: 74% of the power from each converter, and 7 t more to land. 250 K: 36%, and 34 t.
    const cooler = simulate({ dTBraytonDerateK: 100 });
    expectRel(cooler.power.converterOutputFraction, 0.7438, 0.001);
    expectRel(cooler.logistics.totalInfraMassKg / 1000, 58.51, 0.001);
    const cold = simulate({ dTBraytonDerateK: 250 });
    expectRel(cold.power.converterOutputFraction, 0.3594, 0.001);
    expectRel(cold.logistics.totalInfraMassKg / 1000, 86.04, 0.001);
    expect(cold.logistics.nMissions).toBe(2);
    expect(cold.energy.gridPowerW).toBe(base.energy.gridPowerW);
    // Converters designed for the cooler reactor are lighter than converters run off their design.
    expect(simulate({ Tsource: 900 }).power.nuclearMassKg).toBeLessThan(cold.power.nuclearMassKg);
    // It is a Brayton's input only.
    const stirling = { fissionConverter: "stirling" as const, Tsource: 1050, Tsink: 500 };
    expect(simulate({ ...stirling, dTBraytonDerateK: 250 }).power).toEqual(simulate(stirling).power);
    // Water heat pipes end near 556 K; a hotter radiator says so, and only when fission is the source.
    expect(warningIds(base)).not.toContain("radiator-heat-pipes");
    const te = { fissionConverter: "thermoelectric" as const, Tsource: 1250, Tsink: 750 };
    expect(simulate(te).warnings.find((w) => w.id === "radiator-heat-pipes")?.severity).toBe("info");
  });

  test("a reactor behind terrain, and the converters' own cooling (v0.41)", () => {
    // New and deliberate: a reactor hidden by a hill or a depression keeps only the shield its own equipment
    // needs, and the converters at both ends of the cable pay for their radiators and control power.
    expect(DEFAULTS.fissionSiting).toBe("surface");
    const base = simulate({});
    expectRel(base.power.converterRadiatorM2, 175.1, 0.001);
    expectRel(base.power.converterRadiatorKg, 1786, 0.001);
    expectRel(base.power.converterRadiatorKg, base.power.converterRadiatorM2 * DEFAULTS.kConverterRadiatorKgPerM2, 1e-12);
    // DC loses three times as much in its converters and now pays to cool them.
    expectRel(simulate({ cableForm: "dc" }).power.converterRadiatorKg, 5784, 0.001);
    const landed = (input: Partial<SimParams>) => simulate(input).logistics.totalInfraMassKg / 1000;
    const hidden = simulate({ fissionSiting: "terrain" });
    expectRel(hidden.power.terrainClearKm, 0.6810, 0.001);
    expectRel(hidden.power.shieldMassKg, DEFAULTS.MshieldTerrainKg * (hidden.power.fissionThermalW / 1000 / DEFAULTS.QshieldRefKwt) ** DEFAULTS.nShield, 1e-12);
    expect(hidden.power.reactorEarthworkKg).toBe(0);
    expectRel(landed({ fissionSiting: "terrain" }), 49.84, 0.001);
    // At each siting's own best separation it is the lightest, except for a very large plant, whose reactor
    // needs more distance than its cable is worth.
    expectRel(landed({ fissionSiting: "terrain", dSeparationKm: 0.7 }), 49.36, 0.001);
    expectRel(landed({ fissionSiting: "buried", dSeparationKm: 0.1 }), 51.20, 0.001);
    expectRel(landed({ site: "polar", chiIce: 0.05, fissionSiting: "terrain", dSeparationKm: 0.35 }), 21.40, 0.001);
    expectRel(landed({ site: "polar", chiIce: 0.05, dSeparationKm: 1.9 }), 22.53, 0.001);
    expectRel(landed({ targetKgPerDay: 10000, fissionSiting: "buried", dSeparationKm: 0.1 }), 446.0, 0.001);
    // Closer than the terrain alone allows, the crew still needs a shield, never more than a surface one.
    const near = simulate({ fissionSiting: "terrain", dSeparationKm: 0.3 });
    expect(warningIds(near).has("terrain-too-close")).toBe(true);
    expect(warningIds(hidden).has("terrain-too-close")).toBe(false);
    expect(near.power.shieldMassKg).toBeGreaterThan(hidden.power.shieldMassKg);
    expect(near.power.shieldMassKg).toBeLessThan(simulate({ dSeparationKm: 0.3 }).power.shieldMassKg);
    const huge = { targetKgPerDay: 10000 };
    expect(simulate({ ...huge, fissionSiting: "terrain" }).power.shieldMassKg).toBeLessThanOrEqual(simulate(huge).power.shieldMassKg);
    // Past the horizon a surface siting is told the ground helps; a hidden one already counts it.
    expect(warningIds(simulate({ dSeparationKm: 3 })).has("outpost-beyond-horizon")).toBe(true);
    expect(warningIds(simulate({ dSeparationKm: 3, fissionSiting: "terrain" })).has("outpost-beyond-horizon")).toBe(false);
    // Electronics cannot radiate to surroundings hotter than themselves.
    expect(warningIds(simulate({ TConverterK: 300, Tenv: 320 })).has("converter-radiator-temperature")).toBe(true);
  });

  test("power conversion strings, each with its fixed mass (v0.31)", () => {
    // New and deliberate: the plant's conversion runs in power strings, Mason 2025's four at 25% by default,
    // each carrying a fixed mass whatever its power; spare capacity carries its own conversion and radiator.
    expect(DEFAULTS.powerStrings).toBe("4x25");
    expect(powerStrings(DEFAULTS)).toEqual({ strings: 4, capacity: 1 });
    const base = simulate({});
    expect(base.power.stringFixedKg).toBe(4 * DEFAULTS.mStringBraytonKg);
    expect(base.power.stringFixedKg).toBe(1032);  // v0.32: the string mass refit at Mason 2025's own efficiencies; v0.42: and with the radiator's pumps and ducts
    expectRel(base.logistics.totalInfraMassKg / 1000, 51.75, 0.001);  // v0.32: Stirling fraction of Carnot with temperature, string masses refit
    // Fewer, larger strings are lighter: two at 50%, and Mason 2006's single unit.
    expectRel(simulate({ powerStrings: "2x50" }).logistics.totalInfraMassKg / 1000, 51.21, 0.001);  // v0.32: Stirling fraction of Carnot with temperature, string masses refit
    expectRel(simulate({ powerStrings: "1x100" }).logistics.totalInfraMassKg / 1000, 50.95, 0.001);
    // Full redundancy doubles the installed conversion and radiator: 17 t at the default plant.
    const spare = simulate({ powerStrings: "2x100" });
    expectRel(spare.power.radiatorM2, 2 * simulate({ powerStrings: "2x50" }).power.radiatorM2, 1e-12);
    expectRel(spare.logistics.totalInfraMassKg / 1000, 68.45, 0.001);
    // A Stirling string carries less fixed mass than a Brayton's turbomachinery.
    expect(simulate({ fissionConverter: "stirling" }).power.stringFixedKg).toBe(4 * DEFAULTS.mStringStirlingKg);
    // The strings' fixed mass raises the solar/nuclear crossover.
    expectRel(base.power.pCritW / 1000, 3.905, 0.001);  // v0.32: Stirling fraction of Carnot with temperature, string masses refit; v0.33: storage and beaming at NASA's designs; v0.37: natural dust on the arrays
    expectRel(simulate({ site: "polar", craterSupply: "beam" }).power.pCritW / 1000, 2.454, 0.001);  // v0.32: Stirling fraction of Carnot with temperature, string masses refit; v0.33: storage and beaming at NASA's designs; v0.37: natural dust on the arrays
    // An unsupported layout resets to the default and says so.
    const reset = simulate({ powerStrings: "3x33" } as unknown as Partial<SimParams>);
    expect(reset.power.stringFixedKg).toBe(base.power.stringFixedKg);
    expect(warningIds(reset).has("param-clamped")).toBe(true);
    // Inherited object keys are not layouts either.
    for (const inherited of ["toString", "constructor", "__proto__"]) {
      const run = simulate({ powerStrings: inherited } as unknown as Partial<SimParams>);
      expect(run.logistics.totalInfraMassKg).toBe(base.logistics.totalInfraMassKg);
      expect(warningIds(run).has("param-clamped")).toBe(true);
    }
  });

  test("the reactor's excavation and the transmission converters (v0.30)", () => {
    // New and deliberate: the converters at each end of the cable (Mason 2006, Oleson 2022) are charged,
    // AC becomes the default, the fission masses are refit to keep Mason 2001's marginal masses, and a
    // buried reactor's hole is dug by the fleet before the first product.
    const { sending, receiving } = converterEfficiencies(DEFAULTS);
    expect(sending).toBe(DEFAULTS.etaTransformer);
    expectRel(receiving, DEFAULTS.etaTransformer * DEFAULTS.etaPowerDistribution, 1e-12);
    expectRel(lineEfficiency(DEFAULTS), sending * (1 - 0.0167) * receiving, 1e-12);
    expectRel(lineEfficiency(DEFAULTS), 0.9293, 0.001);
    // A Stirling, or a DC line, needs a rectifier and a switching stage at the reactor.
    const rectified = DEFAULTS.etaRectifier * DEFAULTS.etaDcDcConverter;
    expect(converterEfficiencies({ ...DEFAULTS, fissionConverter: "stirling" }).sending).toBe(rectified);
    const dcEnds = converterEfficiencies({ ...DEFAULTS, cableForm: "dc" });
    expect(dcEnds.sending).toBe(rectified);
    expectRel(dcEnds.receiving, DEFAULTS.etaDcDcConverter * DEFAULTS.etaPowerDistribution, 1e-12);
    const base = simulate({});
    expectRel(base.power.converterLossW / 1000, 60.90, 0.001);
    const sentW = (base.energy.gridPowerW + DEFAULTS.PControlKw * 1000) / lineEfficiency(DEFAULTS);
    expectRel(base.power.cableLossW + base.power.converterLossW, sentW - base.energy.gridPowerW, 1e-9);
    expectRel(base.logistics.totalInfraMassKg / 1000, 51.75, 0.001);  // v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    // DC now costs the default plant 2.7 t: its converters lose three times as much.
    const dc = simulate({ cableForm: "dc" });
    expectRel(dc.power.converterLossW / 1000, 197.2, 0.001);
    expectRel(dc.logistics.totalInfraMassKg / 1000, 58.31, 0.001);  // v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    // The 1 kHz AC conductor is thicker than its 2.7 mm skin depth; it is noted, not charged.
    expectRel(base.power.cableRadiusToSkinDepth, 1.847, 0.001);
    expect(base.warnings.filter((w) => w.id === "cable-skin-effect").map((w) => w.severity)).toEqual(["info"]);
    expect(dc.power.cableRadiusToSkinDepth).toBe(0);
    expect(warningIds(simulate({ site: "polar" })).has("cable-skin-effect")).toBe(false);
    // Mason 2006's 2 m by 4 m hole at the shield's reference heat, grown with the plug shield above it.
    const holeRef = reactorEarthworkKg({ ...DEFAULTS, fissionSiting: "buried" }, DEFAULTS.QshieldRefKwt);
    expectRel(holeRef, DEFAULTS.rhoReg * Math.PI * 4, 1e-12);
    expect(reactorEarthworkKg(DEFAULTS, 1000)).toBe(0);
    const buried = simulate({ fissionSiting: "buried", dSeparationKm: 0.1 });
    expectRel(buried.power.reactorEarthworkKg / 1000, 64.29, 0.001);
    expectRel(buried.excavation.reactorEarthworkDays, 11.82, 0.001);
    // The default fleet digs it inside commissioning; with a two-day commissioning it sets the first product.
    expect(buried.campaign.firstProductDay).toBe(DEFAULTS.commissioningDays);
    const short = simulate({ fissionSiting: "buried", dSeparationKm: 0.1, commissioningDays: 2 });
    expect(short.campaign.firstProductDay).toBe(short.excavation.reactorEarthworkDays);
    // At the pole the fleet digs the hole, then strips the first overburden.
    const polar = simulate({ site: "polar", fissionSiting: "buried", dSeparationKm: 0.1, commissioningDays: 2 });
    expectRel(polar.campaign.firstProductDay, polar.excavation.reactorEarthworkDays + polar.excavation.initialStripDays, 1e-12);
    // A solar plant digs no hole, and a surface reactor needs none.
    const solar = simulate({ site: "polar", craterSupply: "beam", targetKgPerDay: 10, fissionSiting: "buried", kLaserKgPerKw: 5 });
    expect(solar.power.architecture).toBe("solar");
    expect(solar.excavation.reactorEarthworkDays).toBe(0);
    expect(base.excavation.reactorEarthworkDays).toBe(0);
  });

  test("the reactor's line-of-sight horizon (v0.29)", () => {
    // New and deliberate: a diagnostic only. The horizon between the reactor's core and the outpost over a
    // smooth Moon, Barth & Pike's 2.4 km for a crew member's eyes; no mass depends on it.
    const base = simulate({});
    expectRel(base.power.horizonKm, Math.sqrt(2 * 1_737_400 * 1.7) / 1000, 1e-12);
    expectRel(base.power.horizonKm, 2.430, 0.001);
    expect(horizonKm(DEFAULTS)).toBe(base.power.horizonKm);
    expect(base.warnings.some((w) => w.id === "outpost-beyond-horizon")).toBe(false);
    // Beyond it the shield is still charged in full, and the plant is told so.
    const far = simulate({ dSeparationKm: 3 });
    const beyond = far.warnings.find((w) => w.id === "outpost-beyond-horizon");
    expect(beyond?.severity).toBe("info");
    expect(far.power.shieldMassKg).toBe(fissionShieldKg({ ...DEFAULTS, dSeparationKm: 3 }, far.power.fissionThermalW / 1000));
    // A reactor raised on its lander deck sees farther; a buried one sits at the surface whatever its height.
    expectRel(simulate({ hReactorM: 4 }).power.horizonKm, 6.158, 0.001);
    expect(simulate({ fissionSiting: "buried", hReactorM: 4 }).power.horizonKm).toBe(base.power.horizonKm);
    // No mass moves with either height.
    const raised = simulate({ hReactorM: 10, hOutpostM: 20 });
    expect(raised.logistics.totalInfraMassKg).toBe(base.logistics.totalInfraMassKg);
    // A solar plant has no reactor to see.
    expect(simulate({ site: "polar", craterSupply: "beam", targetKgPerDay: 10, kLaserKgPerKw: 5 }).power.architecture).toBe("solar");
    expect(simulate({ site: "polar", craterSupply: "beam", targetKgPerDay: 10, dSeparationKm: 3, kLaserKgPerKw: 5 }).warnings.some((w) => w.id === "outpost-beyond-horizon")).toBe(false);
  });

  test("AC transmission (v0.28)", () => {
    // New and deliberate: a three-phase AC cable, insulated for its peak voltage to ground, held to the same
    // peak as the DC line. The fixed mass per km is refitted to Mason's 3 kVac cable.
    // v0.30: with the converters at each end charged, AC is the default and DC the alternative.
    expect(DEFAULTS.cableForm).toBe("ac");
    const dc = simulate({ cableForm: "dc" });
    const ac = simulate({});
    expectRel(ac.power.cableVoltageV, (DEFAULTS.VCableMaxV * 0.5) / Math.sqrt(2 / 3), 1e-12);
    expectRel(ac.power.cableVoltageV, 4899, 0.001);
    expectRel(ac.power.cableMassKg, 1163, 0.001);  // v0.30: converters at each end of the cable, AC by default
    // Both lines lose the same share of the power they carry.
    for (const [run, form] of [[ac, "ac"], [dc, "dc"]] as const) {
      const carriedW = cableInputKw({ ...DEFAULTS, cableForm: form }, run.energy.gridPowerW / 1000 + DEFAULTS.PControlKw) * 1000;
      expectRel(run.power.cableLossW / carriedW, DEFAULTS.fCableLossPerKm * DEFAULTS.dSeparationKm, 1e-12);
    }
    expectRel(ac.logistics.totalInfraMassKg / 1000, 51.75, 0.001);  // v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    expectRel(dc.logistics.totalInfraMassKg / 1000, 58.31, 0.001);  // v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    // The same peak voltage to ground means the same insulation thickness on both lines.
    const sentKw = (dc.energy.gridPowerW + dc.power.cableLossW) / 1000;
    expectRel(cableDesign({ ...DEFAULTS, cableForm: "ac" }, sentKw).insulationM, cableDesign({ ...DEFAULTS, cableForm: "dc" }, sentKw).insulationM, 1e-12);
    expectRel(simulate({ targetKgPerDay: 10000 }).logistics.totalInfraMassKg / 1000, 454.1, 0.001);  // v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass
    // An unsupported form resets to the default and says so.
    const reset = simulate({ cableForm: "hvdc" } as unknown as Partial<SimParams>);
    expect(reset.power.cableMassKg).toBe(ac.power.cableMassKg);
    expect(reset.warnings.some((w) => w.id === "param-clamped")).toBe(true);
  });

  test("the cable's voltage designed for its power (v0.27)", () => {
    // New and deliberate: the cable's voltage minimizes conductor, insulation, and jacket mass for the
    // power it carries, capped at VCableMaxV, in place of v0.25's fixed 3 kV conductor.
    // v0.30: written for the DC line, which is no longer the default.
    const dc = { ...DEFAULTS, cableForm: "dc" as const };
    const base = simulate(dc);
    expect(base.power.cableVoltageV).toBe(DEFAULTS.VCableMaxV);
    expect(DEFAULTS.VCableMaxV).toBe(8000);
    expectRel(base.power.cableMassKg, 760, 0.001);  // v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default
    const sentKw = cableInputKw(dc, base.energy.gridPowerW / 1000 + DEFAULTS.PControlKw);
    const design = cableDesign(dc, sentKw);
    expectRel(design.conductorKgPerKm, 316.3, 0.001);  // v0.30: converters at each end of the cable, AC by default
    expectRel(design.insulationKgPerKm, 117.2, 0.001);  // v0.30: converters at each end of the cable, AC by default
    expectRel(design.jacketKgPerKm, 87.1, 0.001);  // v0.30: converters at each end of the cable, AC by default
    const designed = design.conductorKgPerKm + design.insulationKgPerKm + design.jacketKgPerKm;
    expectRel(base.power.cableMassKg, DEFAULTS.dSeparationKm * (DEFAULTS.kCableKgPerKm + designed), 1e-12);
    expectRel(base.logistics.totalInfraMassKg / 1000, 58.31, 0.001);  // v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    // Below the cap a small plant's cable runs at its own optimum.
    expect(cableDesign(dc, 40).voltageV).toBeLessThan(DEFAULTS.VCableMaxV);
    // The cap binds a megawatt plant: uncapped it would run near 18 kV; at v0.25's 3 kV it is 3.3 times heavier.
    const uncapped = simulate({ ...dc, VCableMaxV: 30000 }).power;
    expectRel(uncapped.cableVoltageV, 18318, 0.001);  // v0.30: converters at each end of the cable, AC by default
    expect(uncapped.cableMassKg).toBeLessThan(base.power.cableMassKg);
    expectRel(simulate({ ...dc, VCableMaxV: 3000 }).power.cableMassKg, 2791, 0.001);  // v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default
  });

  test("a buried fission reactor (v0.26)", () => {
    // New and deliberate: a buried reactor's shield is FSP 2008's 1,676 kg emplaced shield, grown with
    // heat and independent of separation. Surface siting stays the default, and the default plant does not move.
    expectRel(simulate({}).logistics.totalInfraMassKg / 1000, 51.75, 0.001);  // v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    const buried = { fissionSiting: "buried" as const, dSeparationKm: 0.1 };
    const base = simulate(buried);
    expectRel(base.power.shieldMassKg, 4768, 0.001);  // v0.30: converters at each end of the cable, AC by default
    expectRel(base.power.cableMassKg, 114.9, 0.002);  // v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default
    expectRel(base.power.cableLossW / 1000, 1.78, 0.01);  // v0.30: converters at each end of the cable, AC by default
    expectRel(base.power.nuclearMassKg / 1000, 31.37, 0.001);  // v0.27: cable voltage designed for its power; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    expectRel(base.logistics.totalInfraMassKg / 1000, 51.20, 0.001);  // v0.27: cable voltage designed for its power; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    // Separation no longer sizes the shield, so a buried reactor is lightest next to the outpost.
    const heatKw = base.power.fissionThermalW / 1000;
    expect(fissionShieldKg({ ...DEFAULTS, ...buried, dSeparationKm: 2 }, heatKw)).toBe(fissionShieldKg({ ...DEFAULTS, ...buried }, heatKw));
    expect(base.logistics.totalInfraMassKg).toBeLessThan(simulate({ ...buried, dSeparationKm: 0.5 }).logistics.totalInfraMassKg);
    // A 10 t/day plant saves most of its cable (20.7 t at v0.26's 3 kV; 3.7 t since v0.27).
    expectRel(simulate({ ...buried, targetKgPerDay: 10000 }).logistics.totalInfraMassKg / 1000, 446.0, 0.001);  // v0.27: cable voltage designed for its power; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass
    // An unsupported siting resets to the surface and says so.
    const reset = simulate({ fissionSiting: "underground" } as unknown as Partial<SimParams>);
    expect(reset.power.shieldMassKg).toBe(simulate({}).power.shieldMassKg);
    expect(reset.warnings.some((w) => w.id === "param-clamped")).toBe(true);
  });

  test("the fission shield and cable with separation (v0.25)", () => {
    // New and deliberate: the shield is Mason 2025's 1,370 kg at 1 km and goes as separation^-0.97,
    // and a cable to the outpost is charged by its length, with a conductor sized for its loss.
    const base = simulate({});
    expectRel(base.power.shieldMassKg, 3917, 0.001);  // v0.30: converters at each end of the cable, AC by default
    expectRel(base.power.cableMassKg, 1163, 0.001);  // v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default
    // v0.27 retired v0.25's fixed 3 kV conductor (2.026 kg per kW and km): the cable is designed at its cap.
    // v0.30: the cable carries what the reactor's converter sends, and loses 1.67% of it per km.
    const sentKw = cableInputKw(DEFAULTS, base.energy.gridPowerW / 1000 + DEFAULTS.PControlKw);
    expect(cableDesign(DEFAULTS, sentKw).voltageV).toBe(base.power.cableVoltageV);
    expectRel(base.power.cableLossW / (sentKw * 1000), 0.0167, 1e-12);
    expectRel(base.power.nuclearMassKg / 1000, 31.93, 0.001);  // v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    expectRel(base.logistics.totalInfraMassKg / 1000, 51.75, 0.001);  // v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    // Half the separation nearly doubles the shield; the cable halves.
    const near = simulate({ dSeparationKm: 0.5 }).power;
    expectRel(near.shieldMassKg / base.power.shieldMassKg, 2 ** 0.97, 0.005);
    expect(near.cableMassKg).toBeLessThan(base.power.cableMassKg / 2);
    // The lightest separation falls with plant size, as Mason 2001's optimized separations do.
    // v0.27: with the cable designed for its power, about 1.75 km for the default plant (1.15 km at
    // v0.25's 3 kV), 1 km at 10 t/day (0.6 km), and 2 km at the pole (1.5 km).
    const landed = (params: Partial<SimParams>, km: number) => simulate({ ...params, dSeparationKm: km }).logistics.totalInfraMassKg;
    expect(landed({}, 1.75)).toBeLessThan(Math.min(landed({}, 1.25), landed({}, 2.25)));
    const big = { targetKgPerDay: 10000 };
    expect(landed(big, 1)).toBeLessThan(Math.min(landed(big, 0.7), landed(big, 1.4)));
    const polar = { site: "polar" as const };
    expect(landed(polar, 2)).toBeLessThan(Math.min(landed(polar, 1.5), landed(polar, 2.5)));
  });

  test("the Brayton cycle at its best pressure ratio, and the radiator over the gas span (v0.24)", () => {
    // New and deliberate: the cycle runs at its best pressure ratio, and the radiator
    // spans the gas cooler instead of sitting at the compressor inlet.
    const cycle = braytonCycle(DEFAULTS);
    expectRel(cycle.pressureRatio, 1.866, 0.001);
    expectRel(cycle.coolerInletK, 576.0, 0.001);
    const held = braytonCycleAt(DEFAULTS, 2.0);
    expect(held.netWorkK / held.heatInK).toBeLessThan(cycle.netWorkK / cycle.heatInK);
    const span = radiatorTemperaturesK(DEFAULTS);
    expectRel(span.coldK, 394.556984252, 1e-12);
    expectRel(span.hotK, 521.2, 0.001);
    const base = simulate({});
    expectRel(base.power.radiatorEffectiveK, 449.3, 0.001);
    expectRel(base.power.radiatorM2, 2037, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.30: converters at each end of the cable, AC by default
    expectRel(base.power.radiatorMassKg / 1000, 9.164, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.30: converters at each end of the cable, AC by default
    const rejectedW =
      base.power.fissionThermalW - base.energy.gridPowerW - base.power.cableLossW - base.power.converterLossW;
    expectRel(base.power.radiatorM2 * radiatorFluxWPerM2(DEFAULTS), rejectedW, 1e-9);
    // The lightest radiator cold end, against Mason 2006's 400 K and 380 K.
    const at = (params: Partial<SimParams>) => simulate(params).power.nuclearMassKg;
    // v0.30: the refit's lighter reactor moves the optimum from near 414 K to near 420 K.
    // v0.42: the gas cooler from its effectiveness runs the radiator warmer, and moves it to near 374 K;
    // Mason's 400 K costs 1% more. With a 900 K reactor it is near 342 K.
    expect(at({ Tsink: 374 })).toBeLessThan(Math.min(at({ Tsink: 360 }), at({ Tsink: 388 })));
    expect(at({ Tsink: 400 }) / at({ Tsink: 374 })).toBeLessThan(1.015);
    expect(at({ Tsource: 900, Tsink: 342 })).toBeLessThan(Math.min(at({ Tsource: 900, Tsink: 330 }), at({ Tsource: 900, Tsink: 355 })));
    // A Stirling radiator still sits at its cold end.
    expect(simulate({ fissionConverter: "stirling" }).power.radiatorEffectiveK).toBe(DEFAULTS.Tsink);
    // A radiator loop that reaches its environment cannot reject heat.
    const cold = simulate({ Tenv: 400 });
    expect(cold.warnings.filter((w) => w.id === "radiator-temperature").map((w) => w.severity)).toEqual(["alarm"]);
  });

  test("fission defaults calibrated to NASA's surface Brayton studies (v0.19)", () => {
    // New and deliberate: Mason 2006's 50 kWe lunar Brayton design point
    // (1150/400 K, 26.3%), NASA FSP's 1676 kg buried shield, and a slope set to
    // Mason 2001's 29.25 kg/kWe marginal surface mass, split as FSP's.
    // v0.24: Brayton pressure ratio at its optimum, radiator over the gas span: the radiator spans the gas cooler, so with
    // the pinned v0.20 masses it moves from 3,124 m^2 and 12.09 t, the slope from 29.24 kg/kW,
    // the fission system from 30.63 t, and landed mass from 51.26 t. The design point holds.
    const base = simulate(V020_FISSION);
    expectRel(base.power.fissionThermalW / (base.energy.gridPowerW + base.power.cableLossW), 1 / 0.2630, 0.001);
    expectRel(base.power.radiatorM2, 1947, 0.001);  // v0.25: shield at its separation, cable to the outpost
    expectRel(base.power.radiatorMassKg / 1000, 7.535, 0.001);  // v0.25: shield at its separation, cable to the outpost
    expectRel(base.power.nuclearSpecificKgPerKw, 24.62, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power
    expectRel(base.power.nuclearMassKg / 1000, 27.81, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    expectRel(base.logistics.totalInfraMassKg / 1000, 47.64, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    expect(base.logistics.nMissions).toBe(1);
    // v0.19's disclosed 570 K optimum belonged to the fixed fraction of Carnot;
    // v0.20 replaced it with the Brayton cycle (see the v0.20 test).
  });

  test("fission efficiency from the Brayton cycle (v0.20)", () => {
    // New and deliberate: a recuperated closed Brayton cycle with Fuller 2010's
    // components and a 5% loop pressure loss fitted to Mason 2006's 26.3% at 1150/400 K.
    // v0.24: Brayton pressure ratio at its optimum, radiator over the gas span: the 5.15% loss is refitted at the best pressure ratio, so
    // 26.27% becomes 26.30%, and Mason's unfitted 900/380 K point moves from 15.47% to 16.62% (15.6%).
    expectRel(fissionEfficiency(DEFAULTS), 0.2630, 0.001);
    expectRel(fissionEfficiency({ ...DEFAULTS, Tsource: 900, Tsink: 380 }), 0.1662, 0.001);
    // The radiator-temperature optimum moves from v0.19's 570 K to near 420 K,
    // against Mason's 400 K, because a warmer cold end now costs the cycle its work.
    const at = (Tsink: number) => simulate({ ...V020_FISSION, Tsink }).power.nuclearMassKg;
    // v0.24: Brayton pressure ratio at its optimum, radiator over the gas span: it moves to near 414 K, and a 570 K radiator
    // costs less than the 3 times v0.20 charged, since the radiator now runs warmer than its cold end.
    // v0.42: with the gas cooler from its effectiveness, near 390 K.
    expect(at(390)).toBeLessThan(at(375));
    expect(at(390)).toBeLessThan(at(405));
    expect(at(570)).toBeGreaterThan(1.8 * at(390));
    expectRel(at(420) / 1000, 28.13, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    // Above about 600 K the default cycle makes no net work, and says so.
    // An alarm only when the plant runs on fission; with solar selected it is a caution.
    const dead = simulate({ ...V020_FISSION, Tsink: 650 });
    expect(dead.power.architecture).toBe("solar");
    expect(dead.warnings.find((w) => w.id === "fission-no-net-work")?.severity).toBe("caution");
    const forced = simulatePower({ ...DEFAULTS, ...V020_FISSION, Tsink: 650 }, dead.energy.gridPowerW, undefined, "nuclear");
    expect(forced.warnings.find((w) => w.id === "fission-no-net-work")?.severity).toBe("alarm");
    expect(warningIds(simulate(V020_FISSION))).not.toContain("fission-no-net-work");
  });

  test("the fission radiator is charged by its area (v0.17)", () => {
    // New and deliberate: fission mass is shield + alphaSpecific per kW +
    // kRadiatorKgPerM2 per m^2 of radiator. alphaSpecific drops from 30 to
    // 28 kg/kW, the share the default 600 K radiator carried, so the default
    // moves by 0.02 kg/kW.
    const base = simulate(V018_FISSION);
    expectRel(base.power.radiatorM2, 537.1, 0.001);  // v0.25: shield at its separation, cable to the outpost
    expectRel(base.power.radiatorMassKg / 1000, 2.079, 0.001);  // v0.25: shield at its separation, cable to the outpost
    expectRel(base.power.nuclearSpecificKgPerKw, 30.49, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power
    expectRel(base.power.nuclearMassKg / 1000, 33.70, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    expectRel(base.logistics.totalInfraMassKg / 1000, 53.52, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    // The 400 K case's 7.4 t radiator and 33.18 t fission system (v0.18) belonged to the
    // fixed-fraction-of-Carnot efficiency; v0.20 retired them with it. A colder radiator
    // is still charged by its area.
    const cold = simulate({ ...V018_FISSION, Tsink: 400 });
    expect(cold.power.radiatorM2).toBeGreaterThan(base.power.radiatorM2);
    expectRel(cold.power.radiatorMassKg, 3.87 * cold.power.radiatorM2, 1e-12);
  });

  test("the fission reactor is charged on its heat (v0.18)", () => {
    // New and deliberate: alphaSpecific (kg/kWe) is split into the reactor per
    // kW of heat and conversion per kW of output, in NASA FSP's proportion and
    // at the old 28 kg/kWe at the default 27.5% efficiency.
    const base = simulate(V018_FISSION);
    expectRel(base.power.fissionThermalW / 1e6, 3.815, 0.001);  // v0.25: shield at its separation, cable to the outpost
    expectRel(V018_FISSION.kReactorKgPerKwt * (base.power.fissionThermalW / 1000) / 1000, 14.76, 0.001);  // v0.25: shield at its separation, cable to the outpost
    expectRel(base.power.nuclearMassKg / 1000, 33.70, 0.001);  // v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    // The power trade's slope: reactor on the heat, conversion on the output, radiator on its area.
    for (const run of [base, simulate({ ...V018_FISSION, Tsink: 400 })]) {
      const kw = run.energy.gridPowerW / 1000;
      // v0.25: conversion on the sent power, which covers the cable's loss.
      // v0.27: the cable leaves the slope and is charged on its own.
      const sentKw = kw + run.power.cableLossW / 1000;
      const slope =
        V018_FISSION.kReactorKgPerKwt * (run.power.fissionThermalW / 1000) / kw +
        V018_FISSION.kConversionKgPerKwe * sentKw / kw +
        3.87 * run.power.radiatorM2 / kw;
      expectRel(run.power.nuclearSpecificKgPerKw, slope, 1e-9);
    }
    // The 520 K optimum belonged to the fixed-fraction-of-Carnot efficiency; v0.20
    // retired it, and the v0.20 test pins the Brayton cycle's optimum instead.
  });

  test("sizing the plant to its refuelling demand (v0.16)", () => {
    // New and deliberate: sizeToDemand finds the smallest target at which every
    // component the plant makes meets the lander's demand. simulate() does not
    // change, so no earlier anchor moves.
    const crew = { refuelDemand: "lander" } as const;
    const crewSize = sizeToDemand(crew)!;
    expectRel(crewSize.targetKgPerDay, 111.14, 0.001);
    const crewSized = simulate({ ...crew, targetKgPerDay: crewSize.targetKgPerDay });
    expectRel(crewSized.logistics.totalInfraMassKg / 1000, 15.96, 0.001);  // v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    // A right-sized plant for one crewed sortie a year still does not pay back.
    expectRel(crewSized.campaign.returnRatio, 0.9107, 0.001);  // v0.21: shield scales with power; v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.31: four power strings, each with its fixed mass
    expect(crewSized.campaign.paysBackInCampaign).toBe(false);
    // At the pole the hydrogen sets the size; it pays back on the campaign's
    // last sortie, where 1 t/day never did.
    const polar = { site: "polar", chiIce: 0.05, polarProduct: "propellant", refuelDemand: "lander" } as const;
    const polarSize = sizeToDemand(polar)!;
    expect(polarSize.limitedBy).toBe("hydrogen");
    expectRel(polarSize.targetKgPerDay, 166.71, 0.001);
    const polarSized = simulate({ ...polar, targetKgPerDay: polarSize.targetKgPerDay });
    expectRel(polarSized.logistics.totalInfraMassKg / 1000, 22.64, 0.001);  // v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    expectRel(polarSized.campaign.returnRatio, 1.0263, 0.001);  // v0.21: shield scales with power; v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.31: four power strings, each with its fixed mass
    expect(polarSized.campaign.paybackDays).toBe(polarSized.campaign.campaignEndDay);
    expect(simulate(polar).campaign.paysBackInCampaign).toBe(false);
    // Twenty sorties a year need 3.3 t/day: three landings and a lower return, but more saved.
    const busy = { ...polar, sortiesPerYear: 20 };
    const busySized = simulate({ ...busy, targetKgPerDay: sizeToDemand(busy)!.targetKgPerDay });
    expectRel(busySized.production.targetKgPerDay, 3334.3, 0.001);
    expect(busySized.logistics.nMissions).toBe(3);
    expectRel(busySized.campaign.returnRatio, 5.323, 0.001);  // v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.25: shield at its separation, cable to the outpost
    expect(busySized.campaign.netLeoMassKg).toBeGreaterThan(simulate(busy).campaign.netLeoMassKg);
  });

  test("the initial overburden strip runs alongside commissioning (v0.15)", () => {
    // New and deliberate: before the first ore the whole fleet strips the cover
    // over the first stripAheadDays of mining. At the defaults the polar strip
    // (11.5 days) and the basalt strip (15.7) finish inside commissioning, so
    // no earlier number moves.
    const polar = simulate({ site: "polar", chiIce: 0.05 });
    expectRel(polar.excavation.initialStripDays, 11.54, 0.001);
    expect(polar.campaign.firstProductDay).toBe(DEFAULTS.commissioningDays);
    expect(simulate({}).excavation.initialStripDays).toBe(0);
    // A longer strip delays production: 90 days of basalt cover takes 47.1 days.
    const basalt = simulate({ equatorialProcess: "ilmenite", ilmFeed: "basalt", stripAheadDays: 90 });
    expectRel(basalt.campaign.firstProductDay, 47.09, 0.001);
    expectRel(basalt.campaign.paybackDays!, 262.7, 0.001);
    // NASA's sequencing strips the whole 223-day pit first: 266 t at two RASSORs' 5.44 t/day.
    const nasa = simulate({ site: "polar", chiIce: 0.05, polarProduct: "propellant", targetKgPerDay: 67.26, plantAvailability: 0.611, commissioningDays: 2, stripAheadDays: 223 });
    expectRel(nasa.excavation.initialStripDays, (223 * nasa.excavation.overburdenKgPerDay) / (2 * 2720), 1e-12);
    expectRel(nasa.campaign.firstProductDay, 49.04, 0.001);
  });

  test("ilmenite conversion from kinetics and reactor mass from bed hold-up (v0.10)", () => {
    // New and deliberate. Eagle's design point is unchanged: 90% at 1,000 °C
    // and 4 h, and an 18.6 t reactor at 1 t/day, so v0.8's anchors hold.
    const at = (patch: Partial<SimParams>) => simulate({ equatorialProcess: "ilmenite", ...patch });
    const base = at({});
    expectRel(base.ilmenite!.conversion, 0.9, 1e-12);
    expectRel(base.ilmenite!.reactorMassKg / 1000, 18.60, 0.001);
    // 100 °C cooler reduces 73%, so the plant mines and heats more soil.
    const cool = at({ TIlmReactor: 1173 });
    expectRel(cool.ilmenite!.conversion, 0.7286, 0.001);
    expectRel(cool.energy.secTotal_kWhPerKg, 22.82, 0.001);  // v0.14: electrolysis balance of plant
    // A 1 h stay reduces 53%; 8 h reduces 97% and lands less despite a heavier bed.
    expectRel(at({ tIlmResidenceH: 1 }).ilmenite!.conversion, 0.5327, 0.001);
    const long = at({ tIlmResidenceH: 8 });
    expectRel(long.ilmenite!.conversion, 0.9724, 0.001);
    expectRel(long.logistics.totalInfraMassKg / 1000, 91.88, 0.001);  // v0.14: electrolysis balance of plant; v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    // Feeding Eagle's mare soil unseparated: a 31.5 t reactor and 44.3 kWh/kg.
    const unseparated = at({ ilmConcentrateGrade: 0.075 });
    expectRel(unseparated.ilmenite!.reactorMassKg / 1000, 31.48, 0.001);
    expectRel(unseparated.energy.secTotal_kWhPerKg, 45.01, 0.001);  // v0.14: electrolysis balance of plant
  });

  test("basalt feed for the ilmenite plant (v0.11)", () => {
    // New and deliberate: Eagle's crushed high-Ti basalt, 33 wt% ilmenite.
    // The soil route does not move.
    const basalt = simulate({ equatorialProcess: "ilmenite", ilmFeed: "basalt" });
    const ilmenite = basalt.ilmenite!;
    expectRel(ilmenite.soilPerKgO2, 186.3, 0.001);
    expectRel(ilmenite.basaltFedKgPerDay / 1000, 88.49, 0.001);
    // 1.1 kg of overburden per kg of layer mined, moved by the shared fleet.
    expectRel(basalt.excavation.overburdenKgPerDay, 1.1 * ilmenite.soilKgPerDay, 1e-12);
    expectRel(basalt.energy.secTotal_kWhPerKg, 16.91, 0.001);  // v0.14: electrolysis balance of plant
    expectRel(basalt.energy.gridPowerW / 1000, 704.6, 0.001);
    expectRel(basalt.logistics.totalInfraMassKg / 1000, 85.62, 0.001);  // v0.14: electrolysis balance of plant; v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.27: cable voltage designed for its power; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    // It fits one lander where the soil plant needs two: payback day 586 -> 246.
    expect(basalt.logistics.nMissions).toBe(1);
    expectRel(basalt.campaign.paybackDays!, 245.6, 0.001);  // v0.14: electrolysis balance of plant
    // Fed whole, the ground basalt loses nothing to liberation: less is mined.
    const unseparated = simulate({ equatorialProcess: "ilmenite", ilmFeed: "basalt", ilmConcentrateGrade: 0.33 });
    expectRel(unseparated.ilmenite!.soilPerKgO2, 118.1, 0.001);
    expectRel(unseparated.ilmenite!.reactorMassKg / 1000, 20.62, 0.001);
  });

  test("named ridges carry their own sunlight (v0.39)", () => {
    // Deliberate: the Moon Base default moves from hand-set light to Connecting ridge's.
    const base = simulate({ site: "ridge" });
    const manual = simulate({ site: "ridge", ridgeLocation: "manual" });
    expect(base.power.siteProfile.averageIllumination).toBe(0.9252);
    expect(base.power.siteProfile.longestShadowHours).toBe(101);
    expectRel(manual.power.solarMassKg / 1000, 294.3, 0.001);
    expectRel(base.power.solarMassKg / 1000, 320.5, 0.001); // v0.48: from 264.9, the real order of its shadows; v0.50: from 339.5, sharper ground
    expectRel(simulate({ site: "ridge", ridgeLocation: "leibnitz-beta" }).power.solarMassKg / 1000, 745.2, 0.001); // v0.48: from 763.8; v0.50: from 889.6
    // The default plant runs on fission, so its landed mass barely moves.
    expectRel(base.logistics.totalInfraMassKg, manual.logistics.totalInfraMassKg, 0.001);
    // v0.40: a pilot plant's small reactor needs twice the power, so fission now wins
    // everywhere; at v0.39 it went solar on the two brightest ridges.
    const pilot = (ridgeLocation: SimParams["ridgeLocation"]) =>
      simulate({ site: "ridge", ridgeLocation, targetKgPerDay: 10, outpostLoadKw: 0 }).power.architecture;
    expect((["manual", "connecting-ridge", "shackleton-rim", "peak-near-shackleton", "de-gerlache-rim", "leibnitz-beta", "malapert-massif"] as const).map(pilot))
      .toEqual(Array(7).fill("nuclear"));
    // A named ridge replaces the hand-set light, an imported profile replaces both, and no other site reads it.
    expect(simulate({ site: "ridge", polarIlluminationFraction: 0.4, polarLongestShadowHours: 300 }).power).toEqual(base.power);
    expect(simulate({ site: "polar", ridgeLocation: "malapert-massif" })).toEqual(simulate({ site: "polar" }));
    const reset = simulate({ site: "ridge", ridgeLocation: "toString" } as unknown as Partial<SimParams>);
    expect(reset.power).toEqual(base.power);
    expect(reset.warnings.some((warning) => warning.id === "param-clamped")).toBe(true);
  });

  test("the Moon Base site and its camp (v0.38)", () => {
    // New and deliberate: a third site; the other two do not move.
    const base = simulate({ site: "ridge" });
    const plant = simulate({ site: "ridge", outpostLoadKw: 0 });
    expectRel(base.energy.gridPowerW / 1000, 1067.9, 0.001);
    expectRel(base.energy.gridPowerW - plant.energy.gridPowerW, 28_050, 1e-9);
    // The camp is not the oxygen's energy, and the ledger still closes with it.
    expect(base.energy.secTotal_kWhPerKg).toBe(plant.energy.secTotal_kWhPerKg);
    expect(base.energy.maxAbsResidualW).toBeLessThan(1e-3);
    expect(base.energy.balances.map((balance) => balance.id)).toContain("supplemental-outpost");
    expectRel(base.logistics.totalInfraMassKg / 1000, 52.64, 0.001);
    expectRel(base.campaign.paybackDays!, 240.9, 0.001);
    // Direct sun: no lasers or receivers to land.
    expect(base.power.beamHardwareKg).toBe(0);
    // It melts soil whatever the equatorial process says, and takes no ice.
    const ilmenite = simulate({ site: "ridge", equatorialProcess: "ilmenite" });
    expect(ilmenite.ilmenite).toBeNull();
    expect(ilmenite.logistics.totalInfraMassKg).toBe(base.logistics.totalInfraMassKg);
    // A camp elsewhere is ignored.
    for (const site of ["equatorial", "polar"] as const) {
      expect(simulate({ site, outpostLoadKw: 100 })).toEqual(simulate({ site }));
    }
  });

  test("a smaller cargo lander lands more often for the same launch ratio (v0.38)", () => {
    const large = simulate({ site: "ridge" });
    const small = simulate({ site: "ridge", landerPayloadKg: 8000 });
    expect(large.logistics.nMissions).toBe(1);
    expect(small.logistics.nMissions).toBe(8);
    expectRel(small.logistics.launchMassPerMissionKg / 8000, large.logistics.launchMassPerMissionKg / large.logistics.payloadPerMissionKg, 1e-9);
    expect(large.logistics.launchMassPerMissionKg).toBe(DEFAULTS.M0leo);
    expect(small.logistics.totalInfraMassKg).toBe(large.logistics.totalInfraMassKg);
  });

  test("dust on the solar arrays (v0.37)", () => {
    // Deliberate: natural dust at Chang'e-3's rate is on by default; landings are off.
    const beams = { site: "polar", chiIce: 0.05, craterSupply: "beam" } as const;
    const polar = simulate(beams);
    expectRel(polar.power.arrayDustMgCm2, 5 * 0.0214, 1e-9);
    expectRel(polar.power.arrayDustTransmittance, 0.9585, 0.001);
    expectRel(polar.power.solarMassKg / 1000, 305.5, 0.001);
    expectRel(simulate({}).power.solarMassKg / 1000, 748.7, 0.001);
    // The landed plant runs on fission and does not move.
    expect(polar.logistics.totalInfraMassKg).toBe(simulate({ ...beams, dustNaturalMgCm2Yr: 0 }).logistics.totalInfraMassKg);
    // Two bare-ground landings a year at 1 km block far more than the Moon does.
    const landings = { ...beams, nDustLandingsPerYear: 2 } as const;
    const dusty = simulate(landings);
    expectRel(dusty.power.arrayDustTransmittance, 0.534, 0.002);
    expectRel(dusty.power.solarArrayM2 / polar.power.solarArrayM2, polar.power.arrayDustTransmittance / dusty.power.arrayDustTransmittance, 1e-9);
    // Cleaning yearly or a landing pad wins most of it back.
    expectRel(simulate({ ...landings, dustCleanYears: 1 }).power.arrayDustTransmittance, 0.882, 0.002);
    expect(simulate({ ...landings, nLandingPads: 1 }).power.arrayDustMgCm2).toBe(polar.power.arrayDustMgCm2);
    // Only a plant that runs on solar is warned.
    const near = { ...landings, dArrayLandingKm: 0.5 };
    expect(warningIds(simulate(near)).has("array-dust")).toBe(false);
    expect(warningIds(simulate({ ...near, targetKgPerDay: 10, kLaserKgPerKw: 5, Rarray: 5 })).has("array-dust")).toBe(true);
  });

  test("night storage and laser beaming at NASA's designs (v0.33)", () => {
    // Deliberate: the round trip falls from 60% to 38%, the beam from 24% to 17% end to end,
    // and the lasers and receivers are charged for the first time.
    // v0.37: without the dust that v0.37 adds.
    const clean = { dustNaturalMgCm2Yr: 0, craterSupply: "beam" } as const;
    const equatorial = simulate(clean);
    expectRel(equatorial.power.solarMassKg / 1000, 745.3, 0.001);
    expect(equatorial.power.beamHardwareKg).toBe(0);
    expect(equatorial.power.beamLinks).toBe(0);
    const polar = simulate({ ...clean, site: "polar", chiIce: 0.05 });
    expectRel(polar.power.solarMassKg / 1000, 302.6, 0.001);
    expectRel(polar.power.beamHardwareKg / 1000, 174.9, 0.001);
    expect(polar.power.beamLinks).toBe(549);
    // The landed plant runs on fission at both sites and does not move.
    expectRel(polar.power.nuclearMassKg / 1000, 11.14, 0.001);
    // The smallest polar plant changes hands: solar was the lighter before the lasers were charged.
    const pilot = simulate({ ...clean, site: "polar", chiIce: 0.05, targetKgPerDay: 10 });
    expect(pilot.power.architecture).toBe("nuclear");
    expectRel(pilot.power.solarMassKg, 3026, 0.001);
    expectRel(pilot.power.nuclearMassKg, 2795, 0.001);
    // A solar plant is told how many of NASA's beams it needs; its floor still gets its load.
    const beamed = simulate({ site: "polar", chiIce: 0.05, craterSupply: "beam", targetKgPerDay: 10, kLaserKgPerKw: 5 });
    expect(beamed.power.architecture).toBe("solar");
    expect(warningIds(beamed).has("beam-links")).toBe(true);
    expect(warningIds(pilot).has("beam-links")).toBe(false);
    expect(beamed.power.beamDeliveryMarginW!).toBeGreaterThan(-1e-6);
  });

  test("whole molten regolith reactors with a closed heat balance (v0.40)", () => {
    // Deliberate: every equatorial and Moon Base anchor moves with the default reactor.
    const base = simulate({});
    const cell = base.electrolysis;
    expect(cell.reactorCount).toBe(19);
    expectRel(cell.reactorKgPerDay, 1000 / 19, 1e-12);
    expect(cell.cellVoltageV).toBe(DEFAULTS.Vcell);
    expectRel(cell.heatBalanceVoltageV, 4.642, 0.001);
    expectRel(cell.shellLossW / 1000, 464.1, 0.001);
    expectRel(base.logistics.manifest.find((row) => row.subsystem === "reactor/plant")!.massKg / 1000, 11.19, 0.001);
    // Every watt into the cell leaves as reaction, melted feed, shell loss, or excess heat.
    const shed = base.energy.flows.find((flow) => flow.from === "electrolysis" && flow.to === "parasitic")!.kWhPerKg * J_PER_KWH;
    expectRel(cell.electricalInputW, ((cell.secElec_JPerKg + cell.secThermal_JPerKg + shed) * 1000) / 86_400, 1e-9);
    // A pilot's one small reactor runs hotter per kilogram: the voltage rises to hold the melt, and the case says so.
    const pilot = simulate({ targetKgPerDay: 10 });
    expect(pilot.electrolysis.reactorCount).toBe(1);
    expectRel(pilot.electrolysis.cellVoltageV, 9.424, 0.001);
    expectRel(pilot.energy.secTotal_kWhPerKg, 45.99, 0.001);
    expect(warningIds(pilot).has("mre-heat-voltage")).toBe(true);
    expect(warningIds(base).has("mre-heat-voltage")).toBe(false);
    // Below the balance the voltage set no longer moves the energy; above it, it does.
    const low = simulate({ Vcell: 4.5 });
    expect(low.electrolysis.cellVoltageV).toBe(low.electrolysis.heatBalanceVoltageV);
    expect(simulate({ Vcell: 6 }).energy.secTotal_kWhPerKg).toBeGreaterThan(base.energy.secTotal_kWhPerKg);
    // Smaller reactors lose more heat and weigh more for the same oxygen.
    const small = simulate({ mreReactorKgPerDay: 10 });
    expect(small.electrolysis.reactorCount).toBe(100);
    expect(small.electrolysis.shellLossW).toBeGreaterThan(2 * cell.shellLossW);
    expect(small.logistics.totalInfraMassKg).toBeGreaterThan(base.logistics.totalInfraMassKg);
    // Neither the polar plant nor the ilmenite plant has these reactors.
    for (const other of [{ site: "polar" as const }, { equatorialProcess: "ilmenite" as const }]) {
      expect(simulate(other).electrolysis.reactorCount).toBe(0);
      expect(simulate({ ...other, mreShellLossKw: 50, mreReactorKgPerDay: 10 }).energy).toEqual(simulate(other).energy);
    }
  });

  test("each soil brings its own oxides, heat, yield, and efficiency (v0.46)", () => {
    // New and deliberate: the Moon Base stands on highlands, the equator on low-titanium mare.
    const ridge = simulate({ site: "ridge" });
    expect(simulate({}).electrolysis.soil).toBe("lowTiMare");
    expect(ridge.electrolysis.soil).toBe("highlands");
    expect(simulate({ site: "ridge", soilType: "highlands" }).energy).toEqual(ridge.energy);
    expect(simulate({ soilType: "bogus" as never }).electrolysis.soil).toBe("lowTiMare");
    // Highlands give more oxygen per kilogram, more of it from alumina, at a higher voltage and a higher efficiency.
    const mare = simulate({ site: "ridge", soilType: "lowTiMare" });
    expectRel(ridge.electrolysis.xO2Effective, 0.3684, 1e-9);
    expectRel(ridge.electrolysis.currentEfficiency, 0.8156, 1e-9);
    expect(ridge.production.regolithKgPerDay).toBeLessThan(0.75 * mare.production.regolithKgPerDay);
    expect(ridge.electrolysis.reversibleVoltageV).toBeGreaterThan(mare.electrolysis.reversibleVoltageV);
    expect(ridge.electrolysis.oxideYield.find((row) => row.oxide === "Al2O3")!.o2KgPerKg).toBeGreaterThan(0.1);
    expect(mare.electrolysis.oxideYield.find((row) => row.oxide === "Al2O3")!.o2KgPerKg).toBe(0);
    expectRel(ridge.electrolysis.shellLossW / mare.electrolysis.shellLossW, 1.163, 1e-9);
    expectRel(ridge.energy.secTotal_kWhPerKg, 24.96, 0.001);
    // Mare soil gives little more below 2,200 K; highlands drop once the melt is under 2,000 K.
    expectRel(simulate({ site: "ridge", Tmelt: 1950 }).electrolysis.xO2Effective, 0.16960, 1e-3);
    // The two levers are quoted for low-titanium mare and move every named soil in proportion.
    expectRel(simulate({ site: "ridge", etaCurrent: 0.718 / 2 }).electrolysis.currentEfficiency, 0.4078, 1e-9);
    expectRel(simulate({ site: "ridge", fExtract: 0.31 }).electrolysis.xO2Effective, 0.1842, 1e-9);
    // Hand-set soil reads its inputs; a named one ignores them.
    const oxides = { oxideFeO: 0.05, oxideAl2O3: 0.28 };
    expect(simulate(oxides).energy).toEqual(simulate({}).energy);
    expect(simulate({ ...oxides, soilType: "custom" }).electrolysis.xO2Effective).not.toBe(simulate({ soilType: "custom" }).electrolysis.xO2Effective);
    // Neither the crater plant nor the ilmenite plant melts soil.
    for (const other of [{ site: "polar" as const }, { equatorialProcess: "ilmenite" as const }]) {
      expect(simulate({ ...other, soilType: "highlands" }).energy).toEqual(simulate(other).energy);
    }
  });

  test("soil heat capacity joins where its two fits meet (v0.46)", () => {
    for (const soil of Object.values(SOILS)) {
      expectRel(soilCpJPerKgK(soil, 350), 849, 0.005);
      expectRel(soilCpJPerKgK(soil, 350.001), 849, 0.08);
      // The integral is the heat capacity's own.
      let sum = 0;
      for (let T = 100.5; T < 2200; T++) sum += soilCpJPerKgK(soil, T);
      expectRel(soilSensibleHeatJPerKg(soil, 100, 2200), sum, 1e-4);
    }
  });

  test("the mare near four Apollo landings brings its own soil and night (v0.51)", () => {
    // Deliberate: what was measured there decides an ilmenite plant and barely moves a molten one.
    const expected = {
      "apollo-11": { night: 355, soil: "highTiMare", mreT: 52.1, ilmeniteT: 86.2, solarT: 759.8 },
      "apollo-12": { night: 355, soil: "lowTiMare", mreT: 51.8, ilmeniteT: 218.7, solarT: 750.8 },
      "apollo-15": { night: 380, soil: "lowTiMare", mreT: 51.8, ilmeniteT: 227.3, solarT: 805.2 },
      "apollo-17": { night: 384, soil: "highTiMare", mreT: 52.1, ilmeniteT: 73.3, solarT: 823.8 }
    } as const;
    expect(Object.keys(MARE_SITES).sort()).toEqual(Object.keys(expected));
    for (const [id, want] of Object.entries(expected) as Array<[keyof typeof expected, (typeof expected)[keyof typeof expected]]>) {
      const molten = simulate({ mareLocation: id });
      expect(molten.electrolysis.soil).toBe(want.soil);
      expect(molten.power.siteNightHours).toBe(want.night);
      expect(molten.power.siteDayHours + molten.power.siteNightHours).toBe(708);
      expectRel(molten.logistics.totalInfraMassKg / 1000, want.mreT, 0.001);
      expectRel(molten.power.solarMassKg / 1000, want.solarT, 0.001);
      const ilmenite = simulate({ mareLocation: id, equatorialProcess: "ilmenite", fIlmenite: MARE_SITES[id].fIlmenite });
      expectRel(ilmenite.logistics.totalInfraMassKg / 1000, want.ilmeniteT, 0.001);
      // Out of the equator's reach a location changes nothing.
      expect(simulate({ site: "ridge", mareLocation: id })).toEqual(simulate({ site: "ridge" }));
      expect(simulate({ site: "polar", mareLocation: id })).toEqual(simulate({ site: "polar" }));
    }
    // A soil chosen by hand still wins, and a name nobody knows is reported.
    expect(simulate({ mareLocation: "apollo-17", soilType: "lowTiMare" }).electrolysis.soil).toBe("lowTiMare");
    const reset = simulate({ mareLocation: "toString" } as unknown as Partial<SimParams>);
    expect(reset.warnings.map((warning) => warning.id)).toContain("param-clamped");
    expect(reset.power).toEqual(simulate({}).power);
  });

  test("a named ridge's shadows come in their real order (v0.48)", () => {
    // Deliberate: solar storage has to ride out a real winter, not one average shadow.
    const solar = (ridgeLocation: SimParams["ridgeLocation"]) => simulate({ site: "ridge", ridgeLocation }).power;
    const expected = { "connecting-ridge": 320.5, "shackleton-rim": 278.6, "peak-near-shackleton": 516.8, "de-gerlache-rim": 561.0, "leibnitz-beta": 745.2, "malapert-massif": 591.1 } as const;
    for (const [ridge, tonnes] of Object.entries(expected) as Array<[MeasuredRidge, number]>) {
      const power = solar(ridge);
      expectRel(power.solarMassKg / 1000, tonnes, 0.001);
      const light = RIDGE_LIGHT[ridge];
      const spans = ridgeLightSpans(ridge);
      const hours = spans.reduce((sum, span) => sum + span.hours, 0);
      expect(hours).toBe(light.hours);
      // The year kept is one of 18, so its average sits close to the whole trace's.
      expect(Math.abs(spans.reduce((sum, span) => sum + span.hours * span.light, 0) / hours - power.siteProfile.averageIllumination)).toBeLessThan(0.015);
      // The store covers its deepest drawdown, and every other array size weighs more.
      const at = (ratio: number) => {
        const walk = walkStore(spans, ratio, DEFAULTS.etaRoundTrip);
        return walk.netHours < 0 ? Infinity : (DEFAULTS.Rarray * ratio) / power.arrayDustTransmittance / DEFAULTS.etaWire + (1000 * walk.depthHours) / (DEFAULTS.DoD * DEFAULTS.etaDischarge * DEFAULTS.SEreactants);
      };
      expect(walkStore(spans, power.solarArrayRatio, DEFAULTS.etaRoundTrip).depthHours).toBe(power.solarStorageHours);
      for (let ratio = 1.1; ratio < 20; ratio += 0.1) expect(at(ratio)).toBeGreaterThanOrEqual(at(power.solarArrayRatio) * (1 - 1e-9));
    }
    // One average cycle's array and store would have run dry: Connecting ridge's needs four times the storage.
    const average = 1 + (101 * (1 - 0.9252)) / (0.9252 * 101 * DEFAULTS.etaRoundTrip);
    expect(walkStore(ridgeLightSpans("connecting-ridge"), average, DEFAULTS.etaRoundTrip).depthHours).toBeGreaterThan(3.5 * 101);
    // One light and one dark spell, imported, still give the closed form.
    const cycle = JSON.stringify({ points: [{ hour: 0, illumination: 1 }, { hour: 600, illumination: 1 }, { hour: 600.001, illumination: 0 }, { hour: 700, illumination: 0 }] });
    const imported = simulate({ site: "ridge", polarProfileMode: "profile", polarProfileData: cycle }).power;
    expectRel(imported.solarArrayRatio, 1 + 100 / (600 * DEFAULTS.etaRoundTrip), 1e-5);
    expectRel(imported.solarStorageHours, 100, 1e-5);
    // The timeline rides the hardest lunar day without dropping load, and the Sun circles to the left.
    const day = simulateTimeseries({ site: "ridge", fissionSiting: "surface", MshieldKg: PARAM_META.MshieldKg.max, targetKgPerDay: 5, outpostLoadKw: 0 });
    expect(day.points.some((point) => point.solarOutputW > 0)).toBe(true);
    expect(day.points.at(-1)!.tHours).toBeCloseTo(709, 6);
    expect(day.summary.dutyCycle).toBeGreaterThan(0.99);
    expect(day.summary.minSoC).toBeLessThan(1 - 0.7 * DEFAULTS.DoD);
    expect(day.points[1]!.sunFromEarthDeg!).toBeLessThan(day.points[0]!.sunFromEarthDeg!);
    expect(simulateTimeseries({ site: "polar" }).points[0]!.sunFromEarthDeg).toBeNull();
  });

  test("crater ice is LCROSS's, with its error (v0.49)", () => {
    // Deliberate: the default ice grade moves from an unsourced 5% to the measured 5.6%.
    expect(DEFAULTS.chiIce).toBe(PHYSICAL_CONSTANTS.chiIceLcross.value);
    const at = (chiIce: number) => simulate({ site: "polar", chiIce });
    const base = simulate({ site: "polar" });
    expectRel(base.energy.gridPowerW / 1000, 257, 0.005);
    expectRel(base.logistics.totalInfraMassKg / 1000, 22.1, 0.005);
    expectRel(at(0.027).energy.gridPowerW / 1000, 361, 0.005);
    expectRel(at(0.027).logistics.totalInfraMassKg / 1000, 30.7, 0.005);
    expectRel(at(0.085).logistics.totalInfraMassKg / 1000, 19.3, 0.005);
    // A fleet built for 5.6% digs the soil for 48% of the target on 2.7% ice: a plant of that size moves as much.
    const share = base.excavation.leanIceOutputFraction!;
    expectRel(share, 0.027 / 0.056, 1e-12);
    const lean = simulate({ site: "polar", chiIce: 0.027, targetKgPerDay: 1000 * share });
    expectRel(lean.excavation.soilMovedKgPerDay, base.excavation.soilMovedKgPerDay, 1e-12);
    expect(lean.energy.gridPowerW).toBeLessThan(base.energy.gridPowerW);
    expect(at(0.02).excavation.leanIceOutputFraction).toBe(1);
    expect(simulate({}).excavation.leanIceOutputFraction).toBeNull();
    // The cover is stripped in proportion to its depth over the layer mined.
    expectRel(simulate({ site: "polar", zIceCover: 0.4 }).excavation.overburdenKgPerDay, 2 * base.excavation.overburdenKgPerDay, 1e-12);
    expectRel(simulate({ site: "polar", zIceMined: 0.6 }).excavation.overburdenKgPerDay, base.excavation.overburdenKgPerDay / 2, 1e-12);
  });

  test("the ground at each site is as warm as Diviner measured it (v0.47)", () => {
    // New and deliberate: ridge soil starts 110-134 K colder than the equator's, and crater tanks sit in shadow.
    const heat = (input: Partial<SimParams>) => meltHeatJPerKg(normalizeParams(input).params);
    for (const [ridgeLocation, ground] of Object.entries(RIDGE_TEMPERATURES)) {
      const site = { site: "ridge", ridgeLocation } as Partial<SimParams>;
      expect(ground.coldestK).toBeLessThan(ground.meanK);
      expect(ground.meanK).toBeLessThan(ground.warmestK);
      expectRel(heat(site), heat({ site: "ridge", ridgeLocation: "manual", Tambient: ground.meanK }), 1e-12);
      // A named ridge answers to its measurements alone.
      expect(simulate({ ...site, Tambient: 390, Tsurface: 100 }).energy).toEqual(simulate(site).energy);
      const { siteProfile } = simulate(site).power;
      expect([siteProfile.minimumSurfaceTemperatureK, siteProfile.maximumSurfaceTemperatureK]).toEqual([ground.coldestK, ground.warmestK]);
    }
    expectRel(simulate({ site: "ridge" }).energy.secTotal_kWhPerKg, 24.98, 0.0005); // 24.96 on 250 K soil
    // The equator's night is 95 K, not the crater's 40 K, and the crater's temperature no longer reaches it.
    const night = Math.min(...simulateTimeseries({}).points.map((point) => point.surfaceTemperatureK));
    expect(night).toBe(95);
    expect(simulate({ Tpsr: 100 }).energy).toEqual(simulate({}).energy);
    // Tanks beside a crater mine see neither the Sun nor warm ground: only their supports leak.
    const leakW = (input: Partial<SimParams>) => simulate({ site: "polar", polarProduct: "propellant", ...input }).cryo.inventories.map((tank) => tank.qLeakW);
    const [, lox, lh2] = leakW({});
    expect(lox).toBe(DEFAULTS.qStrutW);
    expectRel(lh2!, 5.8, 0.02);
    expect(leakW({ polarLayout: "ridge" })[2]).toBeGreaterThan(30 * lh2!);
    expect(leakW({ alphaTank: 0.9 })).toEqual(leakW({}));
  });

  test("icy soil warms on the heat capacity measured for Apollo soil (v0.47)", () => {
    // v0.47 replaced a fixed 800 J/(kg*K) and refitted the heater from 40% to 29% on the same NASA case.
    expectRel(coldSoilMeanCpJPerKgK(40, 263), 419.86, 1e-4);
    const thermal = (input: Partial<SimParams>) => simulate({ site: "polar", chiIce: 0.05, ...input }).thermal;
    const supplied = (input: Partial<SimParams>) => thermal(input).secSub_JPerKg! + thermal(input).heaterLoss_JPerKg!;
    expectRel(supplied({}) / J_PER_KWH, 6.006, 0.001);
    // Refitted at 5% ice, so lean ice is where the change shows.
    expectRel(supplied({ chiIce: 0.01 }) / J_PER_KWH, 15.57, 0.001);
    // Warmer shadow, such as buried ice outside a crater, needs less heat.
    expect(supplied({ Tpsr: 100 })).toBeLessThan(supplied({}));
  });

  test("cargo hauled down on lunar propellant (v0.45)", () => {
    // New and deliberate: landers used once are the default, and nothing about them moves.
    const hauled = { site: "ridge" as const, landerPayloadKg: 12_000, nPlantTrains: 8, deliveryLander: "refuelled" as const };
    const alone = simulate(hauled);
    expectRel(alone.haul!.leoPerLandedKg, 5.988, 0.001);
    expectRel(alone.haul!.leoSavedPerProductKg, 4.878, 0.001);
    expectRel(alone.haul!.netLeoGainKg, -170_280, 0.001);
    const crew = simulate({ ...hauled, refuelDemand: "lander" });
    expect(simulate({ ...hauled, refuelDemand: "lander", deliveryLander: "expendable" }).campaign.paysBackInCampaign).toBe(false);
    expect(crew.campaign.paysBackInCampaign).toBe(true);
    expectRel(crew.campaign.paybackDays!, 1855, 0.001);
    expectRel(crew.haul!.netLeoGainKg, 297_551, 0.001);
    const ice = simulate({ site: "polar", polarProduct: "propellant", deliveryLander: "refuelled" });
    expectRel(ice.haul!.leoSavedPerProductKg, 6.013, 0.001);
  });

  test("production trains that start as they land (v0.44)", () => {
    // New and deliberate: one train is the undivided plant, and nothing about it moves.
    const base = { site: "ridge" as const, landerPayloadKg: 12_000 };
    const one = simulate(base).campaign;
    const eight = simulate({ ...base, nPlantTrains: 8 }).campaign;
    expectRel(one.firstProductDay, 638.33, 0.001);
    expectRel(one.paybackDays!, 789, 0.001);
    expectRel(eight.firstProductDay, 395, 0.001);
    expectRel(eight.fullProductionDay, 638.33, 0.001);
    expectRel(eight.paybackDays!, 636.3, 0.001);
    expectRel(eight.sharedMassFraction, 0.6259, 0.001);
    expectRel(one.returnRatio, 8.785, 0.001);
    expectRel(eight.returnRatio, 9.284, 0.001);
    const ilmenite = { equatorialProcess: "ilmenite" as const, landerPayloadKg: 12_000 };
    expectRel(simulate(ilmenite).campaign.paybackDays!, 1382.6, 0.001);
    expectRel(simulate({ ...ilmenite, nPlantTrains: 8 }).campaign.paybackDays!, 1094.6, 0.001);
  });

  test("a polar plant on the ridge, fed by water tankers (v0.43)", () => {
    // New and deliberate: the crater stays the default, and nothing about it moves.
    const crater = simulate({ site: "polar", chiIce: 0.05 });
    expect(crater.ridgePlant).toBeNull();
    expect(simulate({ site: "polar", chiIce: 0.05, tankerWaterKg: 5000, minePower: "beam" })).toEqual(crater);
    const base = { site: "polar", chiIce: 0.05 as const, polarLayout: "ridge" as const };
    const cable = simulate(base);
    const reactor = simulate({ ...base, minePower: "reactor" });
    const beam = simulate({ ...base, minePower: "beam" });
    expect(cable.ridgePlant!.tankerCount).toBe(3);
    expectRel(cable.ridgePlant!.tankerMassKg, 896.3, 0.001);
    expectRel(crater.logistics.totalInfraMassKg / 1000, 23.06, 0.001);
    expectRel(cable.logistics.totalInfraMassKg / 1000, 35.39, 0.001);
    expectRel(reactor.logistics.totalInfraMassKg / 1000, 28.76, 0.001);
    expectRel(beam.logistics.totalInfraMassKg / 1000, 136.8, 0.001);
    // The reason to go up: sunlight without beaming the whole plant's power.
    expectRel(simulate({ site: "polar", chiIce: 0.05, craterSupply: "beam" }).power.solarMassKg / 1000, 305.5, 0.001);
    expectRel(cable.power.solarMassKg / 1000, 87.47, 0.001);
    // Every load is on one side or the other, and the ridge bus carries the link's loss.
    for (const { ridgePlant: plant, energy } of [cable, reactor, beam]) {
      expectRel(plant!.minePowerW + plant!.ridgePowerW, energy.gridPowerW, 1e-12);
      expectRel(plant!.busPowerW, plant!.ridgePowerW + plant!.linkSentW, 1e-12);
    }
    expect(reactor.ridgePlant!.linkSentW).toBe(0);
    expect(warningIds(beam).has("beam-links")).toBe(true);
    // Distance matters little until the drive is long: more tankers, then heavier ones.
    const far = simulate({ ...base, dTankerRouteKm: 50 });
    expect(far.ridgePlant!.tankerCount).toBe(7);
    expectRel(far.logistics.totalInfraMassKg / 1000, 40.06, 0.001);
    // An imported crater receiver's outages belong to beamed power alone.
    const profile = (midday: number): string =>
      JSON.stringify({ version: 1, name: "steady sun", points: [0, 40, 60, 100].map((hour, i) => ({ hour, illumination: 0.8, receiverVisibility: i % 3 === 0 ? 1 : midday })) });
    const solarKg = (minePower: "cable" | "beam" | "reactor", visibility: number): number =>
      simulate({ ...base, minePower, polarProfileMode: "profile", polarProfileData: profile(visibility) }).power.solarMassKg;
    for (const supply of ["cable", "reactor"] as const) expect(solarKg(supply, 0)).toBe(solarKg(supply, 1));
    expect(solarKg("beam", 0)).toBeGreaterThan(1.5 * solarKg("beam", 1));
    // The fleet sites the mine's own reactor too, even under a solar ridge.
    const bermed = simulate({ ...base, minePower: "reactor", fissionSiting: "berm", targetKgPerDay: 10 });
    expect(bermed.power.architecture).toBe("solar");
    expectRel(bermed.ridgePlant!.mineReactorEarthworkKg, bermed.power.reactorEarthworkKg, 1e-12);
    expect(bermed.excavation.reactorEarthworkDays).toBeGreaterThan(30);
    const buried = simulate({ ...base, minePower: "reactor", fissionSiting: "buried" });
    expect(buried.power.architecture).toBe("nuclear");
    expect(buried.excavation.reactorEarthworkDays).toBeGreaterThan(simulate({ ...base, fissionSiting: "buried" }).excavation.reactorEarthworkDays);
    // The switch belongs to the ice plant.
    expect(simulate({ polarLayout: "ridge" })).toEqual(simulate({}));
    expect(simulate({ site: "ridge", polarLayout: "ridge" })).toEqual(simulate({ site: "ridge" }));
  });

  test("the crater plant's solar power by cable (v0.52)", () => {
    // Deliberate: the crater's solar option comes down a cable by default. The landed plant runs on fission and does not move.
    const cable = simulate({ site: "polar" });
    const beam = simulate({ site: "polar", craterSupply: "beam" });
    expect(cable.power.architecture).toBe("nuclear");
    expect(cable.logistics.totalInfraMassKg).toBe(beam.logistics.totalInfraMassKg);
    expectRel(beam.power.solarMassKg / 1000, 292.4, 0.001);
    expectRel(cable.power.solarMassKg / 1000, 95.51, 0.001);
    expectRel(cable.power.craterCableKg / 1000, 14.86, 0.001);
    expectRel(cable.power.craterCableV, 4899, 0.001);
    expect(cable.power.beamHardwareKg).toBe(0);
    expect(beam.power.craterCableKg).toBe(0);
    // The rim makes the load and the line's loss: two converters and 5% in the cable.
    const end = DEFAULTS.etaDcDcConverter * 0.95 * DEFAULTS.etaTransformer * DEFAULTS.etaPowerDistribution;
    expectRel(cable.energy.gridPowerW / (cable.energy.gridPowerW + cable.power.craterCableLossW), end, 1e-12);
    // The smallest plants are lighter on beams, whose mass has no fixed part.
    const pilot = { site: "polar", targetKgPerDay: 10 } as const;
    expect(simulate(pilot).power.solarMassKg).toBeGreaterThan(simulate({ ...pilot, craterSupply: "beam" }).power.solarMassKg);
    // A cable plant needs no line of sight to a receiver, and its curve is the one the chart draws.
    const { params } = normalizeParams({ site: "polar" });
    const kw = cable.energy.gridPowerW / 1000;
    expectRel(solarMassAtKwe(params, cable.power.solarSlopeKgPerKw, kw), cable.power.solarMassKg, 1e-9);
    expectRel(cable.power.pCritW / 1000, 0.7180, 0.001);
    // Where the cable alone outweighs the smallest fission plant, fission wins at every size.
    expect(simulate({ site: "polar", dCraterCableKm: 20 }).power.pCritW).toBe(0);
    // The switch belongs to the plant in the crater.
    for (const params of [{ polarLayout: "ridge", site: "polar" }, { site: "ridge" }, {}] as const) {
      expect(simulate({ ...params, craterSupply: "beam", dCraterCableKm: 4 })).toEqual(simulate(params));
    }
  });

  test("sizes an imported profile for its long ramps and its dimmest light", () => {
    const sized = (points: Array<[number, number]>) => simulate({
      site: "ridge",
      ridgeLocation: "manual",
      polarProfileMode: "profile",
      polarProfileData: JSON.stringify({ name: "ramp", points: points.map(([hour, illumination]) => ({ hour, illumination })) })
    }).power;
    // Light climbing over 350 h and falling again leaves 350/ratio load-hours short around the dark end.
    const ramp = sized([[0, 0], [350, 1], [700, 0]]);
    expectRel(ramp.solarStorageHours, 350 / ramp.solarArrayRatio, 0.01);
    // Steady 1% light needs a hundred times the array and no store; none at all can only leave fission.
    const dim = sized([[0, 0.01], [100, 0.01]]);
    expectRel(dim.solarArrayRatio, 100, 1e-6);
    expect(dim.solarStorageHours).toBeLessThan(1e-3);
    // Long 1% spells between bright ones still pay for a hundred times the array rather than weeks of store.
    const mixed = sized([[0, 1], [1000, 1], [1000.001, 0.01], [6000, 0.01]]);
    expectRel(mixed.solarArrayRatio, 100, 1e-6);
    expect(mixed.solarStorageHours).toBeLessThan(1e-2);
    const dark = sized([[0, 0], [100, 0]]);
    expect(Number.isFinite(dark.solarMassKg)).toBe(true);
    expect(dark.solarArrayRatio).toBeGreaterThan(1e6);
    expect(dark.architecture).toBe("nuclear");
  });

  test("batteries, and a fuel cell split into machinery and tanks (v0.53)", () => {
    // Deliberate: the fuel cell's solar option gets lighter at every default site; the landed plants run on fission and stay.
    for (const [site, cellT, batteryT] of [["equatorial", 748.7, 3052.1], ["polar", 95.51, 305.7], ["ridge", 320.5, 896.3]] as const) {
      const cell = simulate({ site });
      const battery = simulate({ site, storageType: "battery" });
      expectRel(cell.power.solarMassKg / 1000, cellT, 0.001);
      expectRel(battery.power.solarMassKg / 1000, batteryT, 0.001);
      expect(battery.logistics.totalInfraMassKg).toBe(cell.logistics.totalInfraMassKg);
      // A battery wastes less, so the array that refills it is smaller at a single day and night.
      if (site !== "ridge") expect(battery.power.solarArrayRatio).toBeLessThan(cell.power.solarArrayRatio);
    }
    // Only a short dark suits batteries: under about four and a half hours at plant size.
    const dark = (hours: number, storageType: SimParams["storageType"]) =>
      simulate({ site: "polar", polarIlluminationFraction: 0.9, polarLongestShadowHours: hours, storageType }).power;
    expect(dark(4, "battery").solarMassKg).toBeLessThan(dark(4, "fuelCell").solarMassKg);
    expect(dark(5, "battery").solarMassKg).toBeGreaterThan(dark(5, "fuelCell").solarMassKg);
    // Each store reads only its own inputs.
    expect(simulate({ storageType: "battery", etaRoundTrip: 0.5, SEreactants: 900, kFuelCellKgPerKw: 60 }).power).toEqual(simulate({ storageType: "battery" }).power);
    expect(simulate({ etaBattery: 0.95, SEbattery: 250 }).power).toEqual(simulate({}).power);
  });

  test("several reactors, spares, and NASA's near-term masses (v0.54)", () => {
    // Deliberate: new choices only; one megawatt-class reactor is still the default and no landed mass moves.
    for (const [site, one, two, spare, twoAndSpare, near] of [
      ["equatorial", 31.92, 38.7, 63.85, 58.05, 48.8],
      ["polar", 10.8, 15.38, 21.6, 23.07, 19.15],
      ["ridge", 32.9, 39.76, 65.81, 59.63, 50.0]
    ] as const) {
      const at = (patch: Partial<SimParams>) => simulate({ site, ...patch }).power;
      expectRel(at({}).nuclearMassKg / 1000, one, 0.001);
      expectRel(at({ nReactors: 2 }).nuclearMassKg / 1000, two, 0.001);
      expectRel(at({ nReactorsSpare: 1 }).nuclearMassKg / 1000, spare, 0.001);
      expectRel(at({ nReactors: 2, nReactorsSpare: 1 }).nuclearMassKg / 1000, twoAndSpare, 0.001);
      expectRel(at({ fissionMassBasis: "nearTerm" }).nuclearMassKg / 1000, near, 0.001);
    }
    const power = (patch: Partial<SimParams>) => simulate(patch).power;
    // What a failure leaves, and spares that idle without adding dose.
    expect([{}, { nReactors: 4 }, { nReactors: 2, nReactorsSpare: 1 }].map((patch) => power(patch).outputWithReactorDown)).toEqual([0, 0.75, 1]);
    expectRel(power({ nReactors: 2, nReactorsSpare: 2 }).nuclearMassKg, 2 * power({ nReactors: 2 }).nuclearMassKg, 1e-9);
    // Fractions round down, so 2.9 is two reactors.
    expect(simulate({ nReactors: 2.9 }).power).toEqual(simulate({ nReactors: 2 }).power);
    // A megawatt from near-term units: one is far past NASA's largest, eleven are inside it.
    expect(warningIds(simulate({ fissionMassBasis: "nearTerm" })).has("near-term-range")).toBe(true);
    const eleven = simulate({ fissionMassBasis: "nearTerm", nReactors: 11 });
    expect(warningIds(eleven).has("near-term-range")).toBe(false);
    expectRel(eleven.power.nuclearMassKg / 1000, 152.96, 0.001);
    expect(eleven.logistics.nMissions).toBe(3);
    // Stirling converters come no larger than 25 kW.
    expect(power({ fissionConverter: "stirling" }).stirlingUnits).toBe(52);
    expect(power({}).stirlingUnits).toBe(0);
    // A thermoelectric has no near-term design, so the switch changes nothing.
    expect(simulate({ fissionConverter: "thermoelectric", fissionMassBasis: "nearTerm" }).power).toEqual(simulate({ fissionConverter: "thermoelectric" }).power);
    // Every reactor gets its own hole.
    const holes = (nReactors: number) => power({ fissionSiting: "buried", nReactors }).reactorEarthworkKg;
    expect(holes(4)).toBeGreaterThan(2 * holes(1));
  });

  test("keeps the v1 aggregate electrolysis path reachable", () => {
    const fallback = simulate({ oxideModel: false });
    const direct = oxideModelYield({ ...DEFAULTS, oxideModel: false });
    expectRel(fallback.electrolysis.xO2Effective, DEFAULTS.xO2 * DEFAULTS.fExtract, 1e-12);
    expect(fallback.electrolysis.xO2Effective).toBe(direct.xO2Effective);
    // v0.40: the two yields come from separate sources, 0.2623 and 0.2630, no longer tied by a constant.
    expectRel(fallback.energy.secTotal_kWhPerKg, simulate({}).energy.secTotal_kWhPerKg, 1e-3);
  });
});

describe("v0.57 metal and tailings", () => {
  test("credits nothing until the site uses the metal, and then only what it needs", () => {
    const plain = simulate({});
    expectRel(plain.metal.madeKgPerDay, 1282, 0.001);
    expect([plain.metal.usedKgPerYear, plain.metal.shopMassKg, plain.campaign.metalLeoSavedKgPerYear]).toEqual([0, 0, 0]);
    const used = simulate({ metalUsedKgPerYear: 20000 });
    expectRel(used.metal.shopMassKg, 608.8, 0.001);
    expectRel(used.logistics.totalInfraMassKg - plain.logistics.totalInfraMassKg, used.metal.shopMassKg, 1e-9);
    expectRel(used.campaign.metalLeoSavedKgPerYear, 5000 * used.campaign.leoMassPerLandedKg, 1e-9);
    expectRel(used.campaign.leoMassSavedKg - plain.campaign.leoMassSavedKg, used.campaign.metalLeoSavedKgPerYear * DEFAULTS.missionYears, 1e-6);
    expect(used.campaign.paybackDays!).toBeLessThan(plain.campaign.paybackDays!);
    // Metal cast into parts is not slag.
    expectRel(plain.construction.slagPerYearT - used.construction.slagPerYearT, 20 / DEFAULTS.plantAvailability, 1e-6);
    expect(used.materials.maxAbsResidualKgPerDay).toBeLessThan(1e-9);
  });

  test("uses no more than the plant makes, and none where the metal is unknown or absent", () => {
    const small = simulate({ targetKgPerDay: 100, metalUsedKgPerYear: 200000 });
    expectRel(small.metal.usedKgPerYear, small.metal.madeKgPerDay * DEFAULTS.plantAvailability * 365, 1e-12);
    for (const params of [{ oxideModel: false }, { site: "polar" as const }]) {
      expect(simulate({ ...params, metalUsedKgPerYear: 20000 }).metal).toEqual({ byMetal: [], madeKgPerDay: 0, usedKgPerYear: 0, landedSavedKgPerYear: 0, shopMassKg: 0 });
    }
    const iron = simulate({ equatorialProcess: "ilmenite" });
    expect(iron.metal.byMetal).toEqual([{ metal: "Fe", kgPerDay: iron.ilmenite!.ironKgPerDay }]);
  });

  test("the metal's credit and payback agree with the timeline, with sorties and trains", () => {
    for (const params of [
      { metalUsedKgPerYear: 20000 },
      { metalUsedKgPerYear: 20000, refuelDemand: "lander" as const },
      { metalUsedKgPerYear: 20000, refuelDemand: "lander" as const, deliveryLander: "refuelled" as const },
      { metalUsedKgPerYear: 100000, site: "ridge" as const, landerPayloadKg: 12000, nPlantTrains: 8 }
    ]) {
      // Long enough for sorties to pay it back: past its end the timeline stops earning.
      const { params: full } = normalizeParams({ ...DEFAULTS, missionYears: 15, ...params });
      const result = simulate(full);
      const end = campaignTimeline(full, result).at(-1)!;
      expectRel(end.leoMassSavedKg, result.campaign.leoMassSavedKg, 1e-9);
      const day = result.campaign.paybackDays!;
      const at = campaignAt(full, result, day);
      expect(at.leoMassSavedKg).toBeGreaterThanOrEqual(at.leoMassSpentKg * (1 - 1e-9));
      const before = campaignAt(full, result, day - 1);
      expect(before.leoMassSavedKg).toBeLessThan(before.leoMassSpentKg);
    }
  });

  test("metal that outearns the spares pays back between sorties, not at the next one", () => {
    const much = { metalUsedKgPerYear: 200000, fMetalSubstitution: 1, refuelDemand: "lander" as const };
    expectRel(simulate(much).campaign.paybackDays!, 191.39, 1e-4);
    let between = 0;
    for (const params of [
      much,
      { ...much, metalUsedKgPerYear: 60000 },
      { ...much, deliveryLander: "refuelled" as const },
      { ...much, site: "ridge" as const, landerPayloadKg: 12000, nPlantTrains: 4 },
      { ...much, site: "ridge" as const, landerPayloadKg: 12000, nPlantTrains: 4, deliveryLander: "refuelled" as const }
    ]) {
      const { params: full } = normalizeParams({ ...DEFAULTS, missionYears: 15, ...params });
      const result = simulate(full);
      const { paybackDays, firstProductDay, deploymentDays, sortieIntervalDays } = result.campaign;
      const at = campaignAt(full, result, paybackDays!);
      const before = campaignAt(full, result, paybackDays! - 0.01);
      const sorties = (paybackDays! - firstProductDay) / sortieIntervalDays!;
      if (Math.abs(sorties - Math.round(sorties)) > 1e-6 && paybackDays! > deploymentDays) {
        between += 1;
        expectRel(at.leoMassSavedKg, at.leoMassSpentKg, 1e-9);
      }
      expect(at.leoMassSavedKg).toBeGreaterThanOrEqual(at.leoMassSpentKg * (1 - 1e-9));
      expect(before.leoMassSavedKg).toBeLessThan(before.leoMassSpentKg);
    }
    expect(between).toBeGreaterThanOrEqual(3);
  });

  test("tailings fill berms and cover alongside production, and the fleet still cuts the zones", () => {
    const works = { sitePrepTiming: "alongside", nLandingZones: 2, tHabitatCoverM: 2.5, equatorialProcess: "ilmenite" } as const;
    const dug = simulate(works).sitePrep;
    const heaped = simulate({ ...works, fillSource: "tailings" }).sitePrep;
    expectRel(dug.days!, 542.6, 0.001);
    expectRel(heaped.days!, 273.3, 0.001);
    expectRel(heaped.movedKg, heaped.zoneCutKg, 1e-9);
    expectRel(heaped.movedKg + heaped.tailingsFillKg, dug.movedKg, 1e-9);
    expect(heaped.energyKWh).toBeLessThan(dug.energyKWh);
    const cover = simulate({ site: "polar", sitePrepTiming: "alongside", tHabitatCoverM: 2.5, fillSource: "tailings" }).sitePrep;
    expectRel(cover.days!, 28.9, 0.003);
    // Before production there are none; the melt casts its slag; a ridge plant leaves them in the crater.
    for (const params of [
      { ...works, sitePrepTiming: "before" as const },
      { ...works, equatorialProcess: "mre" as const },
      { ...works, site: "polar" as const, polarLayout: "ridge" as const }
    ]) {
      expect(simulate({ ...params, fillSource: "tailings" }).sitePrep).toEqual(simulate(params).sitePrep);
    }
  });
});

describe("v0.58 dose behind the habitat's cover", () => {
  test("a little stops solar storms, and only metres stop cosmic rays", () => {
    const dose = (params: Partial<SimParams>) => simulate(params).dose;
    const bare = dose({});
    expectRel(bare.bareMSvPerYear, 306.6, 1e-12);
    expect(bare.crewMSvPerYear).toBeCloseTo(bare.bareMSvPerYear, 9);
    expect(bare.stormMGyEq).toBeGreaterThan(PHYSICAL_CONSTANTS.HMarrow30DayMGyEq.value);
    const thin = dose({ tHabitatCoverM: 0.15 });
    expect(thin.stormMGyEq).toBe(54);
    // Fragments and neutrons made in the cover undo part of what the first centimetres win.
    expect(dose({ tHabitatCoverM: 0.65 }).coverMSvPerYear).toBeGreaterThan(thin.coverMSvPerYear);
    const deep = dose({ tHabitatCoverM: 2.5 });
    expectRel(deep.coverMSvPerYear, 106.0325, 1e-9);
    expectRel(deep.crewMSvPerYear, 106.0325 * (144 / 168) + 306.6 * (24 / 168), 1e-12);
    expectRel(deep.careerLimitDays, (600 / deep.crewMSvPerYear) * 365, 1e-12);
    // Past the measured end it keeps falling at the last rate, without a step.
    expectRel(galacticDoseMSvPerDay(500) / galacticDoseMSvPerDay(400), 0.22 / 0.361, 1e-12);
    expectRel(galacticDoseMSvPerDay(400.001), galacticDoseMSvPerDay(400), 1e-5);
  });

  test("time outside sets a floor no cover can lower, and nothing else moves", () => {
    const covered = { tHabitatCoverM: 5 };
    const inside = simulate({ ...covered, hoursOutsidePerWeek: 0 });
    const outside = simulate({ ...covered, hoursOutsidePerWeek: 168 });
    expect(inside.dose.crewMSvPerYear).toBe(inside.dose.coverMSvPerYear);
    expectRel(outside.dose.crewMSvPerYear, outside.dose.bareMSvPerYear, 1e-12);
    expect({ ...outside, dose: null, params: null }).toEqual({ ...inside, dose: null, params: null });
  });
});

describe("v0.54 crossover beside a crater cable", () => {
  test("solar can win a band in the middle, whose upper end is the crossover", () => {
    // The cable outweighs the smallest reactor, two heavy converters outweigh solar in the middle, and scale wins the top.
    const params: SimParams = {
      ...DEFAULTS, site: "polar", craterSupply: "cable", fissionMassBasis: "nearTerm",
      nReactors: 2, SEreactants: 2000, Rarray: 5, mNearBraytonKg: 8000
    };
    const { solarSlopeKgPerKw: beta, pCritW } = simulate(params).power;
    const gap = (kw: number): number => solarMassAtKwe(params, beta, kw) - nuclearMassAtKwe(params, kw);
    const crossover = pCritW / 1000;
    expectRel(crossover, 178.76821395342697, 1e-6);
    expect(gap(1e-3)).toBeGreaterThan(0);
    expect(gap(40)).toBeLessThan(0);
    expect(gap(crossover * 0.99)).toBeLessThan(0);
    expect(gap(crossover * 1.01)).toBeGreaterThan(0);
    // One reactor of the usual near-term mass leaves solar no band, so fission wins at every size.
    expect(simulate({ site: "polar", craterSupply: "cable", fissionMassBasis: "nearTerm" }).power.pCritW).toBe(0);
  });
});

describe("warnings", () => {
  test("public simulate() emits reachable warnings", () => {
    expect(warningIds(simulate({ jOperating: 10000, Dox: 1e-11 })).has("anode-current")).toBe(true);
    expect(warningIds(simulate({ castDeltaT: 200 })).has("thermal-stress")).toBe(true);
    expect(warningIds(simulate({ targetKgPerDay: 1 })).has("param-clamped")).toBe(true);
    expect(warningIds(simulate({ M0leo: 500_000, dvTotal: 6500, IspLander: 310, MdryLander: 200_000 })).has("lander-no-payload")).toBe(true);
  });

  test("module-level tests cover branches outside bounded public inputs", () => {
    const constructionParams: SimParams = {
      ...DEFAULTS,
      rhoGasPlume: 0.1,
      vGasPlume: 4000,
      Cf: 0.02,
      tauAllowable: 100,
      FS: 4
    };
    const construction = simulateConstruction(constructionParams, 1000);
    expect(construction.warnings.some((warning) => warning.id === "pad-shear")).toBe(true);

    const powerParams: SimParams = { ...DEFAULTS, kConversionKgPerKwe: 1000, bFissionScale: 1 };
    const power = simulatePower(powerParams, 1000);
    expect(power.warnings.some((warning) => warning.id === "beta-le-alpha")).toBe(true);
  });
});

describe("v0.59 haul energy, roads, and wheel dust", () => {
  test("driving is a quarter of the mining energy at 100 m and follows haul, speed, and load", () => {
    const plain = simulate({}).excavation;
    expect(plain.miningJPerKg).toBe(DEFAULTS.eMining);
    expectRel(plain.driveJPerKg, 2634.17, 1e-5);
    const digging = plain.miningJPerKg - plain.driveJPerKg;
    for (const params of [{ haulDistanceM: 1000 }, { haulDistanceM: 20 }, { excavatorSpeedMps: 1 }, { excavatorPayloadKg: 300 }]) {
      const moved = simulate(params).excavation;
      expectRel(moved.miningJPerKg - moved.driveJPerKg, digging, 1e-9);
    }
    expectRel(simulate({ haulDistanceM: 1000 }).excavation.driveJPerKg, 10 * plain.driveJPerKg, 1e-9);
    expect(simulate({ excavatorSpeedMps: 1 }).excavation.driveJPerKg).toBeLessThan(plain.driveJPerKg);
    // The least mining energy over the shortest haul still costs something.
    expect(simulate({ eMining: 3000, haulDistanceM: 20, excavatorSpeedMps: 1, excavatorPayloadKg: 500 }).excavation.miningJPerKg).toBeGreaterThan(0);
  });

  test("a road saves its share of driving, lands its machines, and takes its days", () => {
    for (const params of [{ haulDistanceM: 1000 }, { site: "polar" as const }, { equatorialProcess: "ilmenite" as const, haulDistanceM: 1000 }]) {
      const bare = simulate(params);
      const road = simulate({ ...params, haulRoad: "graded" });
      expectRel(road.excavation.driveJPerKg, 0.85 * bare.excavation.driveJPerKg, 1e-9);
      expect(road.excavation.surfaceDriveW).toBe(bare.excavation.surfaceDriveW);
      expect(road.logistics.manifest).toContainEqual({ subsystem: "haul road machinery", massKg: 3020 });
      expect(road.campaign.firstProductDay).toBeGreaterThanOrEqual(bare.campaign.firstProductDay);
      expect(bare.sitePrep.roadKm + bare.sitePrep.roadDays + bare.sitePrep.roadEnergyKWh + bare.sitePrep.roadMassKg).toBe(0);
    }
    const road = simulate({ haulDistanceM: 1000, haulRoad: "graded" }).sitePrep;
    expectRel(road.roadKm, 3, 1e-12);
    expectRel(road.roadDays, 3.994, 0.001);
    expectRel(road.roadEnergyKWh, 780, 1e-9);
  });

  test("a road pays in landed mass only for the largest ilmenite plants on the longest hauls", () => {
    const extraKg = (params: Partial<SimParams>) =>
      simulate({ ...params, haulRoad: "graded" }).logistics.totalInfraMassKg - simulate(params).logistics.totalInfraMassKg;
    expect(extraKg({})).toBeGreaterThan(3000);
    expect(extraKg({ site: "polar", haulDistanceM: 1000 })).toBeGreaterThan(2900);
    expect(extraKg({ equatorialProcess: "ilmenite", haulDistanceM: 1000 })).toBeGreaterThan(2500);
    expect(extraKg({ equatorialProcess: "ilmenite", haulDistanceM: 1000, targetKgPerDay: 10000 })).toBeLessThan(0);
  });
});
