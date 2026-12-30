// @vitest-environment jsdom
import { DEFAULTS, simulate } from "@selene-isru/engine";
import type { SimParams } from "@selene-isru/engine";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CASE_SCHEMA, CASE_VERSION } from "../src/analysis/caseExport";
import { previewStudyExport } from "../src/analysis/studyExport";
import { upgradeLegacyParams } from "../src/lib/legacyParams";
import { parseParams, serializeParams } from "../src/lib/url";

// What a library case saved before v0.9 holds: every input, the retired ones included.
function savedBeforeV09(params: Partial<SimParams>, legacy: Record<string, number> = {}): Record<string, unknown> {
  const { zIceCover: _zIceCover, zIceMined: _zIceMined, ...current } = { ...DEFAULTS, ...params };
  return { ...current, eMining: 120_000, kExcFleet: 8.5, eIlmMining: 10_100, kIlmMiningMass: 0.0244, ...legacy };
}

describe("inputs renamed or retired in v0.9", () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.resetModules();
  });

  it("moves an ilmenite case's mining energy onto the shared key and drops the fleet coefficients", () => {
    const ilmenite = upgradeLegacyParams(savedBeforeV09({ equatorialProcess: "ilmenite" }));
    expect(ilmenite.eMining).toBe(10_100);
    // v0.12 lands whole excavators, so no per-kg fleet coefficient survives.
    for (const key of ["eIlmMining", "kIlmMiningMass", "kMiningMass", "kExcFleet"]) expect(ilmenite).not.toHaveProperty(key);
    // The ilmenite plant reads what the default ilmenite case reads.
    expect(simulate({ ...DEFAULTS, ...ilmenite } as SimParams)).toEqual(simulate({ ...DEFAULTS, equatorialProcess: "ilmenite" }));
  });

  it("keeps an MRE or polar case's mining energy and puts its fleet on the soil basis", () => {
    for (const site of ["equatorial", "polar"] as const) {
      const upgraded = upgradeLegacyParams(savedBeforeV09({ site }));
      // Energy per kg of soil meant the same thing before; only its default moved.
      expect(upgraded.eMining).toBe(120_000);
      for (const key of ["eIlmMining", "kIlmMiningMass", "kExcFleet"]) expect(upgraded).not.toHaveProperty(key);
    }
    // An ilmenite choice left over at the pole never reduced ilmenite.
    const polar = upgradeLegacyParams(savedBeforeV09({ site: "polar", equatorialProcess: "ilmenite" }, { eIlmMining: 40_000 }));
    expect(polar.eMining).toBe(120_000);
    const untouched = { ...DEFAULTS };
    expect(upgradeLegacyParams(untouched)).toBe(untouched);
  });

  it("drops the ilmenite inputs v0.10 turned into outcomes", () => {
    // Conversion now follows from temperature and residence time, and the
    // reactor splits into a hydrogen loop and a bed sized by its hold-up.
    const upgraded = upgradeLegacyParams({ ...DEFAULTS, equatorialProcess: "ilmenite", fIlmConversion: 0.5, kIlmReactorMass: 30 });
    expect(upgraded).not.toHaveProperty("fIlmConversion");
    expect(upgraded).not.toHaveProperty("kIlmReactorMass");
    expect(parseParams("equatorialProcess=ilmenite&fIlmConversion=0.5&kIlmReactorMass=30")).toEqual({ equatorialProcess: "ilmenite" });
    // A v0.8 case at its defaults reads the same plant: 90% and 18.6 kg per kg/day.
    const result = simulate({ ...DEFAULTS, ...upgraded } as SimParams).ilmenite!;
    expect(result.conversion).toBeCloseTo(0.9, 12);
  });

  it("drops the continuous fleet coefficient v0.12 replaced with whole excavators", () => {
    // A v0.9-v0.11 case carries kMiningMass; one vehicle's mass means something else.
    const upgraded = upgradeLegacyParams({ ...DEFAULTS, kMiningMass: 0.05 });
    expect(upgraded).not.toHaveProperty("kMiningMass");
    expect(simulate({ ...DEFAULTS, ...upgraded } as SimParams)).toEqual(simulate(DEFAULTS));
    expect(parseParams("kMiningMass=0.05&haulDistanceM=300")).toEqual({ haulDistanceM: 300 });
    // v0.18: one fission mass per kW of output has no single split into reactor and conversion.
    expect(upgradeLegacyParams({ ...DEFAULTS, alphaSpecific: 45 })).not.toHaveProperty("alphaSpecific");
    expect(parseParams("alphaSpecific=45&Tsink=500")).toEqual({ Tsink: 500 });
    // v0.20: a fraction of Carnot has no equivalent among the Brayton cycle's component efficiencies.
    expect(upgradeLegacyParams({ ...DEFAULTS, etaMech: 0.55 })).not.toHaveProperty("etaMech");
    expect(parseParams("etaMech=0.55&Tsink=420")).toEqual({ Tsink: 420 });
    // v0.24: the cycle takes its best pressure ratio, so a held one is an outcome, not an input.
    const held = upgradeLegacyParams({ ...DEFAULTS, rpBrayton: 2.5 });
    expect(held).not.toHaveProperty("rpBrayton");
    expect(simulate({ ...DEFAULTS, ...held } as SimParams)).toEqual(simulate(DEFAULTS));
    expect(parseParams("rpBrayton=2.5&Tsink=420")).toEqual({ Tsink: 420 });
  });

  it("drops the fixed icy-soil heat capacity v0.47 replaced, with the defaults refitted beside it", () => {
    const saved = upgradeLegacyParams({ ...DEFAULTS, site: "polar" as const, cpRegCold: 800, etaSubHeater: 0.4, Tsurface: 400 });
    for (const key of ["cpRegCold", "etaSubHeater", "Tsurface"]) expect(saved).not.toHaveProperty(key);
    // A value someone chose stays, and so does 40% in a record made since.
    expect(upgradeLegacyParams({ cpRegCold: 800, etaSubHeater: 0.5, Tsurface: 300 })).toEqual({ etaSubHeater: 0.5, Tsurface: 300 });
    expect(parseParams("site=polar&etaSubHeater=0.4")).toEqual({ site: "polar", etaSubHeater: 0.4 });
  });

  it("drops the reactor's loss fraction v0.40 replaced with a shell loss", () => {
    const held = upgradeLegacyParams({ ...DEFAULTS, fParasitic: 0.4, kReactorMass: 12 });
    expect(held).not.toHaveProperty("fParasitic");
    expect(held).toMatchObject({ mreShellLossKw: DEFAULTS.mreShellLossKw, kReactorMass: 12 });
    expect(parseParams("fParasitic=0.4&Vcell=4.6")).toEqual({ Vcell: 4.6 });
    // v0.42: the fitted gas cooler approach and the lumped radiator mass.
    const cooled = upgradeLegacyParams({ ...DEFAULTS, dTGasCoolerK: 50, kRadiatorKgPerM2: 3.87 });
    expect(cooled).toEqual(DEFAULTS);
    expect(parseParams("dTGasCoolerK=20&kRadiatorKgPerM2=5&Tsink=420")).toEqual({ Tsink: 420 });
  });

  it("reads a shared link made before v0.9", () => {
    expect(parseParams("equatorialProcess=ilmenite&eIlmMining=50000&kIlmMiningMass=0.1")).toEqual({
      equatorialProcess: "ilmenite",
      eMining: 50_000
    });
    expect(parseParams("kExcFleet=12&eIlmMining=50000&targetKgPerDay=500")).toEqual({ targetKgPerDay: 500 });
  });

  it("keeps the sunlight a Moon Base case was saved with before it had a location", () => {
    const { ridgeLocation: _new, ...saved } = { ...DEFAULTS, site: "ridge" as const, polarIlluminationFraction: 0.85 };
    expect(upgradeLegacyParams(saved)).toEqual({ ...saved, ridgeLocation: "manual" });
    expect(parseParams("site=ridge&polarLongestShadowHours=24")).toMatchObject({ ridgeLocation: "manual", polarLongestShadowHours: 24 });
    // A link that set no sunlight takes the new default, as any unset input does.
    expect(parseParams("site=ridge")).toEqual({ site: "ridge" });
    // A new link says which light it means, even when the hand-set values are idle.
    const idle = { ...DEFAULTS, site: "ridge" as const, polarIlluminationFraction: 0.85 };
    expect(parseParams(serializeParams(idle))).toEqual({ site: "ridge", ridgeLocation: "connecting-ridge", polarIlluminationFraction: 0.85 });
    expect(upgradeLegacyParams({ ...saved, site: "polar" })).not.toHaveProperty("ridgeLocation");
  });

  it("upgrades study and case files", () => {
    const study = previewStudyExport({
      schema: "selene-isru-study",
      version: 2,
      exportedAt: "2026-10-02T00:00:00.000Z",
      scenarios: [{
        id: "old-ilmenite", name: "Old ilmenite", kind: "authored",
        params: savedBeforeV09({ equatorialProcess: "ilmenite" }, { eIlmMining: 40_000 }),
        createdAt: 1, updatedAt: 2, pinned: false
      }]
    });
    expect(study.scenarios[0]!.params.eMining).toBe(40_000);
    expect(study.scenarios[0]!.params).not.toHaveProperty("eIlmMining");

    const caseFile = previewStudyExport({
      schema: CASE_SCHEMA,
      version: CASE_VERSION,
      case: { name: "Old ilmenite", kind: "authored" },
      params: savedBeforeV09({ equatorialProcess: "ilmenite" }, { kIlmMiningMass: 0.05 })
    });
    expect(caseFile.scenarios[0]!.params).not.toHaveProperty("kMiningMass");
    expect(caseFile.scenarios[0]!.params).not.toHaveProperty("kExcFleet");
  });

  it("upgrades the saved library when the app loads", async () => {
    window.localStorage.setItem("selene-isru.study-scenarios.v2", JSON.stringify([{
      id: "old-ilmenite", name: "Old ilmenite", kind: "authored",
      params: savedBeforeV09({ equatorialProcess: "ilmenite" }, { eIlmMining: 40_000 }),
      createdAt: 1, updatedAt: 2, pinned: false
    }]));
    const { useStore } = await import("../src/state/store");
    const saved = useStore.getState().scenarioLibrary.find((scenario) => scenario.id === "old-ilmenite")!;
    expect(saved.params.eMining).toBe(40_000);
    expect(saved.params).not.toHaveProperty("kMiningMass");
    expect(saved.params.excavatorMassKg).toBe(DEFAULTS.excavatorMassKg);
    expect(saved.params).not.toHaveProperty("eIlmMining");
  });
});

describe("the crater plant's laser beams, its only solar supply until v0.52", () => {
  it("stay in a case that tuned them, and give way to the cable in one that did not", () => {
    expect(upgradeLegacyParams({ site: "polar", rReceiver: 3 })).toEqual({ site: "polar", rReceiver: 3, craterSupply: "beam" });
    expect(upgradeLegacyParams({ site: "polar", chiIce: 0.03 })).toEqual({ site: "polar", chiIce: 0.03 });
    expect(upgradeLegacyParams({ site: "equatorial", rReceiver: 3 })).toEqual({ site: "equatorial", rReceiver: 3 });
    // A library case holds every input, so an old one keeps the result it was saved with.
    const { craterSupply: _new, ...saved } = { ...DEFAULTS, site: "polar" as const };
    const kept = upgradeLegacyParams(saved) as unknown as SimParams;
    expect(kept.craterSupply).toBe("beam");
    expect(simulate(kept).power.beamHardwareKg).toBeGreaterThan(0);
    // One saved since names its supply, and a link that tunes the beams' inputs says which it is.
    expect(upgradeLegacyParams({ ...DEFAULTS, site: "polar" })).toEqual({ ...DEFAULTS, site: "polar" });
    const query = serializeParams({ ...DEFAULTS, site: "polar", rReceiver: 3 });
    expect(parseParams(query)).toEqual({ site: "polar", rReceiver: 3, craterSupply: "cable" });
  });
});

describe("the crater's cover, a ratio until v0.49", () => {
  it("becomes the same cover in metres, and an untouched one takes the default", () => {
    const own = upgradeLegacyParams({ site: "polar", chiIce: 0.05, overburdenRatio: 2 });
    expect(own).toEqual({ site: "polar", chiIce: 0.05, zIceMined: 0.3, zIceCover: 0.6 });
    const result = simulate(own as Partial<SimParams>);
    expect(result.excavation.overburdenKgPerDay).toBeCloseTo(2 * result.production.regolithKgPerDay, 6);
    expect(upgradeLegacyParams({ site: "polar", overburdenRatio: 0.667 })).toEqual({ site: "polar" });
  });
});
