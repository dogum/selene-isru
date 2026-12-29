// @vitest-environment jsdom
import { DEFAULTS, PARAM_META, PHYSICAL_CONSTANTS, simulate } from "@selene-isru/engine";
import type { SimParams } from "@selene-isru/engine";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { inputActivity } from "../src/analysis/activity";
import { ControlGroups } from "../src/components/ControlRail";
import { PowerTrade } from "../src/components/panels/PowerTrade";
import { evidenceForParam } from "../src/controls/evidence";
import { GROUPS, railParamsForGroup } from "../src/controls/manifest";
import { parseParams, serializeParams } from "../src/lib/url";
import { useStore } from "../src/state/store";
import { cutsRimBenches, EXTRA_REACTOR_CAP, extraReactorCount, qualityProfile, radiatorWingScale, reactorRadiatorScale } from "../src/viewer/bindings";
import { PolarDiorama } from "../src/viewer/dioramas/polar";

const power = GROUPS.find((item) => item.id === "power")!;
const shown = (params: SimParams) => railParamsForGroup(power, params).map((def) => def.key);
const FLEET: Array<keyof SimParams> = ["nReactors", "nReactorsSpare"];
const NEAR = { brayton: ["mNearBraytonKg", "bNearBrayton"], stirling: ["mNearStirlingKg", "bNearStirling"] } as const;
const MEGAWATT: Array<keyof SimParams> = ["kReactorKgPerKwt", "bFissionScale", "kRadiatorPanelKgPerM2", "kHeatTransportKgPerKwt"];

afterEach(() => {
  cleanup();
  act(() => useStore.getState().applyPatch({ ...DEFAULTS }));
});

describe("several reactors and near-term masses (v0.54)", () => {
  it("shows only the masses a case reads, and the hidden ones are inert", () => {
    for (const fissionConverter of ["brayton", "stirling", "thermoelectric"] as const) {
      const heavy: SimParams = { ...DEFAULTS, fissionConverter };
      const near: SimParams = { ...heavy, fissionMassBasis: "nearTerm" };
      expect(shown(heavy)).toEqual(expect.arrayContaining([...FLEET, ...MEGAWATT]));
      expect(shown(near)).toEqual(expect.arrayContaining(FLEET));
      for (const [converter, keys] of Object.entries(NEAR)) {
        for (const key of keys) {
          expect(shown(heavy)).not.toContain(key);
          expect(inputActivity(heavy, key).activity, key).toBe("no-effect");
          expect(shown(near).includes(key), `${key} ${fissionConverter}`).toBe(converter === fissionConverter);
        }
      }
      for (const key of MEGAWATT) {
        // No near-term thermoelectric exists, so it keeps the megawatt-class masses.
        expect(shown(near).includes(key), key).toBe(fissionConverter === "thermoelectric");
        if (fissionConverter !== "thermoelectric") expect(inputActivity(near, key).activity, key).toBe("no-effect");
      }
    }
    for (const key of ["nReactors", "nReactorsSpare", ...NEAR.brayton, ...NEAR.stirling] as const) {
      const { group, source, min, max, unit } = PARAM_META[key];
      expect(evidenceForParam({ key, group, source, min, max, unit }).sourceUrl, key).toBe("https://ntrs.nasa.gov/citations/20250000841");
    }
  });

  it("sets the basis from the rail, says what a failure costs, and travels in a link", () => {
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Power$/ }));
    expect(document.body.textContent).toMatch(/One reactor carries the load, 1\.03\sMW\. Losing it stops the plant\./);
    act(() => useStore.getState().applyPatch({ nReactors: 2, nReactorsSpare: 1 }));
    expect(document.body.textContent).toMatch(/2 reactors share the load with 1 spare, 516\skW each, and their doses add, so each needs a heavier shield\. Losing one costs no power\./);
    act(() => useStore.getState().applyPatch({ nReactors: 4, nReactorsSpare: 0 }));
    expect(document.body.textContent).toMatch(/Losing one leaves 75% of it\./);
    expect(screen.queryByRole("combobox", { name: /POWER STRINGS/ })).not.toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: /REACTOR MASSES/ }), { target: { value: "nearTerm" } });
    // NASA's units come with their own strings.
    expect(screen.queryByRole("combobox", { name: /POWER STRINGS/ })).toBeNull();
    const { params, result } = useStore.getState();
    expect(result.power.nuclearMassKg).toBe(simulate({ nReactors: 4, fissionMassBasis: "nearTerm" }).power.nuclearMassKg);
    expect(parseParams(serializeParams(params))).toEqual({ nReactors: 4, fissionMassBasis: "nearTerm" });
    expect(parseParams("fissionMassBasis=someday")).toEqual({});
    cleanup();
    globalThis.ResizeObserver ??= class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
    act(() => useStore.getState().applyPatch({ fissionMassBasis: "nearTerm", fissionConverter: "stirling", nReactors: 11 }));
    render(<PowerTrade />);
    expect(document.body.textContent).toMatch(/REACTORS 11 landed · 93\.8\sKW each · 91% of the load with one down/);
    expect(document.body.textContent).toMatch(/4 × 25% · in NASA's unit mass · 88 converters of up to 25 kW/);
    expect(PHYSICAL_CONSTANTS.PStirlingUnitMaxKwe.value).toBe(25);
    // In the crater the solar cable's fixed mass outweighs a small near-term reactor, so the two never cross.
    act(() => useStore.getState().applyPatch({ site: "polar", fissionMassBasis: "nearTerm" }));
    expect(document.body.textContent).toMatch(/FISSION LIGHTER AT EVERY SIZE/);
    expect(document.body.textContent).toMatch(/REACTORS 1 landed · 257\sKW each · no power with one down/);
  });

  it("draws a reactor for each one landed, up to the room there is, with its share of the radiator", () => {
    const at = (patch: Partial<SimParams>) => simulate({ ...DEFAULTS, ...patch });
    expect(extraReactorCount(at({}))).toBe(0);
    expect(extraReactorCount(at({ nReactors: 2, nReactorsSpare: 1 }))).toBe(2);
    expect(extraReactorCount(at({ nReactors: 11 }))).toBe(EXTRA_REACTOR_CAP);
    // A plant on solar power has none to draw.
    expect(extraReactorCount(at({ targetKgPerDay: 10, nReactors: 40, fissionSiting: "surface" }))).toBe(
      at({ targetKgPerDay: 10, nReactors: 40 }).power.architecture === "solar" ? 0 : EXTRA_REACTOR_CAP
    );
    const four = at({ nReactors: 4 });
    expect(reactorRadiatorScale(four)).toBe(radiatorWingScale(four.power.radiatorM2 / 4));
  });

  it("cuts benches into the crater rim only for a case with more than one reactor", () => {
    expect(cutsRimBenches({ ...DEFAULTS, site: "polar" })).toBe(false);
    expect(cutsRimBenches({ ...DEFAULTS, site: "polar", nReactors: 1.9 })).toBe(false);
    expect(cutsRimBenches({ ...DEFAULTS, site: "polar", nReactorsSpare: 1 })).toBe(true);
    expect(cutsRimBenches({ ...DEFAULTS, site: "ridge", nReactors: 2 })).toBe(false);
    const natural = new PolarDiorama(qualityProfile(false, "low"));
    expect(natural.rimBenches).toBe(false);
    natural.dispose();
  });
});
