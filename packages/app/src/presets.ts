import type { SimParams } from "@selene-isru/engine";
import { marePatch } from "./lib/mareSites";

export interface Preset {
  id: string;
  label: string;
  patch: Partial<SimParams>;
}

/** Preset scenarios (§5). Each is a param patch applied over DEFAULTS. */
export const PRESETS: Preset[] = [
  { id: "baseline", label: "Baseline 1 t/day", patch: {} },
  { id: "mare-assay", label: "High-Titanium Mare Soil", patch: { soilType: "highTiMare" } },
  { id: "highlands-assay", label: "Highlands Soil", patch: { soilType: "highlands" } },
  {
    // Eagle Engineering 1988's soil-fed plant: 7.5 wt% ilmenite mare soil,
    // magnetic concentration, and hydrogen reduction at 1,000 C.
    id: "ilmenite-mare",
    label: "Ilmenite Reduction (Mare Soil)",
    patch: { equatorialProcess: "ilmenite" }
  },
  {
    // Real ground 4 km from the Apollo 17 lander, whose returned soils average 13.4 wt% ilmenite.
    id: "taurus-littrow",
    label: "Ilmenite at Taurus-Littrow (Apollo 17)",
    patch: { equatorialProcess: "ilmenite", ...marePatch("apollo-17") }
  },
  {
    // High-Ti mare soil near the top of the lunar range (about 15 wt%).
    id: "ilmenite-high-ti",
    label: "Ilmenite Reduction (High-Ti Mare)",
    patch: { equatorialProcess: "ilmenite", fIlmenite: 0.15 }
  },
  {
    // Eagle 1988's basalt-fed plant: high-Ti basalt (about 33 wt% ilmenite)
    // crushed, ground, and separated before the same reactor.
    id: "ilmenite-basalt",
    label: "Ilmenite Reduction (High-Ti Basalt)",
    patch: { equatorialProcess: "ilmenite", ilmFeed: "basalt" }
  },
  { id: "shackleton", label: "Shackleton Ice Camp", patch: { site: "polar" } },
  {
    // Kleinhenz & Paz 2020's baseline: 15 t of water into LOX/LH2 in a
    // 225-day window after 48 h of commissioning, once a year. The plant is
    // sized for the window's rate; availability carries the 223-of-365-day duty.
    // Their plant stands on a sunlit ridge and tankers haul the water up to it.
    id: "polar-propellant",
    label: "Polar Propellant (NASA baseline)",
    patch: { site: "polar", polarLayout: "ridge", polarProduct: "propellant", targetKgPerDay: 67.26, plantAvailability: 0.611, commissioningDays: 2 }
  },
  {
    // Chen et al. 2021's yearly crewed sortie flown by their LH2/LOX stage
    // from LLO, refuelled with the default plant's oxygen.
    id: "crew-refuelling",
    label: "Crew Lander Refuelling",
    patch: { refuelDemand: "lander" }
  },
  {
    // The same sortie on methane, with the Mars ascent design's engine.
    id: "methane-refuelling",
    label: "Methane Lander Refuelling",
    patch: { refuelDemand: "lander", landerFuel: "methane" }
  },
  {
    // The same vehicle as a polar tanker: 8 sorties a year landing 5 t.
    id: "polar-tanker",
    label: "Polar Propellant Tanker",
    patch: { site: "polar", polarProduct: "propellant", refuelDemand: "lander", sortiesPerYear: 8, McargoDown: 5000 }
  },
  {
    // NASA's 25 t tanker load, sold in low lunar orbit from the ice plant.
    id: "polar-depot",
    label: "Orbiting Depot Supply",
    patch: { site: "polar", polarProduct: "propellant", refuelDemand: "depot" }
  },
  { id: "moon-base", label: "Moon Base", patch: { site: "ridge" } },
  {
    // 20 t a year of the metal the melt leaves, cast into parts Earth would otherwise land.
    id: "moon-base-metal",
    label: "Moon Base Metal Parts",
    patch: { site: "ridge", metalUsedKgPerYear: 20000 }
  },
  {
    // An ilmenite plant heaps its own tailings over two landing berms and the habitat.
    id: "ilmenite-tailings-berms",
    label: "Berms from Tailings",
    patch: { equatorialProcess: "ilmenite", sitePrepTiming: "alongside", fillSource: "tailings", nLandingZones: 2, tHabitatCoverM: 2.5 }
  },
  {
    // NASA's Moon Base guide, Phase 1 (to 2029): commercial landers of about
    // 2 t and no camp yet, so the smallest plant this model sizes, by itself.
    id: "moon-base-1",
    label: "Moon Base Phase 1 (pilot plant)",
    patch: { site: "ridge", targetKgPerDay: 10, outpostLoadKw: 0, landerPayloadKg: 2000, missionYears: 5, landingsPerYear: 6 }
  },
  {
    // Phase 2 (2029-2032): landers of up to 5 t, crews twice a year, and a
    // six-person camp's load (NASA CR-2020-220368).
    id: "moon-base-2",
    label: "Moon Base Phase 2 (first camp)",
    patch: { site: "ridge", targetKgPerDay: 100, landerPayloadKg: 5000, missionYears: 5, landingsPerYear: 8 }
  },
  {
    // Phase 3 (from 2032): landers of up to 8 t, a continuous crew, and
    // fission surface power. The camp load doubles the six-person camp's.
    id: "moon-base-3",
    label: "Moon Base Phase 3 (continuous crew)",
    patch: { site: "ridge", targetKgPerDay: 1000, outpostLoadKw: 60, landerPayloadKg: 8000, missionYears: 10, landingsPerYear: 9 }
  },
  { id: "industrial", label: "Industrial 10 t/day", patch: { targetKgPerDay: 10000 } },
  {
    id: "minimal",
    label: "Minimal Outpost",
    patch: { targetKgPerDay: 100, missionYears: 10 }
  },
  // One standard error either side of LCROSS's 5.6 +/- 2.9% (Colaprete et al. 2010).
  { id: "lean-ice", label: "Crater Ice, LCROSS Low (2.7%)", patch: { site: "polar", chiIce: 0.027 } },
  { id: "rich-ice", label: "Crater Ice, LCROSS High (8.5%)", patch: { site: "polar", chiIce: 0.085 } }
];
