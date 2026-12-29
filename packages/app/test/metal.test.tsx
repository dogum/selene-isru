// @vitest-environment jsdom
import { canonicalSiteDesign, createSeededSiteDesign, DEFAULTS, evaluateSiteDesign, simulate } from "@selene-isru/engine";
import type { SimParams } from "@selene-isru/engine";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { inputActivity } from "../src/analysis/activity";
import { caseSummary } from "../src/analysis/summary";
import { ControlGroups } from "../src/components/ControlRail";
import { CampaignPanel } from "../src/components/panels/CampaignPanel";
import { GROUPS, heapsTailings, METAL_INPUTS, railParamsForGroup } from "../src/controls/manifest";
import { parseParams, serializeParams } from "../src/lib/url";
import { useStore } from "../src/state/store";
import { METAL_BILLET_CAP, metalBilletCount } from "../src/viewer/bindings";

const USED: SimParams = { ...DEFAULTS, metalUsedKgPerYear: 20000 };
const WORKS: SimParams = { ...DEFAULTS, equatorialProcess: "ilmenite", sitePrepTiming: "alongside", tHabitatCoverM: 2.5 };
const metalShown = (params: SimParams): string[] =>
  railParamsForGroup(GROUPS.find((group) => group.id === "construction")!, params)
    .map((def) => String(def.key))
    .filter((key) => METAL_INPUTS.has(key as keyof SimParams));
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

describe("metal and tailings put to use (v0.57)", () => {
  it("shows the metal inputs only where they can act", () => {
    expect(metalShown(DEFAULTS)).toEqual(["metalUsedKgPerYear"]);
    expect(metalShown(USED).sort()).toEqual([...METAL_INPUTS].sort());
    for (const key of METAL_INPUTS) expect(inputActivity(USED, key).activity, key).toBe("drives-results");
    for (const key of ["fMetalSubstitution", "kMetalShopMass"] as const) {
      expect(inputActivity(DEFAULTS, key).activity, key).toBe("no-effect");
    }
    // No oxides, no named metal; a crater plant makes none.
    const lumped: SimParams = { ...DEFAULTS, oxideModel: false };
    expect(metalShown(lumped)).toEqual([]);
    for (const params of [lumped, { ...DEFAULTS, site: "polar" as const }]) {
      expect(inputActivity(params, "metalUsedKgPerYear").activity).toBe("no-effect");
    }
  });

  it("says in the rail what the plant leaves and what using it saves", () => {
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Construction$/ }));
    expect(document.body.textContent).toMatch(/leaves 1,282\sKG\/DAY of metal: silicon 56%, iron 39%, titanium 5%\. It saves nothing until/i);
    show(USED);
    expect(document.body.textContent).toMatch(/uses 20\st\/yr in place of 5,000\skg\/yr of parts from Earth/i);
  });

  it("offers tailings as fill only where they are at hand, and sends the choice in a link", () => {
    show(WORKS);
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Site preparation$/ }));
    fireEvent.change(screen.getByLabelText("BERM AND COVER FILL"), { target: { value: "tailings" } });
    expect(useStore.getState().result.sitePrep.tailingsFillKg).toBeGreaterThan(6e5);
    expect(document.body.textContent).toMatch(/of the fill is tailings the excavators already haul/);
    const heaped: SimParams = { ...WORKS, fillSource: "tailings" };
    expect(parseParams(serializeParams(heaped)).fillSource).toBe("tailings");
    expect(parseParams("fillSource=sand")).toEqual({});
    // Everywhere the choice is hidden, it changes nothing.
    for (const patch of [{ sitePrepTiming: "before" }, { equatorialProcess: "mre" }, { site: "ridge" }, { site: "polar", polarLayout: "ridge" }] as Partial<SimParams>[]) {
      const params = { ...WORKS, ...patch };
      expect(heapsTailings(params)).toBe(false);
      expect(simulate({ ...params, fillSource: "tailings" }).sitePrep).toEqual(simulate(params).sitePrep);
    }
    expect(heapsTailings({ ...WORKS, site: "polar" })).toBe(true);
  });

  it("reports both in the campaign panel and the summary", () => {
    show({ ...WORKS, fillSource: "tailings", metalUsedKgPerYear: 20000 });
    render(<CampaignPanel />);
    const text = document.body.textContent!;
    expect(text).toMatch(/METAL USED ON SITE/);
    expect(text).toMatch(/GEAR RATIO \+ METAL/);
    expect(text).toMatch(/of it tailings/);
    expect(caseSummary(USED, simulate(USED))).toMatch(/The site uses 20(\.0)?\st\/yr of the metal it leaves\./);
  });

  it("leaves the casting shop out of Custom Site, which has no equipment for it", () => {
    const seeded = createSeededSiteDesign("equatorial");
    const design = canonicalSiteDesign({ ...seeded, params: { ...seeded.params, metalUsedKgPerYear: 20000 } });
    expect(design.params.metalUsedKgPerYear).toBe(0);
    expect(evaluateSiteDesign(design).topologyValid).toBe(true);
  });

  it("stacks a billet for each tonne used, up to what the yard holds", () => {
    expect(metalBilletCount(simulate(DEFAULTS))).toBe(0);
    expect(metalBilletCount(simulate(USED))).toBe(20);
    expect(metalBilletCount(simulate({ ...DEFAULTS, metalUsedKgPerYear: 400 }))).toBe(1);
    expect(metalBilletCount(simulate({ ...DEFAULTS, metalUsedKgPerYear: 200000 }))).toBe(METAL_BILLET_CAP);
  });
});
