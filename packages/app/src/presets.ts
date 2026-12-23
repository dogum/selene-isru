import type { SimParams } from "@selene-isru/engine";

export interface Preset {
  id: string;
  label: string;
  patch: Partial<SimParams>;
}

/** Highlands regolith, which the south pole's ridges are made of. */
const HIGHLANDS = {
  oxideSiO2: 0.45,
  oxideTiO2: 0.01,
  oxideAl2O3: 0.28,
  oxideFeO: 0.06,
  oxideMgO: 0.07,
  oxideCaO: 0.13
} satisfies Partial<SimParams>;

/** Preset scenarios (§5). Each is a param patch applied over DEFAULTS. */
export const PRESETS: Preset[] = [
  { id: "baseline", label: "Baseline 1 t/day", patch: {} },
  {
    id: "mare-assay",
    label: "Mare Basalt Assay",
    patch: {
      oxideSiO2: 0.45,
      oxideTiO2: 0.04,
      oxideAl2O3: 0.13,
      oxideFeO: 0.18,
      oxideMgO: 0.09,
      oxideCaO: 0.11
    }
  },
  {
    id: "highlands-assay",
    label: "Highlands Assay",
    patch: HIGHLANDS
  },
  {
    // Eagle Engineering 1988's soil-fed plant: 7.5 wt% ilmenite mare soil,
    // magnetic concentration, and hydrogen reduction at 1,000 C.
    id: "ilmenite-mare",
    label: "Ilmenite Reduction (Mare Soil)",
    patch: { equatorialProcess: "ilmenite" }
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
    // The same vehicle as a polar tanker: 8 sorties a year landing 5 t.
    id: "polar-tanker",
    label: "Polar Propellant Tanker",
    patch: { site: "polar", polarProduct: "propellant", refuelDemand: "lander", sortiesPerYear: 8, McargoDown: 5000 }
  },
  { id: "moon-base", label: "Moon Base", patch: { site: "ridge", ...HIGHLANDS } },
  {
    // NASA's Moon Base guide, Phase 1 (to 2029): commercial landers of about
    // 2 t and no camp yet, so the smallest plant this model sizes, by itself.
    id: "moon-base-1",
    label: "Moon Base Phase 1 (pilot plant)",
    patch: { site: "ridge", ...HIGHLANDS, targetKgPerDay: 10, outpostLoadKw: 0, landerPayloadKg: 2000, missionYears: 5, landingsPerYear: 6 }
  },
  {
    // Phase 2 (2029-2032): landers of up to 5 t, crews twice a year, and a
    // six-person camp's load (NASA CR-2020-220368).
    id: "moon-base-2",
    label: "Moon Base Phase 2 (first camp)",
    patch: { site: "ridge", ...HIGHLANDS, targetKgPerDay: 100, landerPayloadKg: 5000, missionYears: 5, landingsPerYear: 8 }
  },
  {
    // Phase 3 (from 2032): landers of up to 8 t, a continuous crew, and
    // fission surface power. The camp load doubles the six-person camp's.
    id: "moon-base-3",
    label: "Moon Base Phase 3 (continuous crew)",
    patch: { site: "ridge", ...HIGHLANDS, targetKgPerDay: 1000, outpostLoadKw: 60, landerPayloadKg: 8000, missionYears: 10, landingsPerYear: 9 }
  },
  { id: "industrial", label: "Industrial 10 t/day", patch: { targetKgPerDay: 10000 } },
  {
    id: "minimal",
    label: "Minimal Outpost",
    patch: { targetKgPerDay: 100, missionYears: 10 }
  },
  {
    id: "rich-ice",
    label: "PSR Ice-Rich Assay",
    patch: {
      site: "polar",
      chiIce: 0.12,
      oxideSiO2: 0.43,
      oxideTiO2: 0.01,
      oxideAl2O3: 0.24,
      oxideFeO: 0.08,
      oxideMgO: 0.08,
      oxideCaO: 0.16
    }
  }
];
