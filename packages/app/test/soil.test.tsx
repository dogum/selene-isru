// @vitest-environment jsdom
import { DEFAULTS, simulate, SOILS, type SimParams } from "@selene-isru/engine";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AssayChart } from "../src/components/panels/AssayChart";
import { ControlGroups } from "../src/components/ControlRail";
import { GROUPS, railModeParamsForGroup } from "../src/controls/manifest";
import { upgradeLegacyDesign, upgradeLegacyParams } from "../src/lib/legacyParams";
import { SOIL_KEYS } from "../src/lib/soil";
import { parseParams, serializeParams } from "../src/lib/url";
import { PRESETS } from "../src/presets";
import { useStore } from "../src/state/store";

const OLD_MARE = { oxideSiO2: 0.45, oxideTiO2: 0.04, oxideAl2O3: 0.13, oxideFeO: 0.18, oxideMgO: 0.09, oxideCaO: 0.11 };
const OLD_HIGHLANDS = { oxideSiO2: 0.45, oxideTiO2: 0.01, oxideAl2O3: 0.28, oxideFeO: 0.06, oxideMgO: 0.07, oxideCaO: 0.13 };
const run = (raw: object) => simulate({ ...DEFAULTS, ...raw } as SimParams);

describe("soils (v0.46)", () => {
  beforeAll(() => {
    vi.stubGlobal("ResizeObserver", class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    });
  });

  afterEach(() => {
    cleanup();
    useStore.getState().applyPatch({});
  });

  it("picks a soil in the rail and starts hand-set soil from the one in use", () => {
    useStore.getState().applyPatch({ site: "ridge" });
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^.?\s*Extraction — MRE/ }));
    const picker = screen.getByLabelText("SOIL") as HTMLSelectElement;
    expect(picker.selectedOptions[0]!.textContent).toBe("SITE'S OWN: HIGHLANDS");
    const before = useStore.getState().result;
    fireEvent.change(picker, { target: { value: "custom" } });
    const { params, result } = useStore.getState();
    for (const key of SOIL_KEYS) expect(params[key], key).toBe(SOILS.highlands[key]);
    // Same oxygen, current, and heat; only the hand-set soil's heat capacity is mare's.
    expect(result.electrolysis.xO2Effective / before.electrolysis.xO2Effective).toBeCloseTo(1, 3);
    expect(result.energy.secTotal_kWhPerKg / before.energy.secTotal_kWhPerKg).toBeCloseTo(1, 2);
    fireEvent.change(picker, { target: { value: "site" } });
    expect(useStore.getState().result.energy).toEqual(before.energy);
    // One step, one undo.
    useStore.getState().undoParams();
    expect(useStore.getState().params.soilType).toBe("custom");
  });

  it("shows the soil fed, not the hand-set inputs", () => {
    useStore.getState().applyPatch({ site: "ridge" });
    render(<AssayChart />);
    expect(screen.getByText(/SOIL: HIGHLANDS/)).toBeTruthy();
    expect(screen.getByText("25.1%")).toBeTruthy();
    expect(screen.getAllByText("IN SLAG")).toHaveLength(2);
  });

  it("offers the picker only where soil is melted", () => {
    const group = GROUPS.find((item) => item.id === "extraction-mre")!;
    expect(railModeParamsForGroup(group, DEFAULTS)).toEqual(["soilType"]);
    expect(railModeParamsForGroup(group, { ...DEFAULTS, equatorialProcess: "ilmenite" })).toEqual([]);
  });

  it("keeps the oxides a case was saved with", () => {
    // A Moon Base preset from before v0.46, saved whole or shared as a link.
    const saved = upgradeLegacyParams({ site: "ridge", ...OLD_HIGHLANDS, etaCurrent: 0.72 }) as Partial<SimParams>;
    expect(saved).toMatchObject({ soilType: "custom", ...OLD_HIGHLANDS, etaCurrent: 0.72 });
    const link = parseParams("site=ridge&oxideTiO2=0.01&oxideAl2O3=0.28&oxideFeO=0.06&oxideMgO=0.07&oxideCaO=0.13");
    expect(link).toMatchObject({ soilType: "custom", ...OLD_HIGHLANDS });
    // Saved whole at the equator with the old mare defaults: the site's soil, with nothing left marked as changed.
    const plain = upgradeLegacyParams({ site: "equatorial", ...OLD_MARE, etaCurrent: 0.72, cpRegMelt: 1035 });
    expect(plain).toEqual({ site: "equatorial" });
    expect(run(plain)).toEqual(simulate({}));
    // A plain Moon Base link moves to highlands, which is the correction.
    expect(run(parseParams("site=ridge")).electrolysis.soil).toBe("highlands");
    // A Custom Site design gets the same treatment.
    const design = upgradeLegacyDesign({ schema: "selene-site-design", params: { site: "equatorial", ...OLD_HIGHLANDS } });
    expect(design).toMatchObject({ params: { soilType: "custom", oxideAl2O3: 0.28 } });
    expect(upgradeLegacyDesign("not a design")).toBe("not a design");
  });

  it("round-trips a soil, and says which one when hand-set oxides linger", () => {
    for (const patch of [
      { soilType: "highTiMare" as const },
      { site: "ridge" as const, soilType: "custom" as const, oxideFeO: 0.1 },
      { soilType: "site" as const, oxideFeO: 0.1 }
    ]) {
      const params = { ...DEFAULTS, ...patch };
      expect({ ...DEFAULTS, ...parseParams(serializeParams(params)) }).toEqual(params);
    }
    expect(parseParams("soilType=bogus")).toEqual({});
  });

  it("feeds the Moon Base presets the site's soil", () => {
    for (const preset of PRESETS.filter((item) => item.id.startsWith("moon-base"))) {
      expect(simulate(preset.patch).electrolysis.soil, preset.id).toBe("highlands");
    }
  });
});
