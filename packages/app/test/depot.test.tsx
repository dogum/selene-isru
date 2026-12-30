// @vitest-environment jsdom
import { DEFAULTS, simulate } from "@selene-isru/engine";
import type { SimParams } from "@selene-isru/engine";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { inputActivity } from "../src/analysis/activity";
import { caseSummary } from "../src/analysis/summary";
import { ControlGroups } from "../src/components/ControlRail";
import { CampaignPanel } from "../src/components/panels/CampaignPanel";
import { GROUPS, railParamsForGroup } from "../src/controls/manifest";
import { parseParams, serializeParams } from "../src/lib/url";
import { useStore } from "../src/state/store";

const refuelGroup = GROUPS.find((item) => item.id === "refuel")!;
const DEPOT: SimParams = { ...DEFAULTS, refuelDemand: "depot" };
const KEYS = ["depotLoadKg", "fDepotTank", "depotFlightsPerTanker", "fDepotLoss"] as const;
const shown = (params: SimParams) => railParamsForGroup(refuelGroup, params).map((def) => def.key);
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

describe("propellant sold to an orbiting depot (v0.56)", () => {
  it("shows the inputs a depot reads, and the hidden ones are inert", () => {
    expect(shown(DEPOT)).toEqual(expect.arrayContaining([...KEYS]));
    for (const key of KEYS) {
      expect(inputActivity(DEPOT, key).activity, key).not.toBe("no-effect");
      const lander: SimParams = { ...DEFAULTS, refuelDemand: "lander" };
      expect(shown(lander)).not.toContain(key);
      expect(inputActivity(lander, key).activity, key).toBe("no-effect");
    }
    for (const key of ["sortiesPerYear", "McargoUp", "McargoDown"] as const) {
      expect(shown(DEPOT)).not.toContain(key);
      expect(inputActivity(DEPOT, key).activity, key).toBe("no-effect");
    }
    // Tankers that also bring cargo down read the load they land.
    expect(shown({ ...DEPOT, deliveryLander: "refuelled" })).toContain("McargoDown");
  });

  it("is chosen in the rail, says what a kilogram is worth, and travels in a link", () => {
    render(<ControlGroups />);
    fireEvent.click(screen.getByRole("button", { name: /^\W*Reusable lander$/ }));
    fireEvent.change(screen.getByLabelText("PRODUCT DEMAND"), { target: { value: "depot" } });
    expect(useStore.getState().params.refuelDemand).toBe("depot");
    expect(document.body.textContent).toMatch(/lift its oxygen to a depot .* Each kilogram made saves 1\.67 kg in LEO, against 6 if/);
    expect(simulate(parseParams(serializeParams(DEPOT)))).toEqual(simulate(DEPOT));
  });

  it("reports the sale in the campaign panel and the summary", () => {
    show(DEPOT);
    render(<CampaignPanel />);
    const text = document.body.textContent!;
    expect(text).toMatch(/SOLD TO AN ORBITING DEPOT/);
    expect(text).toMatch(/REACHES THE DEPOT · 44%/);
    expect(text).toMatch(/of hydrogen for its next flight/);
    expect(text).toMatch(/PRODUCT × WORTH IN ORBIT/);
    expect(caseSummary(DEPOT, simulate(DEPOT))).toMatch(/Tankers leave 144\st\/yr of it in an orbiting depot\. What it sells in orbit repays/);
    show({ ...DEPOT, site: "polar", polarProduct: "propellant", deliveryLander: "refuelled" });
    expect(document.body.textContent).toMatch(/none: the plant makes it/);
    expect(document.body.textContent).toMatch(/no longer sold to the depot, and the depot's tankers do the flying/);
  });
});
