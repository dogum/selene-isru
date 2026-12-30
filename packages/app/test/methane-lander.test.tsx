// @vitest-environment jsdom
import { DEFAULTS, PARAM_META, simulate } from "@selene-isru/engine";
import type { SimParams } from "@selene-isru/engine";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { inputActivity } from "../src/analysis/activity";
import { ControlGroups } from "../src/components/ControlRail";
import { RefuelDemand } from "../src/components/panels/RefuelDemand";
import { evidenceForParam } from "../src/controls/evidence";
import { GROUPS, railModeParamsForGroup, railParamsForGroup } from "../src/controls/manifest";
import { parseParams, serializeParams } from "../src/lib/url";
import { useStore } from "../src/state/store";

const refuelGroup = GROUPS.find((item) => item.id === "refuel")!;
const METHANE: SimParams = { ...DEFAULTS, refuelDemand: "lander", landerFuel: "methane" };
const SABATIER: SimParams = { ...METHANE, site: "polar", enableSabatier: true, sortiesPerYear: 8, McargoDown: 5000 };
const show = (params: SimParams): void => act(() => useStore.getState().applyPatch({ ...params }));

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
});

afterEach(() => {
  cleanup();
  show(DEFAULTS);
});

describe("methane landers (v0.55)", () => {
  it("shows each lander's own engine, and the hidden one is inert", () => {
    const hydrogen: SimParams = { ...METHANE, landerFuel: "hydrogen" };
    const shown = (params: SimParams) => railParamsForGroup(refuelGroup, params).map((def) => def.key);
    expect(shown(hydrogen)).toEqual(expect.arrayContaining(["IspReusable", "mixtureRatio"]));
    expect(shown(METHANE)).toEqual(expect.arrayContaining(["IspMethalox", "mixtureRatioMethalox"]));
    for (const key of ["IspMethalox", "mixtureRatioMethalox"] as const) {
      expect(shown(hydrogen)).not.toContain(key);
      expect(inputActivity(hydrogen, key).activity, key).toBe("no-effect");
    }
    for (const key of ["IspReusable", "mixtureRatio"] as const) {
      expect(shown(METHANE)).not.toContain(key);
      expect(inputActivity(METHANE, key).activity, key).toBe("no-effect");
    }
    for (const key of ["landerFuel", "IspMethalox", "mixtureRatioMethalox"] as const) {
      const { group, source, unit } = PARAM_META[key];
      expect(evidenceForParam({ key, group, source, unit, min: 0, max: 1 }).sourceUrl, key).toBe("https://ntrs.nasa.gov/citations/20160006401");
    }
  });

  it("offers a Sabatier plant the fuel choice before the demand", () => {
    expect(railModeParamsForGroup(refuelGroup, { ...SABATIER, landerFuel: "hydrogen" })).toEqual(["landerFuel"]);
    expect(railModeParamsForGroup(refuelGroup, SABATIER)).toEqual(["refuelDemand", "landerFuel"]);
    expect(railModeParamsForGroup(refuelGroup, DEFAULTS)).toEqual(["refuelDemand"]);
    expect(railModeParamsForGroup(refuelGroup, { ...DEFAULTS, site: "polar" })).toEqual([]);
  });

  it("says what comes from Earth against the other fuel, and what the loop's methane costs", () => {
    show(METHANE);
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Reusable lander$/ }));
    expect(document.body.textContent).toMatch(/its methane comes from Earth\. It needs 12\.3 t\/yr of propellant from Earth; a hydrogen lander would need 6\.1\./);
    show(SABATIER);
    expect(document.body.textContent).toMatch(/Each kilogram of methane takes 2\.75 kg of CO₂ from Earth, so landing methane would be lighter\./);
    fireEvent.change(screen.getByLabelText("LANDER FUEL"), { target: { value: "hydrogen" } });
    expect(useStore.getState().result.refuel).toBeNull();
    expect(document.body.textContent).toMatch(/it can only refuel a methane lander/);
  });

  it("names the stored fuel, and travels in a link", () => {
    show(SABATIER);
    render(<RefuelDemand refuel={useStore.getState().result.refuel!} />);
    expect(document.body.textContent).toMatch(/LCH₄ IN STORE/);
    expect(document.body.textContent).toMatch(/at Isp 360 s/);
    expect(document.body.textContent).not.toMatch(/H₂ IN STORE|hydrogen/);
    expect(simulate(parseParams(serializeParams(SABATIER)))).toEqual(simulate(SABATIER));
    expect(parseParams("landerFuel=kerosene")).toEqual({});
  });
});
