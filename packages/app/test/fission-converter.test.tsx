// @vitest-environment jsdom
import { DEFAULTS, PARAM_META, simulate } from "@selene-isru/engine";
import type { SimParams } from "@selene-isru/engine";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { inputActivity } from "../src/analysis/activity";
import { GOALS, optimize } from "../src/analysis/brief";
import { appliesToCase, FRONTIER_PARAMS } from "../src/analysis/sweep";
import { ControlGroups } from "../src/components/ControlRail";
import { PowerTrade } from "../src/components/panels/PowerTrade";
import { GROUPS, railModeParamsForGroup, railParamsForGroup } from "../src/controls/manifest";
import { evidenceForParam } from "../src/controls/evidence";
import { parseParams, serializeParams } from "../src/lib/url";
import { useStore } from "../src/state/store";

const power = GROUPS.find((item) => item.id === "power")!;
const brayton: SimParams = { ...DEFAULTS };
const stirling: SimParams = { ...DEFAULTS, fissionConverter: "stirling" };
const shown = (params: SimParams) => railParamsForGroup(power, params).map((def) => String(def.key));
const BRAYTON_KEYS = ["etaCompressor", "etaTurbine", "epsRecuperator", "fPressureLoss", "epsGasCooler", "crGasCooler", "dTBraytonDerateK", "etaAlternator", "kConversionKgPerKwe"];
const STIRLING_KEYS = ["fCarnotStirling", "dfCarnotStirling", "kConversionStirlingKgPerKwe", "bStirlingScale"];
const THERMOELECTRIC_KEYS = ["zTThermoelectric", "kConversionThermoelectricKgPerKwe"];
const thermoelectric: SimParams = { ...DEFAULTS, fissionConverter: "thermoelectric" };

afterEach(() => {
  cleanup();
  act(() => useStore.getState().applyPatch({ ...DEFAULTS }));
});

describe("fission converter (v0.23)", () => {
  it("offers the converter at both sites, beside the polar illumination profile", () => {
    expect(railModeParamsForGroup(power, brayton)).toEqual(["fissionConverter", "fissionSiting", "cableForm", "powerStrings", "fissionMassBasis", "storageType"]);
    expect(railModeParamsForGroup(power, { ...brayton, site: "polar" })).toEqual(["polarProfileMode", "fissionConverter", "fissionSiting", "cableForm", "powerStrings", "fissionMassBasis", "storageType"]);
  });

  it("shows only the chosen converter's inputs, and the hidden ones are inert", () => {
    expect(shown(brayton)).toEqual(expect.arrayContaining(BRAYTON_KEYS));
    expect(shown(brayton)).not.toEqual(expect.arrayContaining(STIRLING_KEYS.slice(0, 1)));
    expect(shown(stirling)).toEqual(expect.arrayContaining(STIRLING_KEYS));
    for (const key of BRAYTON_KEYS) expect(shown(stirling)).not.toContain(key);
    // The shared reactor, shield, radiator, and temperatures stay with both.
    for (const key of ["Tsource", "Tsink", "kReactorKgPerKwt", "bFissionScale", "MshieldKg", "dSeparationKm", "kRadiatorPanelKgPerM2", "kHeatTransportKgPerKwt"]) {
      expect(shown(stirling)).toContain(key);
      expect(shown(brayton)).toContain(key);
    }
    for (const key of STIRLING_KEYS) expect(inputActivity(brayton, key as keyof SimParams).activity).toBe("no-effect");
    for (const key of BRAYTON_KEYS) expect(inputActivity(stirling, key as keyof SimParams).activity).toBe("no-effect");
  });

  it("switches from the rail, with its evidence, and round-trips through a link", () => {
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Power$/ }));
    const select = screen.getByRole("combobox", { name: /FISSION CONVERTER/ });
    fireEvent.change(select, { target: { value: "stirling" } });
    expect(useStore.getState().params.fissionConverter).toBe("stirling");
    expect(useStore.getState().result.power.nuclearMassKg).toBe(simulate(stirling).power.nuclearMassKg);
    expect(screen.getByText(/larger fraction of Carnot as its temperature ratio widens/)).toBeTruthy();
    const meta = PARAM_META.fCarnotStirling;
    const evidence = evidenceForParam({ key: "fCarnotStirling", group: meta.group, source: meta.source, min: meta.min, max: meta.max, unit: meta.unit });
    expect(evidence.validity).toMatch(/Mason 2006's two Stirling converters/);
    expect(evidence.sourceUrl).toBe("https://ntrs.nasa.gov/citations/20060011236");
    expect(serializeParams(stirling)).toContain("fissionConverter=stirling");
    expect(parseParams("fissionConverter=stirling")).toEqual({ fissionConverter: "stirling" });
    expect(parseParams("fissionConverter=rankine")).toEqual({});
  });

  it("switches the reactor's siting, showing only the chosen siting's shield (v0.26)", () => {
    const buried: SimParams = { ...DEFAULTS, fissionSiting: "buried" };
    expect(shown(brayton)).toEqual(expect.arrayContaining(["MshieldKg", "nShieldDistance", "dSeparationKm"]));
    expect(shown(brayton)).not.toContain("MshieldBuriedKg");
    expect(shown(buried)).toEqual(expect.arrayContaining(["MshieldBuriedKg", "dSeparationKm", "nShield"]));
    for (const key of ["MshieldKg", "nShieldDistance"]) expect(shown(buried)).not.toContain(key);
    expect(inputActivity(brayton, "MshieldBuriedKg").activity).toBe("no-effect");
    for (const key of ["MshieldKg", "nShieldDistance"] as const) expect(inputActivity(buried, key).activity).toBe("no-effect");
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Power$/ }));
    fireEvent.change(screen.getByRole("combobox", { name: /REACTOR SITING/ }), { target: { value: "buried" } });
    expect(useStore.getState().params.fissionSiting).toBe("buried");
    expect(useStore.getState().result.power.shieldMassKg).toBe(simulate(buried).power.shieldMassKg);
    expect(screen.getByText(/Regolith shields the outpost/)).toBeTruthy();
    expect(serializeParams(buried)).toContain("fissionSiting=buried");
    expect(parseParams("fissionSiting=buried")).toEqual({ fissionSiting: "buried" });
    expect(parseParams("fissionSiting=underground")).toEqual({});
  });

  it("hides the reactor behind terrain, reading only its own shield (v0.41)", () => {
    const hidden: SimParams = { ...DEFAULTS, fissionSiting: "terrain", dSeparationKm: 0.3 };
    expect(shown(hidden)).toEqual(expect.arrayContaining(["MshieldTerrainKg", "nShieldDistance", "kConverterRadiatorKgPerM2", "TConverterK", "PControlKw"]));
    for (const key of ["MshieldBermKg", "MshieldBuriedKg", "dReactorHoleM", "hReactorBermM"] as const) {
      expect(shown(hidden)).not.toContain(key);
      expect(inputActivity(hidden, key).activity).toBe("no-effect");
    }
    expect(shown(brayton)).not.toContain("MshieldTerrainKg");
    expect(inputActivity(brayton, "MshieldTerrainKg").activity).toBe("no-effect");
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Power$/ }));
    fireEvent.change(screen.getByRole("combobox", { name: /REACTOR SITING/ }), { target: { value: "terrain" } });
    expect(useStore.getState().result.power.shieldMassKg).toBeLessThan(simulate(DEFAULTS).power.shieldMassKg);
    expect(screen.getByText(/does not check that the ground is there/)).toBeTruthy();
    expect(parseParams(serializeParams(hidden))).toEqual({ fissionSiting: "terrain", dSeparationKm: 0.3 });
  });

  it("offers a regolith berm, reading only its own shield and ring (v0.34)", () => {
    const berm: SimParams = { ...DEFAULTS, fissionSiting: "berm", dSeparationKm: 0.15 };
    expect(shown(berm)).toEqual(expect.arrayContaining(["MshieldBermKg", "hReactorBermM", "rReactorBermM", "nShieldDistance"]));
    for (const key of ["MshieldKg", "MshieldBuriedKg", "dReactorHoleM"] as const) {
      expect(shown(berm)).not.toContain(key);
      expect(inputActivity(berm, key).activity).toBe("no-effect");
    }
    for (const key of ["MshieldBermKg", "hReactorBermM", "rReactorBermM"] as const) expect(shown(brayton)).not.toContain(key);
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Power$/ }));
    fireEvent.change(screen.getByRole("combobox", { name: /REACTOR SITING/ }), { target: { value: "berm" } });
    expect(screen.getByText(/A ring of heaped regolith/)).toBeTruthy();
    expect(parseParams(serializeParams(berm))).toEqual({ fissionSiting: "berm", dSeparationKm: 0.15 });
  });

  it("switches the cable between AC and DC from the rail, and round-trips it (v0.28, AC default since v0.30)", () => {
    expect(DEFAULTS.cableForm).toBe("ac");
    const dc: SimParams = { ...DEFAULTS, cableForm: "dc" };
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Power$/ }));
    fireEvent.change(screen.getByRole("combobox", { name: /TRANSMISSION/ }), { target: { value: "dc" } });
    expect(useStore.getState().params.cableForm).toBe("dc");
    expect(useStore.getState().result.power.cableMassKg).toBe(simulate(dc).power.cableMassKg);
    expect(serializeParams(dc)).toContain("cableForm=dc");
    expect(serializeParams(DEFAULTS)).not.toContain("cableForm");
    expect(parseParams("cableForm=dc")).toEqual({ cableForm: "dc" });
    expect(parseParams("cableForm=hvdc")).toEqual({});
  });

  it("splits the plant into power strings from the rail, and round-trips the layout (v0.31)", () => {
    expect(DEFAULTS.powerStrings).toBe("4x25");
    const spare: SimParams = { ...DEFAULTS, powerStrings: "2x100" };
    const stirling: SimParams = { ...DEFAULTS, fissionConverter: "stirling" };
    // Each converter's string mass shows only with that converter.
    expect(shown(brayton)).toContain("mStringBraytonKg");
    expect(shown(brayton)).not.toContain("mStringStirlingKg");
    expect(shown(stirling)).toContain("mStringStirlingKg");
    expect(shown(stirling)).not.toContain("mStringBraytonKg");
    expect(inputActivity(stirling, "mStringBraytonKg").activity).toBe("no-effect");
    expect(inputActivity(brayton, "mStringBraytonKg").changed).toContain("power.stringFixedKg");
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Power$/ }));
    fireEvent.change(screen.getByRole("combobox", { name: /POWER STRINGS/ }), { target: { value: "2x100" } });
    expect(useStore.getState().params.powerStrings).toBe("2x100");
    expect(useStore.getState().result.power.nuclearMassKg).toBe(simulate(spare).power.nuclearMassKg);
    expect(serializeParams(spare)).toContain("powerStrings=2x100");
    expect(parseParams("powerStrings=2x100")).toEqual({ powerStrings: "2x100" });
    expect(parseParams("powerStrings=3x33")).toEqual({});
    for (const key of ["powerStrings", "mStringBraytonKg", "mStringStirlingKg"] as const) {
      const meta = PARAM_META[key];
      const evidence = evidenceForParam({ key, group: meta.group, source: meta.source, min: "min" in meta ? meta.min : 0, max: "max" in meta ? meta.max : 0, unit: meta.unit });
      expect(evidence.sourceUrl).toContain("ntrs.nasa.gov");
      expect(evidence.validity.length).toBeGreaterThan(100);
    }
  });

  it("shows each transmission and siting input only where it acts (v0.30)", () => {
    const dc: SimParams = { ...DEFAULTS, cableForm: "dc" };
    const buried: SimParams = { ...DEFAULTS, fissionSiting: "buried" };
    // The skin depth's frequency acts only on an AC line; the hole only under a buried reactor.
    expect(shown(brayton)).toContain("fAcHz");
    expect(shown(dc)).not.toContain("fAcHz");
    expect(inputActivity(dc, "fAcHz").activity).toBe("no-effect");
    for (const key of ["dReactorHoleM", "zReactorHoleM"] as const) {
      expect(shown(brayton)).not.toContain(key);
      expect(shown(buried)).toContain(key);
      expect(inputActivity(brayton, key).activity).toBe("no-effect");
    }
    // The converters' efficiencies drive the result; the hole's size only the campaign's first-product check.
    expect(shown(brayton)).toEqual(expect.arrayContaining(["etaTransformer", "etaRectifier", "etaDcDcConverter", "etaPowerDistribution"]));
    expect(inputActivity(brayton, "etaTransformer").activity).toBe("drives-results");
    expect(inputActivity(dc, "etaDcDcConverter").activity).toBe("drives-results");
    expect(inputActivity(brayton, "fAcHz").changed).toContain("power.cableRadiusToSkinDepth");
    for (const key of ["etaTransformer", "etaRectifier", "etaDcDcConverter", "etaPowerDistribution", "fAcHz", "dReactorHoleM", "zReactorHoleM"] as const) {
      const meta = PARAM_META[key];
      const evidence = evidenceForParam({ key, group: meta.group, source: meta.source, min: meta.min, max: meta.max, unit: meta.unit });
      expect(evidence.validity.length).toBeGreaterThan(100);
      expect(evidence.sourceUrl).toContain("ntrs.nasa.gov");
    }
  });

  it("shows the line-of-sight horizon's heights, a check that moves no mass (v0.29)", () => {
    const buried: SimParams = { ...DEFAULTS, fissionSiting: "buried" };
    expect(shown(brayton)).toEqual(expect.arrayContaining(["hOutpostM", "hReactorM"]));
    // A buried reactor's core sits below the surface, so its height is hidden and inert.
    expect(shown(buried)).toContain("hOutpostM");
    expect(shown(buried)).not.toContain("hReactorM");
    expect(inputActivity(buried, "hReactorM").activity).toBe("no-effect");
    // Either height moves only the horizon: a check, not a result.
    for (const key of ["hOutpostM", "hReactorM"] as const) {
      const report = inputActivity(brayton, key);
      expect(report.activity).toBe("checks-only");
      expect(report.changed).toContain("power.horizonKm");
    }
    for (const key of ["hOutpostM", "hReactorM"] as const) {
      const meta = PARAM_META[key];
      const evidence = evidenceForParam({ key, group: meta.group, source: meta.source, min: meta.min, max: meta.max, unit: meta.unit });
      expect(evidence.sourceUrl).toBe("https://ntrs.nasa.gov/citations/20220002315");
      expect(evidence.sourceSection).toContain("2.4 km lunar horizon");
    }
  });

  it("points the analysis tools' conversion-mass lever at the chosen converter", () => {
    // The frontier (and the uncertainty panel, through the same filter) offers
    // only the conversion mass the case's converter reads.
    const axes = (params: SimParams) => FRONTIER_PARAMS.filter((param) => appliesToCase(param, params)).map((param) => param.key);
    expect(axes(brayton)).toContain("kConversionKgPerKwe");
    expect(axes(brayton)).not.toContain("kConversionStirlingKgPerKwe");
    expect(axes(stirling)).toContain("kConversionStirlingKgPerKwe");
    expect(axes(stirling)).not.toContain("kConversionKgPerKwe");
    // The Brief varies the Stirling coefficient on a Stirling case.
    const { all: candidates } = optimize(stirling, GOALS[0]!.constraints);
    const levels = new Set(candidates.map((candidate) => candidate.params.kConversionStirlingKgPerKwe));
    expect(levels.size).toBeGreaterThan(1);
    expect(new Set(candidates.map((candidate) => candidate.params.kConversionKgPerKwe))).toEqual(new Set([DEFAULTS.kConversionKgPerKwe]));
  });

  it("offers a static thermoelectric converter with only its own inputs (v0.32)", () => {
    expect(shown(thermoelectric)).toEqual(expect.arrayContaining(THERMOELECTRIC_KEYS));
    for (const key of [...BRAYTON_KEYS, ...STIRLING_KEYS, "mStringBraytonKg", "mStringStirlingKg"]) {
      expect(shown(thermoelectric)).not.toContain(key);
      expect(inputActivity(thermoelectric, key as keyof SimParams).activity).toBe("no-effect");
    }
    for (const key of THERMOELECTRIC_KEYS) {
      expect(shown(brayton)).not.toContain(key);
      expect(shown(stirling)).not.toContain(key);
      expect(inputActivity(brayton, key as keyof SimParams).activity).toBe("no-effect");
      expect(inputActivity(thermoelectric, key as keyof SimParams).activity).toBe("drives-results");
    }
    // The Stirling's slope with temperature acts only on a Stirling.
    expect(inputActivity(stirling, "dfCarnotStirling").activity).toBe("drives-results");
    expect(shown(brayton)).not.toContain("dfCarnotStirling");
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Power$/ }));
    fireEvent.change(screen.getByRole("combobox", { name: /FISSION CONVERTER/ }), { target: { value: "thermoelectric" } });
    expect(useStore.getState().params.fissionConverter).toBe("thermoelectric");
    expect(useStore.getState().result.power.nuclearMassKg).toBe(simulate(thermoelectric).power.nuclearMassKg);
    expect(screen.getByText(/Thermoelectric couples have no moving parts/)).toBeTruthy();
    expect(serializeParams(thermoelectric)).toContain("fissionConverter=thermoelectric");
    expect(parseParams("fissionConverter=thermoelectric")).toEqual({ fissionConverter: "thermoelectric" });
    for (const key of ["dfCarnotStirling", "zTThermoelectric", "kConversionThermoelectricKgPerKwe"] as const) {
      const meta = PARAM_META[key];
      const evidence = evidenceForParam({ key, group: meta.group, source: meta.source, min: meta.min, max: meta.max, unit: meta.unit });
      expect(evidence.sourceUrl).toBe("https://ntrs.nasa.gov/citations/20060011236");
      expect(evidence.validity.length).toBeGreaterThan(100);
    }
    // The analysis tools vary the thermoelectric conversion mass on a thermoelectric case.
    const axes = FRONTIER_PARAMS.filter((param) => appliesToCase(param, thermoelectric)).map((param) => param.key);
    expect(axes).toContain("kConversionThermoelectricKgPerKwe");
    expect(axes).not.toContain("kConversionKgPerKwe");
    const { all: candidates } = optimize(thermoelectric, GOALS[0]!.constraints);
    expect(new Set(candidates.map((candidate) => candidate.params.kConversionThermoelectricKgPerKwe)).size).toBeGreaterThan(1);
  });

  it("runs a Brayton below the temperature it was built for (v0.42)", () => {
    // The panel's chart sizes itself with ResizeObserver, which jsdom lacks.
    globalThis.ResizeObserver ??= class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
    const cooler: SimParams = { ...DEFAULTS, dTBraytonDerateK: 100 };
    expect(inputActivity(brayton, "dTBraytonDerateK").activity).toBe("drives-results");
    expect(parseParams(serializeParams(cooler))).toEqual({ dTBraytonDerateK: 100 });
    render(<PowerTrade />);
    expect(screen.queryByText(/below its design/)).toBeNull();
    act(() => useStore.getState().setParam("dTBraytonDerateK", 100));
    expect(screen.getByText(/100 K below its design · each converter makes 74% of its power/)).toBeTruthy();
    for (const key of ["epsGasCooler", "crGasCooler", "dTBraytonDerateK", "kRadiatorPanelKgPerM2", "kHeatTransportKgPerKwt"] as const) {
      const meta = PARAM_META[key];
      const evidence = evidenceForParam({ key, group: meta.group, source: meta.source, min: meta.min, max: meta.max, unit: meta.unit });
      expect(evidence.sourceUrl).toMatch(/ntrs\.nasa\.gov/);
      expect(evidence.validity.length).toBeGreaterThan(100);
    }
  });
});
