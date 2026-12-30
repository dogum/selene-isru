import { DEFAULTS, simulate } from "@selene-isru/engine";
import type { SimParams } from "@selene-isru/engine";
import { describe, expect, it } from "vitest";
import { TOURS, captionText } from "../src/tours";

describe("tour captions follow the engine", () => {
  const polarTour = TOURS.find((tour) => tour.id === "polar-water")!;
  const caption = (index: number, params: SimParams): string =>
    captionText(polarTour.beats[index]!.caption, simulate(params), params);

  it("narrate fission when the engine selects it at the polar site", () => {
    const params = { ...DEFAULTS, site: "polar" as const };
    expect(simulate(params).power.architecture).toBe("nuclear");
    expect(caption(0, params)).toMatch(/fission plant is lighter/);
    expect(caption(1, params)).toMatch(/solar alternative, 95\.5\st against 10\.8\st of fission plant\. The 8\.9\skm cable to the floor is 14\.9\st of it/);
    expect(caption(1, { ...params, craterSupply: "beam" })).toMatch(/solar alternative\. Beaming delivers only 17%/);
  });

  it("narrate rim solar when the engine selects it", () => {
    // Free night storage, a cheap array, and light lasers make the solar option the lighter one.
    const params = { ...DEFAULTS, site: "polar" as const, craterSupply: "beam" as const, polarLongestShadowHours: 1, polarIlluminationFraction: 0.95, Rarray: 5, kLaserKgPerKw: 5, SEreactants: 1500, kFuelCellKgPerKw: 0, kConversionKgPerKwe: 60 };
    expect(simulate(params).power.architecture).toBe("solar");
    expect(caption(0, params)).toMatch(/rim solar power feeds/);
    expect(caption(1, params)).toMatch(/beamed to the floor at 17% delivery/);
    const cabled = { ...params, craterSupply: "cable" as const, dCraterCableKm: 1 };
    expect(simulate(cabled).power.architecture).toBe("solar");
    expect(caption(1, cabled)).toMatch(/storage in the light\. The 1\skm cable to the floor weighs/);
  });
});
