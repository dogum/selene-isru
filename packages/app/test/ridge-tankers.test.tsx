// @vitest-environment jsdom
import { DEFAULTS, simulate } from "@selene-isru/engine";
import type { SimParams } from "@selene-isru/engine";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { inputActivity } from "../src/analysis/activity";
import { assetKnowledge, processEdges } from "../src/analysis/process";
import { caseSummary, powerPlantLoadW } from "../src/analysis/summary";
import { ControlGroups } from "../src/components/ControlRail";
import { GROUPS, paramsForGroup, railModeParamsForGroup, railParamsForGroup } from "../src/controls/manifest";
import { parseParams, serializeParams } from "../src/lib/url";
import { PRESETS } from "../src/presets";
import { useStore } from "../src/state/store";
import { floorBeamW, polarScene, sitePoses, TANKER_CAP, tankerPlace, tankerSchedule } from "../src/viewer/bindings";

const crater: SimParams = { ...DEFAULTS, site: "polar" };
const ridge = (minePower: SimParams["minePower"] = "cable"): SimParams => ({ ...crater, polarLayout: "ridge", minePower });
const layout = GROUPS.find((item) => item.id === "layout")!;
const power = GROUPS.find((item) => item.id === "power")!;
const shown = (group: typeof layout, params: SimParams) => railParamsForGroup(group, params).map((def) => def.key);
const SUPPLIES = ["cable", "beam", "reactor"] as const;

afterEach(() => {
  cleanup();
  act(() => useStore.getState().applyPatch({ ...DEFAULTS }));
});

describe("ridge plant and water tankers (v0.43)", () => {
  it("hides only inputs that do nothing in the layout shown", () => {
    const transport = paramsForGroup("transport").map((def) => def.key);
    const powerKeys = paramsForGroup("power").map((def) => def.key);
    // The crater plant's own supply (v0.52): a cable has three inputs, beams keep theirs in the power group.
    for (const params of [crater, { ...crater, craterSupply: "beam" as const }]) {
      const visible = new Set([...shown(layout, params), ...shown(power, params)]);
      expect(shown(layout, params)).toHaveLength(params.craterSupply === "cable" ? 3 : 0);
      expect(visible.has("w0Beam")).toBe(params.craterSupply === "beam");
      expect(visible.has("zCraterDrop")).toBe(params.craterSupply === "beam");
      for (const key of [...transport, ...powerKeys.filter((key) => /[bB]eam|Receiver|Laser|Crater/.test(key))]) {
        if (!visible.has(key)) expect(inputActivity(params, key).activity, `${key} ${params.craterSupply}`).toBe("no-effect");
      }
      for (const key of shown(layout, params)) {
        expect(inputActivity(params, key).activity, key).not.toBe("no-effect");
      }
    }
    for (const supply of SUPPLIES) {
      const params = ridge(supply);
      const visible = new Set([...shown(layout, params), ...shown(power, params)]);
      for (const key of transport) {
        // The default beam still fits its receiver at 10 km, so its distance only counts for a wider one.
        if (key === "dMineLinkKm" && supply === "beam") {
          expect(inputActivity({ ...params, thetaDivBeam: 1e-4 }, key).activity).toBe("drives-results");
        } else if (visible.has(key)) expect(inputActivity(params, key).activity, `${key} ${supply}`).toBe("drives-results");
        else expect(inputActivity(params, key).activity, `${key} ${supply}`).toBe("no-effect");
      }
      const inCrater = shown(power, { ...params, polarLayout: "crater" });
      for (const key of powerKeys) {
        if (inCrater.includes(key) && !visible.has(key)) expect(inputActivity(params, key).activity, `${key} ${supply}`).toBe("no-effect");
      }
      expect(visible.has("zCraterDrop")).toBe(false);
      expect(visible.has("w0Beam")).toBe(supply === "beam");
    }
  });

  it("switches from the rail and round-trips through a link", () => {
    act(() => useStore.getState().applyPatch({ site: "polar" }));
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Plant layout$/ }));
    expect(screen.queryByRole("combobox", { name: /MINE POWER/ })).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: /PROCESSING PLANT/ }), { target: { value: "ridge" } });
    fireEvent.change(screen.getByRole("combobox", { name: /MINE POWER/ }), { target: { value: "reactor" } });
    const state = useStore.getState();
    expect(state.result.logistics.totalInfraMassKg).toBe(simulate(ridge("reactor")).logistics.totalInfraMassKg);
    const query = serializeParams(state.params);
    expect(query).toContain("polarLayout=ridge");
    expect(parseParams(query)).toEqual({ site: "polar", polarLayout: "ridge", minePower: "reactor" });
    expect(parseParams("site=polar&polarLayout=moon&minePower=wind")).toEqual({ site: "polar" });
    expect(railModeParamsForGroup(layout, crater)).toEqual(["polarLayout", "craterSupply"]);
    expect(railModeParamsForGroup(layout, ridge())).toEqual(["polarLayout", "minePower"]);
  });

  it("switches the crater's supply from the rail, link, scene, flows, and labels (v0.52)", () => {
    act(() => useStore.getState().applyPatch({ site: "polar" }));
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Plant layout$/ }));
    expect(document.body.textContent).toMatch(/Solar would land 95\.5\st, 14\.9\st of it the cable; a reactor, 10\.8\st/);
    fireEvent.change(screen.getByRole("combobox", { name: /SOLAR POWER FROM THE RIM/ }), { target: { value: "beam" } });
    const state = useStore.getState();
    expect(state.result.power.solarMassKg).toBe(simulate({ ...crater, craterSupply: "beam" }).power.solarMassKg);
    expect(parseParams(serializeParams(state.params))).toEqual({ site: "polar", craterSupply: "beam" });
    expect(parseParams("site=polar&craterSupply=string")).toEqual({ site: "polar" });
    expect(polarScene(crater)).toBe("crater-cable");
    const solar = (params: SimParams) => processEdges(simulate(params, { powerStrategy: "solar" }), params).map((edge) => edge.shortLabel);
    expect(solar(crater)).toContain("CABLE POWER");
    expect(solar(state.params)).toContain("BEAM POWER");
    expect(assetKnowledge("polar", "towers", false, false, true)!.purpose).toMatch(/cable/);
    expect(assetKnowledge("polar", "towers")!.purpose).toMatch(/beam/);
  });

  it("says where the plant stands, and marks the power chart at the load the ridge makes", () => {
    const params = ridge();
    const result = simulate(params);
    expect(caseSummary(params, result)).toMatch(/^Polar ice plant on a sunlit ridge, fed by 3 water tankers, makes/);
    expect(powerPlantLoadW(result)).toBeGreaterThan(result.energy.gridPowerW);
    const own = simulate(ridge("reactor"));
    expect(powerPlantLoadW(own)).toBeLessThan(own.energy.gridPowerW);
    const base = simulate(crater);
    expect(powerPlantLoadW(base)).toBe(base.energy.gridPowerW);
  });

  it("describes every machine its flows connect", () => {
    for (const supply of SUPPLIES) {
      const params = ridge(supply);
      for (const edge of processEdges(simulate(params), params)) {
        for (const key of [edge.from, edge.to]) expect(assetKnowledge("polar", key, false, true), `${key} ${supply}`).not.toBeNull();
      }
    }
  });

  it("gives the scene its layout, beams only for a beamed mine, and tankers that stay on the road", () => {
    expect(polarScene({ ...crater, craterSupply: "beam" })).toBe("crater");
    expect(polarScene({ ...DEFAULTS, polarLayout: "ridge" })).toBe("crater");
    expect(sitePoses("polar", "crater")).toBe(sitePoses("polar"));
    expect(tankerSchedule(simulate(crater))).toBeNull();
    for (const supply of SUPPLIES) {
      const result = simulate(ridge(supply));
      expect(polarScene(ridge(supply))).toBe(`ridge-${supply}`);
      expect(floorBeamW(result) !== null).toBe(supply === "beam");
    }
    for (const patch of [{}, { targetKgPerDay: 10 }, { targetKgPerDay: 100_000 }, { dTankerRouteKm: 50, vTankerMps: 0.1 }]) {
      const schedule = tankerSchedule(simulate({ ...ridge(), ...patch }))!;
      expect(schedule.count).toBeGreaterThanOrEqual(2);
      expect(schedule.count).toBeLessThanOrEqual(TANKER_CAP);
      for (const stop of [schedule.mineStop, schedule.ridgeStop]) {
        expect(stop).toBeGreaterThanOrEqual(0.5);
        expect(stop).toBeLessThanOrEqual(1.5);
      }
      let before = tankerPlace(schedule, 0, 0).along;
      expect(before).toBeGreaterThan(0.5);
      for (let t = 0; t < 400; t += 0.5) {
        const { along } = tankerPlace(schedule, 0, t);
        expect(along).toBeGreaterThanOrEqual(0);
        expect(along).toBeLessThanOrEqual(1);
        expect(Math.abs(along - before)).toBeLessThan(0.03);
        before = along;
      }
    }
  });

  it("runs NASA's baseline on the ridge", () => {
    const preset = PRESETS.find((item) => item.id === "polar-propellant")!;
    expect(preset.patch.polarLayout).toBe("ridge");
    expect(simulate({ ...DEFAULTS, ...preset.patch }).ridgePlant!.tankerCount).toBe(2);
  });
});
