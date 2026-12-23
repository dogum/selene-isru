// @vitest-environment jsdom
import { DEFAULTS, PARAM_META, simulate, simulateTimeseries, type SimParams } from "@selene-isru/engine";
import { describe, expect, it } from "vitest";
import { inputActivity } from "../src/analysis/activity";
import { optimize, recommendationTitle, GOALS } from "../src/analysis/brief";
import { processEdges, assetKnowledge } from "../src/analysis/process";
import { caseSummary } from "../src/analysis/summary";
import { appliesToCase, FRONTIER_PARAMS } from "../src/analysis/sweep";
import { evidenceForParam } from "../src/controls/evidence";
import { groupsForSite, railModeParamsForGroup, railParamsForGroup, GROUPS } from "../src/controls/manifest";
import { parseParams } from "../src/lib/url";
import { PRESETS } from "../src/presets";
import { useStore } from "../src/state/store";
import { captionText, TOURS } from "../src/tours";
import {
  campModuleCount, ridgeArrayCount, ridgeSunElevationRad, CAMERA_POSES, GROUP_CAMERA, MODULE_ASSET, CAMP_MODULE_CAP, RIDGE_ARRAY_CAP
} from "../src/viewer/bindings";
import { ridgeRelief } from "../src/viewer/dioramas/ridge";

const ridge: SimParams = { ...DEFAULTS, site: "ridge" };
const phase = (n: 1 | 2 | 3): SimParams => ({ ...DEFAULTS, ...PRESETS.find((preset) => preset.id === `moon-base-${n}`)!.patch });

describe("Moon Base (v0.38)", () => {
  it("shows the soil plant's inputs, the ridge's light, and the camp's load", () => {
    const groups = groupsForSite("ridge").map((group) => group.id);
    expect(groups).toContain("extraction-mre");
    expect(groups).toContain("construction");
    for (const hidden of ["oxygen-process", "extraction-sub", "propellant", "sabatier"]) expect(groups).not.toContain(hidden);
    const power = GROUPS.find((group) => group.id === "power")!;
    const shown = railParamsForGroup(power, ridge).map((def) => def.key);
    expect(shown).toContain("outpostLoadKw");
    // A named ridge brings its own light; a generic one takes it from the rail.
    for (const key of ["polarIlluminationFraction", "polarLongestShadowHours"] as const) {
      expect(shown).not.toContain(key);
      expect(inputActivity(ridge, key).activity).toBe("no-effect");
      expect(railParamsForGroup(power, { ...ridge, ridgeLocation: "manual" }).map((def) => def.key)).toContain(key);
      expect(railParamsForGroup(power, { ...ridge, site: "polar" }).map((def) => def.key)).toContain(key);
    }
    expect(shown).not.toContain("kLaserKgPerKw");
    expect(railModeParamsForGroup(power, ridge)).toContain("polarProfileMode");
    expect(railParamsForGroup(power, DEFAULTS).map((def) => def.key)).not.toContain("outpostLoadKw");
    expect(inputActivity(ridge, "outpostLoadKw").activity).not.toBe("no-effect");
    // The equatorial process switch does nothing here, so neither do its levers.
    const saved = { ...ridge, equatorialProcess: "ilmenite" as const };
    expect(FRONTIER_PARAMS.filter((option) => appliesToCase(option, saved)).map((option) => option.key)).toContain("etaCurrent");
    expect(FRONTIER_PARAMS.filter((option) => appliesToCase(option, saved)).map((option) => option.key)).not.toContain("fIlmenite");
  });

  it("round-trips through a link and names its cases", () => {
    expect(parseParams("?site=ridge&outpostLoadKw=60")).toMatchObject({ site: "ridge", outpostLoadKw: 60 });
    useStore.getState().enterAuthoredSite("ridge");
    expect(useStore.getState().ui.currentScenarioName).toBe("Moon Base working case");
    useStore.getState().enterCustomSite();
    expect(["equatorial", "polar"]).toContain(useStore.getState().customSite.design.environment);
    useStore.getState().enterAuthoredSite("equatorial");
  });

  it("says what the camp takes from the plant's power", () => {
    const result = simulate(ridge);
    expect(caseSummary(ridge, result)).toMatch(/^Moon Base molten-regolith plant.*28\.\d\skW of it for the camp/);
    expect(processEdges(result, ridge).some((edge) => edge.from === "station" && edge.to === "habitat")).toBe(true);
    const alone = { ...ridge, outpostLoadKw: 0 };
    expect(caseSummary(alone, simulate(alone))).not.toMatch(/camp/);
    expect(processEdges(simulate(alone), alone).some((edge) => edge.to === "habitat" && edge.kind === "power")).toBe(false);
    expect(assetKnowledge("ridge", "habitat")!.assumptions.join(" ")).toMatch(/not in the landed mass/);
    const brief = optimize(ridge, { ...GOALS[0]!.constraints, site: "ridge" });
    expect(recommendationTitle(brief.candidates[0]!)).toMatch(/^Moon Base MRE/);
  });

  it("cites the camp study and NASA's lander classes", () => {
    for (const [key, url] of [["outpostLoadKw", "20200001622"], ["landerPayloadKg", "moon-base-architecture-users-guide"]] as const) {
      const meta = PARAM_META[key];
      const evidence = evidenceForParam({ key, group: meta.group, source: meta.source, min: meta.min, max: meta.max, unit: meta.unit });
      expect(evidence.sourceUrl).toContain(url);
    }
  });

  it("sizes each phase within its landers", () => {
    const [one, two, three] = ([1, 2, 3] as const).map((n) => simulate(phase(n)));
    expect(one!.logistics.nMissions).toBe(3); // 2 before v0.40's small-reactor heat loss
    expect(two!.logistics.nMissions).toBe(3);
    expect(three!.logistics.nMissions).toBe(8);
    // Phase 1's plant needs about four times NASA's 5 kW power demonstration.
    expect(one!.energy.gridPowerW).toBeGreaterThan(18_000);
    expect(one!.energy.gridPowerW).toBeLessThan(21_000);
    for (const run of [one!, two!, three!]) expect(run.warnings.filter((warning) => warning.severity === "alarm")).toEqual([]);
    const tour = TOURS.find((item) => item.id === "moon-base-phases")!;
    expect(captionText(tour.beats[1]!.caption, two!, phase(2))).toMatch(/28\.\d\skW around the clock/);
    expect(captionText(tour.beats[2]!.caption, two!, phase(2))).toMatch(/picks fission\. NASA plans solar/);
  });

  it("draws the camp and the arrays the model asks for", () => {
    const modules = (outpostLoadKw: number) => campModuleCount(simulate({ ...ridge, outpostLoadKw }));
    expect([0, 5, 28.05, 200].map(modules)).toEqual([0, 1, 3, CAMP_MODULE_CAP]);
    expect(campModuleCount(simulate({ ...DEFAULTS, outpostLoadKw: 60 }))).toBe(0);
    const nuclear = simulate(ridge);
    expect(nuclear.power.architecture).toBe("nuclear");
    expect(ridgeArrayCount(nuclear)).toBe(0);
    const solar = { ...nuclear, power: { ...nuclear.power, architecture: "solar" as const } };
    expect(ridgeArrayCount(solar)).toBe(RIDGE_ARRAY_CAP);
    expect(ridgeSunElevationRad(1)).toBeGreaterThan(ridgeSunElevationRad(0));
    expect(Object.keys(MODULE_ASSET.ridge).every((key) => CAMERA_POSES.ridge[MODULE_ASSET.ridge[key]!] !== undefined)).toBe(true);
    expect(Object.values(GROUP_CAMERA.ridge).every((key) => CAMERA_POSES.ridge[key] !== undefined)).toBe(true);
    // The plant stands level; the crater wall starts beyond it.
    expect(ridgeRelief(0, 0, 0)).toBe(0);
    expect(ridgeRelief(0, -110, 0)).toBeLessThan(-20);
  });

  it("sees the Sun directly, with no receiver to lose sight of it", () => {
    const series = simulateTimeseries(ridge, { cycles: 1, samplesPerCycle: 48 });
    const points = series.points;
    expect(points.every((point) => point.receiverVisibility === 1)).toBe(true);
  });
});
