// @vitest-environment jsdom
import { DEFAULTS, PARAM_META, simulate } from "@selene-isru/engine";
import type { SimParams } from "@selene-isru/engine";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { inputActivity } from "../src/analysis/activity";
import { ControlGroups } from "../src/components/ControlRail";
import { PowerTrade } from "../src/components/panels/PowerTrade";
import { evidenceForParam } from "../src/controls/evidence";
import { GROUPS, railParamsForGroup } from "../src/controls/manifest";
import { upgradeLegacyParams } from "../src/lib/legacyParams";
import { parseParams, serializeParams } from "../src/lib/url";
import { useStore } from "../src/state/store";

const power = GROUPS.find((item) => item.id === "power")!;
const shown = (params: SimParams) => railParamsForGroup(power, params).map((def) => def.key);
const CELL: Array<keyof SimParams> = ["etaRoundTrip", "SEreactants", "kFuelCellKgPerKw"];
const BATTERY: Array<keyof SimParams> = ["etaBattery", "SEbattery"];

afterEach(() => {
  cleanup();
  act(() => useStore.getState().applyPatch({ ...DEFAULTS }));
});

describe("a solar plant's night store (v0.53)", () => {
  it("shows only the chosen store's inputs, and the hidden ones are inert", () => {
    for (const site of ["equatorial", "polar", "ridge"] as const) {
      const cell: SimParams = { ...DEFAULTS, site };
      const battery: SimParams = { ...cell, storageType: "battery" };
      expect(shown(cell)).toEqual(expect.arrayContaining(CELL));
      expect(shown(battery)).toEqual(expect.arrayContaining(BATTERY));
      for (const key of BATTERY) {
        expect(shown(cell)).not.toContain(key);
        expect(inputActivity(cell, key).activity, `${key} ${site}`).toBe("no-effect");
      }
      for (const key of CELL) {
        expect(shown(battery)).not.toContain(key);
        expect(inputActivity(battery, key).activity, `${key} ${site}`).toBe("no-effect");
      }
    }
  });

  it("switches from the rail, says what the other store would weigh, and travels in a link", () => {
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Power$/ }));
    expect(document.body.textContent).toMatch(/takes 666\st of fuel cells and tanks\. The whole solar option would land 749\st; with batteries, 3,?052\st/);
    fireEvent.change(screen.getByRole("combobox", { name: /SOLAR NIGHT STORE/ }), { target: { value: "battery" } });
    const { params, result } = useStore.getState();
    expect(params.storageType).toBe("battery");
    expect(result.power.solarMassKg).toBe(simulate({ storageType: "battery" }).power.solarMassKg);
    expect(document.body.textContent).toMatch(/of batteries\. The whole solar option would land 3,?052\st; with fuel cells, 749\st/);
    expect(serializeParams(params)).toBe("storageType=battery");
    expect(parseParams("storageType=battery")).toEqual({ storageType: "battery" });
    expect(parseParams("storageType=flywheel")).toEqual({});
    cleanup();
    // The panel's chart sizes itself with ResizeObserver, which jsdom lacks.
    globalThis.ResizeObserver ??= class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
    render(<PowerTrade />);
    expect(document.body.textContent).toMatch(/354\sh stored in 3,?00\d\st of batteries/i);
  });

  it("drops the old lumped specific energy from saved cases", () => {
    expect(upgradeLegacyParams({ site: "polar", SEstorage: 900, DoD: 0.7 })).toEqual({ site: "polar", DoD: 0.7 });
    expect(parseParams("SEstorage=900")).toEqual({});
  });

  it("carries evidence for each input", () => {
    for (const key of [...CELL, ...BATTERY]) {
      const meta = PARAM_META[key as "SEbattery"];
      const evidence = evidenceForParam({ key, group: meta.group, source: meta.source, min: meta.min, max: meta.max, unit: meta.unit });
      expect(evidence.applicability, key).toMatch(/fuel cells|batteries/);
      expect(evidence.sourceUrl, key).toMatch(/^https:/);
    }
  });
});
