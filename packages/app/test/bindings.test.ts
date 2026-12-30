import { DEFAULTS, simulate, type SimParams } from "@selene-isru/engine";
import { describe, expect, it } from "vitest";
import {
  sunAzimuthRad,
  beamRadius,
  bedThermalLoad,
  beltLoadFraction,
  electrolyzerStackCount,
  ELECTROLYZER_STACK_CAP,
  scenePlan,
  sitePoses,
  TAILINGS_HEAP_CAP_M,
  tailingsHeapHeight,
  brickCount,
  excavatorLoopPeriodS,
  gridGlowFromPower,
  gridGlowIntensity,
  habitatShellSteps,
  isDaylight,
  isLanderPresent,
  loadScale,
  missionFlagCount,
  panelRackCount,
  meltThermalLoad,
  padTileFraction,
  reactorActivity,
  reactorBermHeight,
  reactorRiseHeight,
  receiverGlow,
  reserveFillFraction,
  shieldSectionCount,
  DAYLIGHT_ILLUMINATION_FLOOR,
  MELT_LOAD_FLOOR_K,
  MISSION_FLAG_CAP,
  PANEL_RACK_MAX,
  MELT_LOAD_SPAN_K,
  REACTOR_FULL_CURRENT_A,
  RECEIVER_GLOW_DARK,
  radiatorWingScale,
  solarPanelCount,
  tankCount,
  tankFillFraction
} from "../src/viewer/bindings";

describe("bindings clamp behavior (§3.4)", () => {
  it("draws the reactor's berm only for a bermed fission plant (v0.34)", () => {
    const berm = { ...DEFAULTS, fissionSiting: "berm" as const };
    expect(reactorBermHeight(DEFAULTS, simulate(DEFAULTS))).toBe(0);
    expect(reactorBermHeight(berm, simulate(berm))).toBeCloseTo(1.6, 6);
    expect(reactorBermHeight({ ...berm, hReactorBermM: 5 }, simulate(berm))).toBe(3.2);
    const solar = { ...berm, site: "ridge" as const, ridgeLocation: "shackleton-rim" as const, outpostLoadKw: 0, targetKgPerDay: 10, MshieldBermKg: 8000 };
    expect(simulate(solar).power.architecture).toBe("solar");
    expect(reactorBermHeight(solar, simulate(solar))).toBe(0);
    const hidden = { ...DEFAULTS, fissionSiting: "terrain" as const };
    expect(reactorRiseHeight(hidden, simulate(hidden))).toBeGreaterThan(0);
    expect(reactorBermHeight(hidden, simulate(hidden))).toBe(0);
    const polar = { ...hidden, site: "polar" as const };
    expect(reactorRiseHeight(polar, simulate(polar))).toBe(0);
    expect(reactorRiseHeight(berm, simulate(berm))).toBe(0);
    const hiddenSolar = { ...solar, fissionSiting: "terrain" as const, MshieldTerrainKg: 8000, MshieldKg: 8000 };
    expect(simulate(hiddenSolar).power.architecture).toBe("solar");
    expect(reactorRiseHeight(hiddenSolar, simulate(hiddenSolar))).toBe(0);
  });

  it("excavator loop period maps log [1e3,1e5] kg/day → [60,8] s and clamps", () => {
    expect(excavatorLoopPeriodS(0)).toBe(60);
    expect(excavatorLoopPeriodS(1e3)).toBe(60);
    expect(excavatorLoopPeriodS(1e5)).toBeCloseTo(8, 6);
    expect(excavatorLoopPeriodS(1e9)).toBeCloseTo(8, 6);
    expect(excavatorLoopPeriodS(1e4)).toBeCloseTo(34, 6);
  });

  it("grid glow maps log [1e4,1e7] W → [0.2,2.0] and clamps", () => {
    expect(gridGlowIntensity(0)).toBe(0.2);
    expect(gridGlowIntensity(1e4)).toBe(0.2);
    expect(gridGlowIntensity(1e7)).toBeCloseTo(2.0, 6);
    expect(gridGlowIntensity(1e12)).toBeCloseTo(2.0, 6);
  });

  it("solar panels: 1 per 20 m², capped at 400", () => {
    expect(solarPanelCount(0)).toBe(0);
    expect(solarPanelCount(200)).toBe(10);
    expect(solarPanelCount(1e7)).toBe(400);
  });

  it("radiator wing scale is sqrt-area clamped ×0.4–×3", () => {
    expect(radiatorWingScale(0)).toBe(0.4);
    expect(radiatorWingScale(1000)).toBeCloseTo(1, 6);
    expect(radiatorWingScale(1e9)).toBe(3);
  });

  it("pad fraction and habitat steps quantize sanely", () => {
    expect(padTileFraction(0.4)).toBeCloseTo(0.4, 9);
    expect(padTileFraction(7)).toBe(1);
    expect(habitatShellSteps(2.5)).toBe(5);
    expect(habitatShellSteps(0)).toBe(1);
    expect(habitatShellSteps(1e4)).toBe(42);
  });

  it("beam radius is zero when off, log-scaled when on", () => {
    expect(beamRadius(null)).toBe(0);
    expect(beamRadius(0)).toBe(0);
    expect(beamRadius(1e4)).toBeGreaterThan(0);
    expect(beamRadius(1e12)).toBeLessThanOrEqual(0.4 + 2.2);
  });

  it("brick and tank counts stay within instance caps for extreme results", () => {
    const result = simulate({ targetKgPerDay: 20000 });
    expect(brickCount(result.construction.slagPerYearT)).toBeLessThanOrEqual(360);
    expect(tankCount({ ...DEFAULTS, targetKgPerDay: 20000, reserveDays: 120, rhoCryo: 70 })).toBeLessThanOrEqual(8);
    expect(tankCount({ ...DEFAULTS, targetKgPerDay: 10 })).toBeGreaterThanOrEqual(1);
  });

  it("tank fill fraction stays in [0,1]", () => {
    const result = simulate({});
    const f = tankFillFraction(result);
    expect(f).toBeGreaterThanOrEqual(0);
    expect(f).toBeLessThanOrEqual(1);
  });
});

describe("scene mappings that depend on engine output ranges", () => {
  it("reactor activity spans its clamp over the current range", () => {
    expect(reactorActivity(0)).toBe(0.08);
    expect(reactorActivity(REACTOR_FULL_CURRENT_A)).toBe(1);
    expect(reactorActivity(REACTOR_FULL_CURRENT_A * 10)).toBe(1);
    expect(reactorActivity(REACTOR_FULL_CURRENT_A / 2)).toBeCloseTo(0.5, 6);
  });

  it("melt thermal load normalizes over the melt band", () => {
    expect(meltThermalLoad(MELT_LOAD_FLOOR_K)).toBe(0);
    expect(meltThermalLoad(MELT_LOAD_FLOOR_K + MELT_LOAD_SPAN_K)).toBe(1);
    expect(meltThermalLoad(0)).toBe(0);
    expect(meltThermalLoad(9_999)).toBe(1);
  });

  it("sizes the ilmenite scene from the plant's own flows", () => {
    const ilmenite: SimParams = { ...DEFAULTS, equatorialProcess: "ilmenite" };
    const heap = (targetKgPerDay: number): number => tailingsHeapHeight(simulate({ ...ilmenite, targetKgPerDay }), ilmenite);
    // A small plant's heap holds one day's tailings; a large plant's stops at the yard's room.
    const h = heap(200);
    const reach = h / 0.65;
    expect((Math.PI * reach ** 2 * h) / 3 * ilmenite.rhoReg).toBeCloseTo(simulate({ ...ilmenite, targetKgPerDay: 200 }).ilmenite!.tailingsKgPerDay, 3);
    expect(heap(400)).toBeGreaterThan(h);
    expect(heap(10_000)).toBe(TAILINGS_HEAP_CAP_M);
    expect(tailingsHeapHeight(simulate(DEFAULTS), DEFAULTS)).toBe(0);

    expect([0, 100, 1_000, 10_000, 1e6].map(electrolyzerStackCount)).toEqual([0, 1, 4, 6, ELECTROLYZER_STACK_CAP]);
    expect(beltLoadFraction(0)).toBe(0);
    expect(beltLoadFraction(1)).toBeCloseTo(0.15);
    expect(beltLoadFraction(1e7)).toBe(1);
    expect(beltLoadFraction(300_000)).toBeGreaterThan(beltLoadFraction(12_000));
    expect([1_000, 1_073, 1_223, 1_373, 1_500].map(bedThermalLoad)).toEqual([0, 0, 0.5, 1, 1]);
  });

  it("plans a scene for the process and layout, and has a view of everything in it", () => {
    const plan = (patch: Partial<SimParams>) => scenePlan({ ...DEFAULTS, ...patch });
    expect(plan({ site: "equatorial" })).toBe("mre");
    expect(plan({ site: "equatorial", equatorialProcess: "ilmenite" })).toBe("ilmenite");
    // The process switch is the equatorial site's; it changes nothing elsewhere.
    expect(plan({ site: "ridge", equatorialProcess: "ilmenite" })).toBe("mre");
    expect(plan({ site: "polar", equatorialProcess: "ilmenite" })).toBe("crater-cable");
    expect(plan({ site: "polar", craterSupply: "beam" })).toBe("crater");
    const poses = sitePoses("equatorial", "ilmenite");
    for (const key of ["overview", "excavator", "separator", "reactor", "tailings", "tanks", "station", "pad", "habitat"]) {
      expect(poses[key], key).toBeDefined();
    }
    expect(sitePoses("ridge", "mre")).toBe(sitePoses("ridge"));
    expect(sitePoses("equatorial", "mre").separator).toBeUndefined();
  });

  it("shield section count stays within the drawable range", () => {
    expect(shieldSectionCount(0)).toBeGreaterThanOrEqual(1);
    expect(shieldSectionCount(100)).toBeLessThanOrEqual(6);
    for (const m of [0, 0.5, 1, 2, 5, 20]) {
      const n = shieldSectionCount(m);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(6);
    }
  });

  it("grid glow is bounded and rises with power", () => {
    expect(gridGlowFromPower(0)).toBeLessThanOrEqual(2.8);
    expect(gridGlowFromPower(1e12)).toBeLessThanOrEqual(2.8);
    expect(gridGlowFromPower(1e7)).toBeGreaterThan(gridGlowFromPower(1e4));
  });

  it("load scale caps overload and survives a zero grid", () => {
    expect(loadScale(500, 1000)).toBeCloseTo(0.5, 6);
    expect(loadScale(5000, 1000)).toBe(1.4);
    expect(loadScale(500, 0)).toBe(1);
  });

  it("receiver glow floors dark and rises with delivered fraction", () => {
    expect(receiverGlow(0, 1)).toBe(RECEIVER_GLOW_DARK);
    expect(receiverGlow(1, 1)).toBeCloseTo(1.1, 6);
    expect(receiverGlow(0.5, 1)).toBeGreaterThan(receiverGlow(0.25, 1));
  });

  it("daylight threshold is exclusive at the floor", () => {
    expect(isDaylight(DAYLIGHT_ILLUMINATION_FLOOR)).toBe(false);
    expect(isDaylight(DAYLIGHT_ILLUMINATION_FLOOR + 1e-6)).toBe(true);
    expect(isDaylight(0)).toBe(false);
  });

  it("mission flags are capped and the lander appears on the first mission", () => {
    expect(missionFlagCount(0)).toBe(0);
    expect(missionFlagCount(5)).toBe(5);
    expect(missionFlagCount(MISSION_FLAG_CAP + 40)).toBe(MISSION_FLAG_CAP);
    expect(missionFlagCount(-3)).toBe(0);
    expect(isLanderPresent(0)).toBe(false);
    expect(isLanderPresent(0.5)).toBe(false);
    expect(isLanderPresent(1)).toBe(true);
  });

  it("panel racks stay within 1-12 for any instance count", () => {
    expect(panelRackCount(0, 400)).toBe(1);
    expect(panelRackCount(400, 400)).toBe(PANEL_RACK_MAX);
    expect(panelRackCount(1e6, 400)).toBe(PANEL_RACK_MAX);
    expect(panelRackCount(10, 0)).toBeGreaterThanOrEqual(1);
    for (const n of [0, 1, 33, 200, 399, 400]) {
      const racks = panelRackCount(n, 400);
      expect(racks).toBeGreaterThanOrEqual(1);
      expect(racks).toBeLessThanOrEqual(PANEL_RACK_MAX);
    }
  });

  it("reserve fill fraction stays in [0,1] and handles a zero reserve", () => {
    expect(reserveFillFraction(0, 10, 1000)).toBe(0);
    expect(reserveFillFraction(5_000, 10, 1000)).toBeCloseTo(0.5, 6);
    expect(reserveFillFraction(1e9, 10, 1000)).toBe(1);
    expect(reserveFillFraction(10, 0, 0)).toBe(1);
  });
});

describe("the Sun's bearing", () => {
  it("is the real one at a named ridge, and circles to the left at the south pole", () => {
    // With the Sun behind Earth's bearing, it stands where the sky draws Earth.
    const az = sunAzimuthRad(0.3, "ridge", 0);
    expect(Math.cos(az) / -Math.sin(az)).toBeCloseTo(-0.74, 9);
    expect(sunAzimuthRad(0.3, "ridge", -90)).toBeCloseTo(az - Math.PI / 2, 9);
    expect(sunAzimuthRad(0.1, "ridge")).toBeLessThan(sunAzimuthRad(0, "ridge"));
    expect(sunAzimuthRad(0.1, "polar")).toBeLessThan(sunAzimuthRad(0, "polar"));
    expect(sunAzimuthRad(0.1, "equatorial")).toBeGreaterThan(sunAzimuthRad(0, "equatorial"));
  });
});
