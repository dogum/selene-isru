// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MARE_SITES, PARAM_META, simulate, type SimParams } from "@selene-isru/engine";
import { describe, expect, it } from "vitest";

const root = new URL("../../../", import.meta.url);
const readme = readFileSync(fileURLToPath(new URL("README.md", root)), "utf8").replace(/\s+/g, " ");
const run = (params: Partial<SimParams>) => simulate(params);
const kw = (params: Partial<SimParams>) => `${Math.round(run(params).energy.gridPowerW / 1000)} kW`;
const tonnes = (kg: number) => `${kg >= 100_000 ? Math.round(kg / 1000) : (kg / 1000).toFixed(1)} t`;

describe("README", () => {
  it("quotes what the engine computes today", () => {
    const equator = run({});
    const ridge = run({ site: "ridge" });
    const ilmenite = run({ equatorialProcess: "ilmenite" });
    for (const claim of [
      `draws ${kw({})}, and the power plant is ${tonnes(equator.power.nuclearMassKg)} of the ${tonnes(equator.logistics.totalInfraMassKg)} landed`,
      `fission weighs ${tonnes(equator.power.nuclearMassKg)}`,
      `weighs ${tonnes(equator.power.solarMassKg)} at the equator and ${tonnes(ridge.power.solarMassKg)} on the`,
      `[${tonnes(run({ storageType: "battery" }).power.solarMassKg)}](https://dogum.github.io/selene-isru/?storageType=battery)`,
      `needs ${kw({ equatorialProcess: "ilmenite" })} but lands ${tonnes(ilmenite.logistics.totalInfraMassKg)} and a second lander`,
      `day ${Math.ceil(equator.campaign.paybackDays!)} to day ${Math.ceil(ilmenite.campaign.paybackDays!)}`,
      `needs ${Math.round(run({ targetKgPerDay: 10 }).energy.secTotal_kWhPerKg)} kWh per kilogram of oxygen, twice what ${Math.round(run({ targetKgPerDay: 54.8 }).electrolysis.reactorKgPerDay)} kg/day reactors need`,
      `gives ${ridge.electrolysis.xO2Effective.toFixed(2)} kg of oxygen per kilogram against ${equator.electrolysis.xO2Effective.toFixed(2)} kg from mare. It digs ${Math.round((1 - ridge.excavation.soilMovedKgPerDay / equator.excavation.soilMovedKgPerDay) * 100)}% less`,
      `default plant lands ${tonnes(run({ fissionSiting: "terrain", dSeparationKm: 0.7 }).logistics.totalInfraMassKg)}; bury it and it lands ${tonnes(run({ fissionSiting: "buried", dSeparationKm: 0.1 }).logistics.totalInfraMassKg)}`,
      `gives a ${tonnes(run({ site: "polar" }).logistics.totalInfraMassKg)} plant for a tonne of water a day; at 2.7% it takes ${tonnes(run({ site: "polar", chiIce: 0.027 }).logistics.totalInfraMassKg)}`,
      `finds 2.7% makes ${Math.round(run({ site: "polar" }).excavation.leanIceOutputFraction! * 100)}% of its target`,
      `finds 1%, it needs ${kw({ site: "polar", chiIce: 0.01 })} to catch up, up from ${kw({ site: "polar" })}`
    ]) {
      expect(readme).toContain(claim);
    }
    const near = (mareLocation: "apollo-15" | "apollo-17") =>
      tonnes(run({ mareLocation, equatorialProcess: "ilmenite", fIlmenite: MARE_SITES[mareLocation].fIlmenite }).logistics.totalInfraMassKg);
    expect(readme).toContain(`lands ${near("apollo-17")} near`);
    expect(readme).toContain(`and ${near("apollo-15")} near Apollo 15`);
    const crater = run({ site: "polar" });
    const tankers = run({ site: "polar", polarLayout: "ridge" });
    const beamed = run({ site: "polar", craterSupply: "beam" });
    expect(readme).toContain(`weighs ${tonnes(crater.power.solarMassKg)} [by cable]`);
    expect(readme).toContain(`and ${tonnes(beamed.power.solarMassKg)} [by laser]`);
    expect(readme).toContain(`needs ${Math.round(tankers.power.solarMassKg / 1000)} t of solar power against that ${tonnes(crater.power.solarMassKg)}`);
    expect(readme).toContain(`staying down is lighter, ${tonnes(crater.logistics.totalInfraMassKg)} to ${tonnes(tankers.logistics.totalInfraMassKg)}`);
    const leibnitz = run({ site: "ridge", ridgeLocation: "leibnitz-beta" });
    const sunlit = (result: typeof ridge) => `${Math.round(result.power.siteProfile.averageIllumination * 100)}%`;
    expect(readme).toContain(`is sunlit ${sunlit(ridge)} of the time`);
    expect(readme).toContain(`${sunlit(leibnitz)}, so the same solar plant weighs ${tonnes(ridge.power.solarMassKg)} on one and ${tonnes(leibnitz.power.solarMassKg)} on the other`);
    const rim = run({ site: "ridge", ridgeLocation: "shackleton-rim" });
    expect(readme).toContain(`less sun than Connecting ridge, ${sunlit(rim)} to ${sunlit(ridge)}, but its shadows are shorter, so its solar plant is lighter: ${tonnes(rim.power.solarMassKg)} to ${tonnes(ridge.power.solarMassKg)}`);
    expect(readme).toContain(`They cross at about ${(ridge.power.pCritW / 1000).toFixed(1)} kW`);
    expect(ilmenite.logistics.nMissions).toBe(2);
    const blocked = (params: Partial<SimParams>) => Math.round((1 - run(params).power.arrayDustTransmittance) * 100);
    expect(readme).toContain(`block ${blocked({ nDustLandingsPerYear: 2, dArrayLandingKm: 1 })}% of an array's light`);
    expect(readme).toContain(`own dust blocks ${blocked({})}%`);
  });

  it("counts the inputs that have no published source", () => {
    const sources = Object.values(PARAM_META).map((meta) => meta.source);
    const assumed = sources.filter((source) =>
      /^spec|assumption|engineering estimate|uncited/i.test(source) && !/NTRS|doi|AIAA|NASA\/|http/.test(source)
    );
    expect(readme).toContain(`${assumed.length} of the ${sources.length} are design assumptions`);
  });

  it("links only to files that exist", () => {
    const links = [...readme.matchAll(/\]\((?!https?:|#)([^)#]+)/g)].map((match) => match[1]!);
    expect(links.length).toBeGreaterThan(50);
    expect(links.filter((link) => !existsSync(fileURLToPath(new URL(link, root))))).toEqual([]);
  });
});
