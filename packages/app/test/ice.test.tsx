// @vitest-environment jsdom
import { DEFAULTS, simulate } from "@selene-isru/engine";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { GOALS, optimize } from "../src/analysis/brief";
import { ControlRail } from "../src/components/ControlRail";
import { GROUPS, railParamsForGroup } from "../src/controls/manifest";
import { ICE_RANGE, ICE_SPREAD, iceRangeResults } from "../src/lib/ice";
import { useStore } from "../src/state/store";

afterEach(cleanup);

describe("crater ice (v0.49)", () => {
  it("carries LCROSS's error wherever an ice spread is used", () => {
    expect(ICE_RANGE[0]).toBeCloseTo(0.027, 9);
    expect(ICE_RANGE[1]).toBeCloseTo(0.085, 9);
    expect(ICE_SPREAD).toBeCloseTo(2.9 / 5.6, 9);
    expect(GROUPS.flatMap((group) => railParamsForGroup(group, { ...DEFAULTS, site: "polar" })).find((def) => def.key === "chiIce")!.evidence.defaultUncertainty).toBe(ICE_SPREAD);
    const [lean, rich] = iceRangeResults({ ...DEFAULTS, site: "polar" });
    expect(lean.logistics.totalInfraMassKg).toBeGreaterThan(rich.logistics.totalInfraMassKg);
  });

  it("says what lean ice does to the plant as built", () => {
    useStore.getState().applyPatch({ ...DEFAULTS, site: "polar" });
    const { container } = render(<ControlRail />);
    fireEvent.click(screen.getByText("Extraction — Sublimation"));
    const text = container.textContent!;
    const share = Math.round(simulate({ site: "polar" }).excavation.leanIceOutputFraction! * 100);
    expect(text).toContain("5.6% ice in one crater, give or take 2.9%");
    expect(text).toContain(`makes ${share}% of its target if the ice turns out to be 2.7%`);
  });

  it("does not let the Brief choose the ground's ice grade", () => {
    const found = optimize({ ...DEFAULTS, chiIce: 0.04 }, { ...GOALS.find((goal) => goal.id === "polar-water")!.constraints });
    expect(new Set(found.all.map((candidate) => candidate.params.chiIce))).toEqual(new Set([0.04]));
  });
});
