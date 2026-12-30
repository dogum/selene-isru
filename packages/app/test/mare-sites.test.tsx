// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { DEFAULTS, MARE_SITES, simulate, type SimParams } from "@selene-isru/engine";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ControlGroups } from "../src/components/ControlRail";
import { caseSummary } from "../src/analysis/summary";
import { MARE_IDS, marePatch, marePosition, measuredPlace } from "../src/lib/mareSites";
import { parseParams, serializeParams } from "../src/lib/url";
import { useStore } from "../src/state/store";
import { earthDirection } from "../src/viewer/bindings";
import { MeasuredTerrain } from "../src/viewer/dioramas/measuredTerrain";

afterEach(cleanup);

/** The tallest ground beyond the plant's own yard, seen from a 10 m mast [deg]. */
function skylineDeg(terrain: MeasuredTerrain): number {
  let top = -90;
  for (let bearing = 0; bearing < 360; bearing += 3) {
    const x = Math.sin((bearing * Math.PI) / 180), z = -Math.cos((bearing * Math.PI) / 180);
    for (let range = 245; range < 996; range += 10) {
      top = Math.max(top, (Math.atan2(terrain.height(x * range, z * range) - 10, range) * 180) / Math.PI);
    }
  }
  return top;
}

describe("named mare sites (v0.51)", () => {
  it("has buildable ground and the right skyline for every site the engine names", () => {
    expect([...MARE_IDS].sort()).toEqual(Object.keys(MARE_SITES).sort());
    expect(marePosition("apollo-12")).toBe("3.04°S 23.50°W");
    for (const id of MARE_IDS) {
      const file = readFileSync(`${process.cwd()}/src/assets/terrain/${id}.bin`);
      const terrain = new MeasuredTerrain(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
      const plant: number[] = [];
      for (let x = -60; x <= 60; x += 5) for (let z = -60; z <= 60; z += 5) plant.push(terrain.height(x, z));
      expect(Math.max(...plant) - Math.min(...plant), id).toBeLessThan(8);
      // Mountains stand over Hadley and Taurus-Littrow; the open maria are nearly flat.
      const skyline = skylineDeg(terrain);
      if (MARE_SITES[id].nightHours > 360) expect(skyline, id).toBeGreaterThan(10);
      else expect(skyline, id).toBeLessThan(2);
      expect(MARE_SITES[id].fromLanderKm).toBeGreaterThan(2);
    }
  });

  it("hangs Earth where it stands over each site", () => {
    const elevation = (id: keyof typeof MARE_SITES): number => {
      const [x, y, z] = earthDirection("equatorial", MARE_SITES[id]);
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 12);
      return (Math.asin(y) * 180) / Math.PI;
    };
    // 90 degrees less the angle from the middle of the near side.
    expect(elevation("apollo-15")).toBeCloseTo(63.7, 0);
    expect(elevation("apollo-17")).toBeCloseTo(53.6, 0);
    // Taurus-Littrow is east of the middle, so Earth is in the west, away from sunrise at (1, -1).
    const [x, , z] = earthDirection("equatorial", MARE_SITES["apollo-17"]);
    expect(x - z).toBeLessThan(0);
  });

  it("sets the ilmenite measured there, leaves it free to move, and shares by link", () => {
    useStore.getState().applyPatch({ ...DEFAULTS });
    render(<ControlGroups />);
    fireEvent.change(screen.getByRole("combobox", { name: "LOCATION" }), { target: { value: "apollo-17" } });
    const { params, result } = useStore.getState();
    expect(params).toMatchObject({ mareLocation: "apollo-17", fIlmenite: 0.134, fIlmBasalt: 0.234 });
    expect(result.electrolysis.soil).toBe("highTiMare");
    expect(measuredPlace(params)).toBe("apollo-17");
    expect(screen.getByText(/13\.4% ilmenite and/)).toBeTruthy();
    expect(simulate({ ...DEFAULTS, ...parseParams(serializeParams(params)) })).toEqual(result);
    expect(parseParams("mareLocation=apollo-13")).not.toHaveProperty("mareLocation");
    expect({ ...params, ...marePatch("manual") }).toEqual(DEFAULTS);
  });

  it("changes only the place's own inputs, in one undoable step", () => {
    useStore.getState().applyPatch({ ...DEFAULTS, targetKgPerDay: 2000, equatorialProcess: "ilmenite" });
    render(<ControlGroups />);
    fireEvent.change(screen.getByRole("combobox", { name: "LOCATION" }), { target: { value: "apollo-11" } });
    expect(useStore.getState().params).toEqual({
      ...DEFAULTS, targetKgPerDay: 2000, equatorialProcess: "ilmenite", ...marePatch("apollo-11")
    });
    useStore.getState().undoParams();
    expect(useStore.getState().params).toEqual({ ...DEFAULTS, targetKgPerDay: 2000, equatorialProcess: "ilmenite" });
  });

  it("names the place in the summary, and only at the equator", () => {
    const params: SimParams = { ...DEFAULTS, mareLocation: "apollo-15" };
    expect(caseSummary(params, simulate(params))).toMatch(/^Apollo 15 molten-regolith plant/);
    expect(measuredPlace({ ...params, site: "polar" })).toBeNull();
    expect(measuredPlace({ ...params, site: "ridge" })).toBe("connecting-ridge");
  });
});
