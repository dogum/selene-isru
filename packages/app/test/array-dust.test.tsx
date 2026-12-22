// @vitest-environment jsdom
import { DEFAULTS, PARAM_META, type SimParams } from "@selene-isru/engine";
import { describe, expect, it } from "vitest";
import { inputActivity } from "../src/analysis/activity";
import { evidenceForParam } from "../src/controls/evidence";
import { GROUPS, railParamsForGroup } from "../src/controls/manifest";

const power = GROUPS.find((item) => item.id === "power")!;
const shown = (patch: Partial<SimParams>) => railParamsForGroup(power, { ...DEFAULTS, ...patch }).map((def) => def.key);

describe("array dust in the app (v0.37)", () => {
  it("asks how far the landings are only while landings throw dust", () => {
    expect(shown({})).toContain("nDustLandingsPerYear");
    expect(shown({})).not.toContain("dArrayLandingKm");
    expect(shown({ nDustLandingsPerYear: 2 })).toContain("dArrayLandingKm");
    expect(shown({ nDustLandingsPerYear: 2, nLandingPads: 1 })).not.toContain("dArrayLandingKm");
    // Hidden only where it is inert.
    expect(inputActivity({ ...DEFAULTS }, "dArrayLandingKm").activity).toBe("no-effect");
    expect(inputActivity({ ...DEFAULTS, nDustLandingsPerYear: 2, nLandingPads: 1 }, "dArrayLandingKm").activity).toBe("no-effect");
    expect(inputActivity({ ...DEFAULTS, nDustLandingsPerYear: 2 }, "dArrayLandingKm").activity).not.toBe("no-effect");
  });

  it("cites its sources", () => {
    const link = (key: "dustNaturalMgCm2Yr" | "kDustCm2PerMg") => {
      const meta = PARAM_META[key];
      return evidenceForParam({ key, group: meta.group, source: meta.source, min: meta.min, max: meta.max, unit: meta.unit }).sourceUrl;
    };
    expect(link("dustNaturalMgCm2Yr")).toBe("https://doi.org/10.1029/2019JE006054");
    expect(link("kDustCm2PerMg")).toBe("https://ntrs.nasa.gov/citations/19920002733");
  });
});
