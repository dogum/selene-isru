import { craterCabled } from "@selene-isru/engine";
import type { SimParams, SimResult } from "@selene-isru/engine";
import { formatQtyText } from "../lib/format";
import { minesSoil } from "../lib/sites";

export type ProcessKind = "material" | "power" | "logistics" | "construction";

export interface ProcessEdgeView {
  from: string;
  to: string;
  shortLabel: string;
  label: string;
  kind: ProcessKind;
}

export type ModelMaturity =
  | "REFERENCE DATA"
  | "LITERATURE-DERIVED"
  | "SIMPLIFIED CORRELATION"
  | "DESIGN ASSUMPTION";

export interface AssetKnowledge {
  purpose: string;
  inputs: string[];
  assumptions: string[];
  maturity: ModelMaturity;
}

const KNOWLEDGE: Record<"equatorial" | "polar", Record<string, AssetKnowledge>> = {
  equatorial: {
    excavator: {
      purpose: "Excavate and meter lunar regolith into the oxygen-production chain.",
      inputs: ["Production target", "Regolith density and cohesion", "Cut geometry", "Drive efficiency"],
      assumptions: [
        "Fleet energy is represented by a specific mining-energy correlation.",
        "Terrain mechanics are steady-state and do not model wheel slip or abrasive wear."
      ],
      maturity: "SIMPLIFIED CORRELATION"
    },
    hauler: {
      purpose: "Move excavated regolith from the trench to the MRE feed system.",
      inputs: ["Regolith throughput", "Fleet mass factor", "Traverse speed", "Drive efficiency"],
      assumptions: [
        "Haul duty is folded into the fleet-level mining energy and mass factors.",
        "Availability and spares apply plant-wide in the campaign ledger, not per vehicle; route congestion is not modelled."
      ],
      maturity: "DESIGN ASSUMPTION"
    },
    reactor: {
      purpose: "Convert molten regolith into oxygen product and construction-grade slag.",
      inputs: ["Regolith feed", "Electrical power", "Cell voltage", "Melt temperature", "Largest reactor"],
      assumptions: [
        "The current is the melt's only heater, so the cell voltage rises until it covers the reaction, the feed's melting, and the shell loss.",
        "Oxide recovery is gated by applied voltage after lumped activation, area-specific ohmic, and concentration losses.",
        "Electrode area and voltage closure are explicit, but geometry, bubbles, materials, kinetics, and lifetime are not resolved."
      ],
      maturity: "SIMPLIFIED CORRELATION"
    },
    castingYard: {
      purpose: "Cast hot slag coproduct into pads, shielding, and structural feedstock.",
      inputs: ["Slag throughput", "Casting temperature drop", "Slag density", "Pad geometry"],
      assumptions: [
        "Cooling stress uses a simplified constrained thermal-strain calculation.",
        "Material handling losses and long-duration fracture growth are not represented."
      ],
      maturity: "SIMPLIFIED CORRELATION"
    },
    tanks: {
      purpose: "Condition and hold independently sized product and feed inventories as an operational reserve.",
      inputs: ["Mission stream ledger", "Reserve duration", "Stream properties", "MLI construction"],
      assumptions: [
        "Each active stream receives its own density, reserve volume, tank mass, conditioning duty, heat leak, and loss calculation.",
        "Actual phase loss follows residual heat after the selected passive, limited, or zero-boil-off control mode."
      ],
      maturity: "LITERATURE-DERIVED"
    },
    station: {
      purpose: "Select and size the lower-mass solar or nuclear surface-power architecture.",
      inputs: ["Grid demand", "Solar incidence", "Storage performance", "Nuclear specific mass"],
      assumptions: [
        "Architecture selection compares analytical system-mass slopes at the operating point.",
        "Reliability, redundancy, packaging, and maintenance logistics are not monetized."
      ],
      maturity: "SIMPLIFIED CORRELATION"
    },
    pad: {
      purpose: "Receive landed infrastructure and reuse slag output as prepared surface area.",
      inputs: ["Infrastructure mass", "Lander performance", "Packing efficiency", "Pad design"],
      assumptions: [
        "Mission count uses an ideal rocket-equation payload estimate.",
        "Landing cadence and spares are in the campaign ledger; boil-off during flight, crew, and schedule risk are excluded."
      ],
      maturity: "SIMPLIFIED CORRELATION"
    },
    habitat: {
      purpose: "Demonstrate how slag production can close the habitat shielding loop.",
      inputs: ["Shield depth", "Roof area", "Slag density", "Internal pressure"],
      assumptions: [
        "The simulator sizes bulk overhead shielding, not a complete pressure-vessel structure.",
        "Radiation effectiveness, construction sequencing, and penetrations require detailed design."
      ],
      maturity: "DESIGN ASSUMPTION"
    }
  },
  polar: {
    excavator: {
      purpose: "Excavate ice-bearing regolith from the permanently shadowed region.",
      inputs: ["Water target", "Ice fraction", "Regolith mechanics", "Drive efficiency"],
      assumptions: [
        "Ice is uniformly distributed at the selected bulk mass fraction.",
        "Fleet duty is represented by steady-state mining energy and mass factors."
      ],
      maturity: "DESIGN ASSUMPTION"
    },
    tents: {
      purpose: "Carry icy feedstock through a heated auger and recover the water vapor through sublimation and condensation.",
      inputs: ["Icy feed", "PSR temperature", "Sublimation temperature", "Pore radius"],
      assumptions: [
        "Mass and heater efficiency come from a NASA study's continuous auger dryer; the auger's own size, speed, and torque are not modelled.",
        "A cold-regime average heat capacity represents the regolith heating path.",
        "Knudsen transport uses a representative pore radius rather than a resolved bed model."
      ],
      maturity: "SIMPLIFIED CORRELATION"
    },
    receiver: {
      purpose: "Receive beamed power, collect water, and optionally produce methane and oxygen.",
      inputs: ["Recovered water", "Beamed or nuclear power", "Electrolyzer voltage", "Sabatier conversion"],
      assumptions: [
        "The optional Sabatier loop uses a fixed single-pass conversion; equilibrium is diagnostic only.",
        "The Sabatier block (reactor, condenser, water and CH₄/H₂ separation) is charged per kg/day of methane from NASA's 2017 Mars design, which also carries a CO₂ freezer this loop does not need; catalyst aging is not modelled."
      ],
      maturity: "LITERATURE-DERIVED"
    },
    tanks: {
      purpose: "Condition and store water, oxygen, residual hydrogen, methane, and imported carbon-dioxide inventories.",
      inputs: ["Conserved process streams", "Reserve duration", "Stream properties", "MLI construction"],
      assumptions: [
        "Each active stream resolves density, temperature, phase enthalpy, conditioning SEC, reserve volume, and tank mass independently.",
        "A shared control budget is allocated by heat leak; transient transfer, chill-down, and co-storage constraints remain outside the model."
      ],
      maturity: "LITERATURE-DERIVED"
    },
    towers: {
      purpose: "Collect rim sunlight and beam usable power to the shadowed crater floor.",
      inputs: ["Grid demand", "Solar incidence", "Beam divergence", "Receiver radius"],
      assumptions: [
        "Beam propagation is represented by geometric divergence and fixed conversion efficiencies.",
        "Imported profiles can resolve deterministic illumination and receiver visibility; pointing statistics and tower structural dynamics remain outside the model."
      ],
      maturity: "SIMPLIFIED CORRELATION"
    },
    station: {
      purpose: "Provide the alternative nuclear architecture for continuous polar power.",
      inputs: ["Grid demand", "Source and sink temperatures", "Specific mass", "Radiator emissivity"],
      assumptions: [
        "System mass is a specific-mass slope plus shielding intercept.",
        "Reliability, redundancy, packaging, and reactor siting constraints are not monetized."
      ],
      maturity: "SIMPLIFIED CORRELATION"
    },
    habitat: {
      purpose: "Represent an occupied polar outpost consuming stored products; the pole makes no slag for shielding.",
      inputs: ["Stored product", "Landed infrastructure"],
      assumptions: [
        "Habitat demand is illustrative and is not a closed crew consumables model.",
        "The shielding calculation does not replace pressure-shell or radiation transport design."
      ],
      maturity: "DESIGN ASSUMPTION"
    }
  }
};

/** Assets whose role differs when the crater plant's solar power comes down a cable. */
const CRATER_CABLE_KNOWLEDGE: Record<string, AssetKnowledge> = {
  receiver: {
    ...KNOWLEDGE.polar.receiver!,
    purpose: "Take power from the rim's cable or the reactor, collect water, and optionally produce methane and oxygen.",
    inputs: ["Recovered water", "Cable or nuclear power", "Electrolyzer voltage", "Sabatier conversion"]
  },
  towers: {
    purpose: "Collect rim sunlight, store it beside the arrays, and send a steady load down a cable.",
    inputs: ["Grid demand", "Solar incidence", "Cable length", "Cable loss"],
    assumptions: [
      "One cable, designed as the reactor's is, with a converter and its radiator at each end. No spare is charged.",
      "The store stays on the rim, so the cable carries the load and not the arrays' peak.",
      "Laying a cable down a 30 degree wall is not modelled."
    ],
    maturity: "SIMPLIFIED CORRELATION"
  }
};

/** Assets whose role differs when the polar plant stands on the ridge. */
const RIDGE_PLANT_KNOWLEDGE: Record<string, AssetKnowledge> = {
  tents: {
    purpose: "Heat the icy feed at the mine and freeze the vapor into the tanker parked beside it.",
    inputs: ["Icy feed", "PSR temperature", "Sublimation temperature", "Mine power"],
    assumptions: [
      "Mass and heater efficiency come from a NASA study's continuous auger dryer.",
      "The tanker is the cold trap; freezing vapor on its walls is assumed to need no extra power."
    ],
    maturity: "SIMPLIFIED CORRELATION"
  },
  tanker: {
    purpose: "Catch the mine's water as ice, drive it up to the ridge, and hand it over thawed.",
    inputs: ["Water per trip", "Route length", "Climb", "Speed", "Recharge stop"],
    assumptions: [
      "Tank, battery, and platform follow NASA's 2020 polar study; one tanker is always filling.",
      "Driving energy per kilogram is the Apollo rover's, plus the climb. Slip in cold crater soil is not modelled.",
      "Thawing uses electric heat alone, though the study lets sunlight do much of it."
    ],
    maturity: "SIMPLIFIED CORRELATION"
  },
  receiver: {
    purpose: "Collect the laser beams that run the mine and its extractor.",
    inputs: ["Mine power", "Beam divergence", "Straight distance to the ridge"],
    assumptions: ["One NASA beaming station is repeated for each beam, with no economy of scale."],
    maturity: "SIMPLIFIED CORRELATION"
  },
  mineSupply: {
    purpose: "Run the excavators, the extractor, and the tanker that is filling.",
    inputs: ["Mine power", "Straight distance to the ridge", "Cable voltage and loss"],
    assumptions: [
      "The cable is designed as the reactor's is, with a converter and its radiator at each end.",
      "A reactor at the mine takes the site's own siting, separation, and converter."
    ],
    maturity: "SIMPLIFIED CORRELATION"
  },
  towers: {
    purpose: "Collect sunlight on the ridge for the plant beside them.",
    inputs: ["Grid demand", "Ridge sunlight", "Longest shadow", "Cell efficiency"],
    assumptions: ["The plant uses the power where it is made, so nothing is beamed except, if asked, the mine's share."],
    maturity: "SIMPLIFIED CORRELATION"
  }
};

/** Assets whose role differs at the Moon Base from the equatorial plant it shares. */
const RIDGE_KNOWLEDGE: Record<string, AssetKnowledge> = {
  station: {
    purpose: "Power the oxygen plant and the crew camp from one system, solar or fission, whichever lands less.",
    inputs: ["Process load", "Camp load", "Sunlit fraction", "Longest shadow"],
    assumptions: [
      "Arrays stand vertically on the ridge and see the Sun directly; at a named ridge the arrays and storage carry the plant and the camp through its hardest year, shadow by shadow.",
      "The whole power system is charged to the plant, the camp's share included."
    ],
    maturity: "SIMPLIFIED CORRELATION"
  },
  habitat: {
    purpose: "Represent the crew camp, whose continuous load the base's power system carries.",
    inputs: ["Camp load", "Regolith cover"],
    assumptions: [
      "Only the camp's electrical load is modelled; its habitats, rovers, and supplies are not in the landed mass.",
      "The default load is NASA CR-2020-220368's six-person base camp, 28 kW around the clock."
    ],
    maturity: "LITERATURE-DERIVED"
  }
};

/** Equatorial assets whose role changes when the plant reduces ilmenite. */
const ILMENITE_KNOWLEDGE: Record<string, AssetKnowledge> = {
  hauler: {
    purpose: "Move mined soil, or a crushable basalt layer and the soil over it, from the trench to the sizing and separation plant, and return its tailings.",
    inputs: ["Soil or basalt-layer throughput", "Overburden on basalt", "Bulk mining energy", "Fleet mass per kg moved"],
    assumptions: [
      "Haul duty is folded into the RASSOR-based mining energy and fleet mass, both per kg of material moved, overburden included.",
      "Availability and spares apply plant-wide in the campaign ledger; route congestion is not modelled."
    ],
    maturity: "LITERATURE-DERIVED"
  },
  separator: {
    purpose: "Size the soil, or crush and grind basalt, and lift the ilmenite out magnetically, so the reactor heats a small, rich feed.",
    inputs: ["Soil or ground basalt", "Ilmenite grade", "Concentrate grade", "Handling energy"],
    assumptions: [
      "Sizing, recovery, energy, and mass are calibrated to Eagle Engineering's 1988 lunar oxygen pilot-plant design.",
      "Screens, drum, crusher, and mill are drawn as one line. The model sizes them as one plant, not machine by machine."
    ],
    maturity: "LITERATURE-DERIVED"
  },
  reactor: {
    purpose: "Reduce the ilmenite with hydrogen near 1,000 °C, condense the water that makes, and split it into oxygen and recycled hydrogen.",
    inputs: ["Concentrate", "Reactor temperature", "Residence time", "Electrical power"],
    assumptions: [
      "Reactor terms are calibrated to Eagle Engineering's 1988 design; conversion follows from temperature and residence time, with the rate pinned to Eagle's design.",
      "The three stacked beds follow Eagle's layout. Vessel, cyclone, and piping sizes in the scene are illustrative."
    ],
    maturity: "LITERATURE-DERIVED"
  },
  tailings: {
    purpose: "Heap what separation rejects and what the reactor has spent. This route leaves loose solids, not a castable melt.",
    inputs: ["Tailings", "Spent solids", "Regolith density"],
    assumptions: [
      "No slag is cast, so no pads or shielding are produced.",
      "Stacking, spreading, or berming the tailings for shielding costs nothing in the model and earns nothing."
    ],
    maturity: "DESIGN ASSUMPTION"
  },
  pad: {
    purpose: "Receive landed infrastructure; this route casts no pad surface.",
    inputs: ["Infrastructure mass", "Lander performance", "Packing efficiency"],
    assumptions: [
      "Mission count uses an ideal rocket-equation payload estimate.",
      "Landing cadence and spares are in the campaign ledger; boil-off during flight, crew, and schedule risk are excluded."
    ],
    maturity: "SIMPLIFIED CORRELATION"
  },
  habitat: {
    purpose: "Represent the outpost; this route makes no cast slag, so its shielding is not produced on site.",
    inputs: ["Landed infrastructure", "Stored oxygen"],
    assumptions: [
      "The simulator sizes bulk overhead shielding, not a complete pressure-vessel structure.",
      "Shielding from tailings would need its own handling model."
    ],
    maturity: "DESIGN ASSUMPTION"
  }
};

function q(value: number, unit: string, sig = 3): string {
  return formatQtyText(value, unit, sig);
}

export function processEdges(result: SimResult, params: SimParams): ProcessEdgeView[] {
  if (result.site === "equatorial" && result.ilmenite !== null) {
    const ilmenite = result.ilmenite;
    const basalt = ilmenite.basaltFedKgPerDay > 0;
    const mined = basalt ? "BASALT LAYER" : "SOIL";
    const feed = basalt ? "BASALT FEED" : "SOIL FEED";
    return [
      {
        from: "excavator",
        to: "hauler",
        shortLabel: mined,
        label: `${mined} · ${q(ilmenite.soilKgPerDay, "kg/day")}`,
        kind: "material"
      },
      {
        from: "hauler",
        to: "separator",
        shortLabel: feed,
        label: `${feed} · ${q(basalt ? ilmenite.basaltFedKgPerDay : ilmenite.soilKgPerDay, "kg/day")}`,
        kind: "material"
      },
      {
        from: "separator",
        to: "reactor",
        shortLabel: "CONCENTRATE",
        label: `CONCENTRATE · ${q(ilmenite.concentrateKgPerDay, "kg/day")}`,
        kind: "material"
      },
      {
        from: "station",
        to: "reactor",
        shortLabel: "GRID POWER",
        label: `GRID POWER · ${q(result.energy.gridPowerW, "W")}`,
        kind: "power"
      },
      {
        from: "reactor",
        to: "tanks",
        shortLabel: "O₂ PRODUCT",
        label: `O₂ PRODUCT · ${q(result.production.o2KgPerDay, "kg/day")}`,
        kind: "material"
      },
      {
        from: "separator",
        to: "tailings",
        shortLabel: "TAILINGS",
        label: `TAILINGS · ${q(ilmenite.tailingsKgPerDay, "kg/day")}`,
        kind: "material"
      },
      {
        from: "reactor",
        to: "tailings",
        shortLabel: "SPENT SOLIDS",
        label: `SPENT SOLIDS · ${q(ilmenite.spentSolidsKgPerDay, "kg/day")}`,
        kind: "material"
      },
      {
        from: "tanks",
        to: "pad",
        shortLabel: "O₂ RESERVE",
        label: `O₂ RESERVE · ${q(params.reserveDays, "days", 2)}`,
        kind: "logistics"
      },
      {
        from: "pad",
        to: "habitat",
        shortLabel: "LANDED INFRA",
        label: `LANDED INFRA · ${q(result.logistics.totalInfraMassKg, "kg")}`,
        kind: "logistics"
      }
    ];
  }
  if (minesSoil(result.site)) {
    const camp: ProcessEdgeView[] =
      result.energy.outpostPowerW > 0
        ? [
            {
              from: "station",
              to: "habitat",
              shortLabel: "CAMP POWER",
              label: `CAMP POWER · ${q(result.energy.outpostPowerW, "W")}`,
              kind: "power"
            }
          ]
        : [];
    return [
      ...camp,
      {
        from: "excavator",
        to: "hauler",
        shortLabel: "REGOLITH",
        label: `REGOLITH · ${q(result.production.regolithKgPerDay, "kg/day")}`,
        kind: "material"
      },
      {
        from: "hauler",
        to: "reactor",
        shortLabel: "REACTOR FEED",
        label: `REACTOR FEED · ${q(result.production.regolithKgPerDay, "kg/day")}`,
        kind: "material"
      },
      {
        from: "station",
        to: "reactor",
        shortLabel: "GRID POWER",
        label: `GRID POWER · ${q(result.energy.gridPowerW, "W")}`,
        kind: "power"
      },
      {
        from: "reactor",
        to: "tanks",
        shortLabel: "O₂ PRODUCT",
        label: `O₂ PRODUCT · ${q(result.production.o2KgPerDay, "kg/day")}`,
        kind: "material"
      },
      {
        from: "reactor",
        to: "castingYard",
        shortLabel: "SLAG",
        label: `SLAG · ${q(result.production.slagKgPerDay, "kg/day")}`,
        kind: "construction"
      },
      {
        from: "castingYard",
        to: "habitat",
        shortLabel: "SHIELD FEED",
        label: `SHIELD FEED · ${q(result.construction.slagPerYearT, "t/yr")}`,
        kind: "construction"
      },
      {
        from: "tanks",
        to: "pad",
        shortLabel: "O₂ RESERVE",
        label: `O₂ RESERVE · ${q(params.reserveDays, "days", 2)}`,
        kind: "logistics"
      },
      {
        from: "pad",
        to: "habitat",
        shortLabel: "LANDED INFRA",
        label: `LANDED INFRA · ${q(result.logistics.totalInfraMassKg, "kg")}`,
        kind: "logistics"
      }
    ];
  }

  const powerSource = result.power.architecture === "solar" ? "towers" : "station";
  // With the Sabatier loop off, propellant mode stores LOX and LH2, not water.
  const propellant = !params.enableSabatier && params.polarProduct === "propellant";
  const productLabel = params.enableSabatier
    ? `O₂ ${q(result.production.o2KgPerDay, "kg/day")} · CH₄ ${q(result.production.ch4KgPerDay, "kg/day")}`
    : propellant
      ? `LOX ${q(result.production.o2KgPerDay, "kg/day")} · LH₂ ${q(result.production.h2KgPerDay, "kg/day")}`
      : `H₂O · ${q(result.production.waterKgPerDay, "kg/day")}`;
  const feed: ProcessEdgeView = {
    from: "excavator",
    to: "tents",
    shortLabel: "ICY FEED",
    label: `ICY FEED · ${q(result.production.regolithKgPerDay, "kg/day")}`,
    kind: "material"
  };
  const haul = result.ridgePlant;
  if (haul !== null) {
    const source = params.minePower === "reactor" ? "mineSupply" : powerSource;
    return [
      feed,
      {
        from: "tents",
        to: "tanker",
        shortLabel: "FROZEN VAPOR",
        label: `FROZEN VAPOR · ${q(result.production.waterKgPerDay, "kg/day")}`,
        kind: "material"
      },
      {
        from: "tanker",
        to: "tanks",
        shortLabel: "WATER HAUL",
        label: `WATER HAUL · ${q(haul.tripsPerDay, "1", 3)} trips/day`,
        kind: "material"
      },
      {
        from: powerSource,
        to: "tanks",
        shortLabel: "RIDGE POWER",
        label: `RIDGE POWER · ${q(haul.ridgePowerW, "W")}`,
        kind: "power"
      },
      {
        from: source,
        to: params.minePower === "beam" ? "receiver" : source === "mineSupply" ? "tents" : "mineSupply",
        shortLabel: "MINE POWER",
        label: `MINE POWER · ${q(haul.minePowerW, "W")}`,
        kind: "power"
      },
      {
        from: "tanks",
        to: "habitat",
        shortLabel: params.enableSabatier ? "O₂ + CH₄" : propellant ? "LOX + LH₂" : "WATER PRODUCT",
        label: productLabel,
        kind: "logistics"
      }
    ];
  }
  const powerKind = result.power.architecture !== "solar" ? "NUCLEAR" : craterCabled(params) ? "CABLE" : "BEAM";
  return [
    feed,
    {
      from: "tents",
      to: "receiver",
      shortLabel: "RECOVERED H₂O",
      label: `RECOVERED H₂O · ${q(result.production.waterKgPerDay, "kg/day")}`,
      kind: "material"
    },
    {
      from: powerSource,
      to: "receiver",
      shortLabel: `${powerKind} POWER`,
      label: `${powerKind} POWER · ${q(result.energy.gridPowerW, "W")}`,
      kind: "power"
    },
    {
      from: "receiver",
      to: "tanks",
      shortLabel: params.enableSabatier ? "O₂ + CH₄" : propellant ? "LOX + LH₂" : "WATER PRODUCT",
      label: productLabel,
      kind: "material"
    },
    {
      from: "tanks",
      to: "habitat",
      shortLabel: "OUTPOST RESERVE",
      label: `OUTPOST RESERVE · ${q(params.reserveDays, "days", 2)}`,
      kind: "logistics"
    }
  ];
}

export function assetKnowledge(site: SimParams["site"], assetKey: string, reducesIlmenite = false, ridgePlant = false, craterCable = false): AssetKnowledge | null {
  if (site === "equatorial" && reducesIlmenite && ILMENITE_KNOWLEDGE[assetKey] !== undefined) return ILMENITE_KNOWLEDGE[assetKey];
  if (site === "ridge" && RIDGE_KNOWLEDGE[assetKey] !== undefined) return RIDGE_KNOWLEDGE[assetKey];
  if (ridgePlant && RIDGE_PLANT_KNOWLEDGE[assetKey] !== undefined) return RIDGE_PLANT_KNOWLEDGE[assetKey];
  if (craterCable && CRATER_CABLE_KNOWLEDGE[assetKey] !== undefined) return CRATER_CABLE_KNOWLEDGE[assetKey];
  return KNOWLEDGE[minesSoil(site) ? "equatorial" : "polar"][assetKey] ?? null;
}

export function flowsForAsset(
  result: SimResult,
  params: SimParams,
  assetKey: string
): { incoming: ProcessEdgeView[]; outgoing: ProcessEdgeView[] } {
  const edges = processEdges(result, params);
  return {
    incoming: edges.filter((edge) => edge.to === assetKey),
    outgoing: edges.filter((edge) => edge.from === assetKey)
  };
}

export function connectedAssets(result: SimResult, params: SimParams, assetKey: string): string[] {
  const connected = new Set<string>();
  for (const edge of processEdges(result, params)) {
    if (edge.from === assetKey) {
      connected.add(edge.to);
    } else if (edge.to === assetKey) {
      connected.add(edge.from);
    }
  }
  return [...connected];
}
