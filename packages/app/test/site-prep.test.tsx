// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DEFAULTS, simulate, type SimParams } from "@selene-isru/engine";
import * as THREE from "three";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { inputActivity } from "../src/analysis/activity";
import { CampaignPanel } from "../src/components/panels/CampaignPanel";
import { ControlGroups } from "../src/components/ControlRail";
import { evidenceForParam } from "../src/controls/evidence";
import { GROUPS, railParamsForGroup } from "../src/controls/manifest";
import { parseParams, serializeParams } from "../src/lib/url";
import { useStore } from "../src/state/store";
import { habitatCoverThickness, landingBermHeight, landingPadCount, landingZoneCount, LANDING_ZONE_CAP } from "../src/viewer/bindings";
import { Berm, Heap } from "../src/viewer/dioramas/earthworks";

const group = GROUPS.find((item) => item.id === "site-prep")!;
const shown = (patch: Partial<SimParams>) => railParamsForGroup(group, { ...DEFAULTS, ...patch }).map((def) => def.key);

beforeAll(() => {
  // Panel charts size themselves with ResizeObserver, which jsdom lacks.
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
});

afterEach(() => {
  cleanup();
  act(() => useStore.getState().applyPatch({ ...DEFAULTS }));
});

describe("site preparation in the app (v0.35)", () => {
  it("shows a feature's dimensions only once it is asked for, and hides only inert inputs", () => {
    expect(shown({})).toEqual(["nLandingZones", "tHabitatCoverM", "nPrepExcavators", "nLandingPads"]);
    expect(shown({ nLandingPads: 1 })).toContain("ePadOuterKwhPerM2");
    expect(shown({ nLandingPads: 1, padMethod: "polymer" })).toContain("padPowerKw");
    expect(shown({ nLandingPads: 1, padMethod: "polymer" })).not.toContain("ePadOuterKwhPerM2");
    expect(inputActivity({ ...DEFAULTS, nLandingPads: 1, padMethod: "polymer" }, "ePadOuterKwhPerM2").activity).toBe("no-effect");
    expect(shown({ nLandingZones: 1 })).toEqual(expect.arrayContaining(["dLanderM", "aLandingM", "zLandingZoneM", "hLandingBermM"]));
    expect(shown({ tHabitatCoverM: 2 })).toContain("dHabitatM");
    expect(inputActivity({ ...DEFAULTS }, "dHabitatM").activity).toBe("no-effect");
    expect(inputActivity({ ...DEFAULTS, tHabitatCoverM: 2.5 }, "dHabitatM").activity).not.toBe("no-effect");
    for (const site of ["equatorial", "polar"] as const) expect(shown({ site })).toContain("nLandingZones");
  });

  it("switches the timing from the rail and round-trips it", () => {
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\S+ ?Site preparation$/ }));
    fireEvent.change(screen.getByRole("combobox", { name: /SITE WORKS TIMING/ }), { target: { value: "alongside" } });
    expect(useStore.getState().params.sitePrepTiming).toBe("alongside");
    act(() => useStore.getState().setParam("nLandingPads", 1));
    fireEvent.change(screen.getByRole("combobox", { name: /LANDING PAD OUTER RING/ }), { target: { value: "polymer" } });
    expect(useStore.getState().params.padMethod).toBe("polymer");
    expect(screen.getByText(/bound with polymer landed from Earth/)).toBeTruthy();
    const patch = { sitePrepTiming: "alongside", nLandingZones: 2, padMethod: "gravel" } as const;
    expect(parseParams(serializeParams({ ...DEFAULTS, ...patch }))).toEqual(patch);
    expect(parseParams("sitePrepTiming=later&padMethod=brick")).toEqual({});
  });

  it("names the site works that delay the first product", () => {
    act(() => useStore.getState().applyPatch({ ...DEFAULTS, nLandingZones: 1, tHabitatCoverM: 2.5 }));
    render(<CampaignPanel />);
    expect(screen.getByText(/150 days preparing the site, which outlasts 30 days of commissioning/)).toBeTruthy();
    expect(screen.getByText(/SITE WORKS/).textContent).toMatch(/814\sT/);
    cleanup();
    act(() => useStore.getState().applyPatch({ ...DEFAULTS, nLandingZones: 1, fissionSiting: "berm", dSeparationKm: 0.2 }));
    render(<CampaignPanel />);
    expect(screen.getByText(/148 days preparing the site and raising the reactor's berm/)).toBeTruthy();
    cleanup();
    act(() => useStore.getState().applyPatch({ ...DEFAULTS, nLandingPads: 1 }));
    render(<CampaignPanel />);
    expect(screen.getByText(/74 days building a landing pad/)).toBeTruthy();
  });

  it("cites NASA's site plan and the pad study", () => {
    expect(evidenceForParam({ key: "padPowerKw", group: "sitePrep", source: "Metzger & Autry 2022, x", min: 5, max: 500, unit: "kW" }).sourceUrl)
      .toBe("https://arxiv.org/abs/2205.00378");
    const evidence = evidenceForParam({ key: "hLandingBermM", group: "sitePrep", source: "Gelino et al. 2026, x", min: 0.5, max: 8, unit: "m" });
    expect(evidence.sourceUrl).toBe("https://ntrs.nasa.gov/citations/20260000624");
  });

  it("maps the result onto the scene", () => {
    expect(landingZoneCount(simulate({}))).toBe(0);
    expect(landingZoneCount(simulate({ nLandingZones: 9 }))).toBe(LANDING_ZONE_CAP);
    // Pads take the scene's spots first; bare zones fill what is left.
    const both = simulate({ nLandingZones: 9, nLandingPads: 2 });
    expect([landingPadCount(both), landingZoneCount(both)]).toEqual([2, LANDING_ZONE_CAP - 2]);
    expect(habitatCoverThickness(DEFAULTS)).toBe(0);
    expect(habitatCoverThickness({ ...DEFAULTS, tHabitatCoverM: 5 })).toBe(2.4);
    expect(landingBermHeight(DEFAULTS)).toBeCloseTo(1.875, 6);
  });

  it("heaps a berm whose crest follows its height and whose toes reach the ground", () => {
    const berm = new Berm({ center: new THREE.Vector3(), radiusX: 8, radiusZ: 8, sampleHeight: () => 0 });
    const top = (): number => { berm.mesh.geometry.computeBoundingBox(); return berm.mesh.geometry.boundingBox!.max.y; };
    berm.setHeight(1);
    const low = top();
    berm.setHeight(2);
    expect(top() / low).toBeCloseTo(2, 1);
    expect(berm.mesh.geometry.boundingBox!.min.y).toBeLessThan(0);
  });

  it("stands a heap where its label and flow arrows point, whatever the ground does", () => {
    const heap = new Heap(new THREE.Vector3(-20, 1.5, 14), 0.65, (x) => 1.5 + 0.02 * (x + 20));
    heap.setHeight(3);
    expect(heap.group.getWorldPosition(new THREE.Vector3()).toArray()).toEqual([-20, 1.5, 14]);
    // The viewer only picks and outlines assets that have children.
    expect(heap.group.children).toEqual([heap.mesh]);
    heap.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(heap.group);
    const middle = box.getCenter(new THREE.Vector3());
    expect(Math.hypot(middle.x + 20, middle.z - 14)).toBeLessThan(0.6);
    expect(box.max.y - 1.5).toBeCloseTo(3, 0);
    expect(box.max.x - box.min.x).toBeGreaterThan(2 * (3 / 0.65) * 0.85);
    heap.setHeight(0);
    expect(heap.mesh.visible).toBe(false);
  });
});
