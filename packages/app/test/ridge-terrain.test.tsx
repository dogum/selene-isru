// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { DEFAULTS, RIDGE_SUNLIGHT, simulate, type SimParams } from "@selene-isru/engine";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ControlGroups } from "../src/components/ControlRail";
import { caseSummary } from "../src/analysis/summary";
import { MEASURED_RIDGES, measuredRidge, ridgeEarthText, ridgeLightText, ridgePosition } from "../src/lib/ridgeSites";
import { useStore } from "../src/state/store";
import { groundToBuild, loadTerrain, MeasuredTerrain, terrainFor } from "../src/viewer/dioramas/measuredTerrain";
import { makeTerrain } from "../src/viewer/dioramas/shared";

function bytes(ridge: string): ArrayBuffer {
  const file = readFileSync(`${process.cwd()}/src/assets/terrain/${ridge}.bin`);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("measured ridges (v0.39)", () => {
  it("has terrain, a position, and sunlight for every ridge the engine names", () => {
    expect([...MEASURED_RIDGES].sort()).toEqual(Object.keys(RIDGE_SUNLIGHT).sort());
    expect(ridgePosition("connecting-ridge")).toBe("89.45°S 222.8°E");
    expect(ridgeLightText("connecting-ridge")).toBe("sunlit 93%, longest shadow 101 h");
    expect(ridgeEarthText("connecting-ridge")).toBe("Earth in view 54% of the time, gone for up to 14 days");
    for (const ridge of MEASURED_RIDGES) {
      expect(ridgePosition(ridge)).toMatch(/^8\d\.\d\d°S \d+\.\d°E$/);
      const terrain = new MeasuredTerrain(bytes(ridge));
      // The plant's ground averages to its own level and is buildable.
      const plant = [];
      for (let x = -60; x <= 60; x += 5) for (let z = -60; z <= 60; z += 5) plant.push(terrain.height(x, z));
      expect(Math.abs(plant.reduce((a, b) => a + b, 0) / plant.length), ridge).toBeLessThan(0.02);
      expect(Math.max(...plant) - Math.min(...plant), ridge).toBeLessThan(20);
      let skyline = -90;
      for (let bearing = 0; bearing < 360; bearing += 3) {
        const x = Math.sin((bearing * Math.PI) / 180), z = -Math.cos((bearing * Math.PI) / 180);
        // To-scale ground meets the compressed distance without a step.
        const step = terrain.height(x * 240.01, z * 240.01) - terrain.height(x * 239.99, z * 239.99);
        expect(Math.abs(step), `${ridge} at ${bearing}`).toBeLessThan(6);
        for (let range = 245; range < 996; range += 10) {
          skyline = Math.max(skyline, (Math.atan2(terrain.height(x * range, z * range) - 10, range) * 180) / Math.PI);
        }
      }
      // From these heights nothing on the Moon stands more than a few degrees up.
      expect(skyline, ridge).toBeGreaterThan(-3);
      expect(skyline, ridge).toBeLessThan(3);
    }
  });

  it("draws the measured ground out to the horizon", () => {
    const terrain = new MeasuredTerrain(bytes("shackleton-rim"));
    const horizon = (x: number, z: number): number => terrain.height(x, z);
    const mesh = makeTerrain({ segments: 40, horizon, carve: (x, z, h) => h + horizon(x, z), noiseAmp: 0.45 });
    const outer = mesh.getObjectByName("Outer crater rims") as unknown as { geometry: { getAttribute(name: string): { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number } } };
    const position = outer.geometry.getAttribute("position");
    const last = position.count - 1;
    expect(position.getY(last)).toBeCloseTo(terrain.height(position.getX(last), position.getZ(last)), 2);
  });

  it("refuses a damaged file and falls back to the illustrated ridge", async () => {
    expect(() => new MeasuredTerrain(new ArrayBuffer(12))).toThrow("12 bytes");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 503 })));
    expect(terrainFor("malapert-massif")).toBeUndefined();
    await loadTerrain("malapert-massif");
    expect(terrainFor("malapert-massif")).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(bytes("de-gerlache-rim"))));
    await loadTerrain("de-gerlache-rim");
    expect(terrainFor("de-gerlache-rim")).toBeInstanceOf(MeasuredTerrain);
  });

  it("does not call a ridge shown while its terrain is still on the way", async () => {
    expect(groundToBuild(null)).toEqual({ place: null, terrain: null });
    expect(groundToBuild("leibnitz-beta")).toEqual({ place: undefined, terrain: null });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(bytes("leibnitz-beta"))));
    await loadTerrain("leibnitz-beta");
    expect(groundToBuild("leibnitz-beta")).toEqual({ place: "leibnitz-beta", terrain: terrainFor("leibnitz-beta") });
  });

  it("picks a location from the rail, at the Moon Base only", () => {
    useStore.getState().applyPatch({ ...DEFAULTS });
    const view = render(<ControlGroups />);
    // The equator has its own list, of mare sites.
    expect(screen.getByLabelText<HTMLSelectElement>("LOCATION").value).toBe("manual");
    expect(screen.queryByText("SHACKLETON RIM")).toBeNull();
    view.unmount();
    useStore.getState().applyPatch({ ...DEFAULTS, site: "ridge" });
    render(<ControlGroups />);
    const select = screen.getByLabelText<HTMLSelectElement>("LOCATION");
    expect(select.value).toBe("connecting-ridge");
    fireEvent.change(select, { target: { value: "shackleton-rim" } });
    expect(useStore.getState().params.ridgeLocation).toBe("shackleton-rim");
    expect(screen.getByText(/89\.78°S 204\.1°E: sunlit 86%, longest shadow 68 h/)).toBeTruthy();
    fireEvent.change(select, { target: { value: "manual" } });
    expect(screen.getByText(/not a real place/)).toBeTruthy();
    useStore.getState().applyPatch({ ...DEFAULTS });
  });

  it("names the ridge in the case summary", () => {
    const params: SimParams = { ...DEFAULTS, site: "ridge", ridgeLocation: "malapert-massif" };
    expect(caseSummary(params, simulate(params))).toMatch(/^Moon Base molten-regolith plant at Malapert massif makes/);
    expect(measuredRidge({ ...params, site: "polar" })).toBeNull();
    expect(measuredRidge({ ...params, ridgeLocation: "manual" })).toBeNull();
  });
});
