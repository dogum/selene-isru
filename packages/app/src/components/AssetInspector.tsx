import { craterCabled } from "@selene-isru/engine";
import type { SimParams, SimResult } from "@selene-isru/engine";
import { useEffect } from "react";
import { assetKnowledge, flowsForAsset } from "../analysis/process";
import { paramsForGroup, readsIlmeniteFeed } from "../controls/manifest";
import { formatInputValue, formatQtyText } from "../lib/format";
import { soilName } from "../lib/soil";
import { useStore } from "../state/store";
import { ParamRow } from "./ParamRow";

interface MetricValue {
  label: string;
  value: string;
}

interface AssetConfig {
  id: string;
  title: string;
  group: string;
  module: string;
  controlLabels: Record<string, string>;
  note: string;
  metrics: (result: SimResult, params: SimParams) => MetricValue[];
}

/** Equatorial assets whose controls and readings change when the plant reduces ilmenite. */
const ILMENITE_CONFIG: Record<string, AssetConfig> = {
  hauler: {
    id: "HV-01",
    title: "SOIL HAULER",
    group: "excavation",
    module: "excavation",
    controlLabels: {
      eMining: "Mining energy",
      haulDistanceM: "Haul distance",
      excavatorMassKg: "Mass per excavator"
    },
    note: "The hauler shuttles between trench and plant with a throughput-scaled load. Every fleet scales with the soil it moves, and an ilmenite plant moves hundreds of kilograms of soil per kilogram of oxygen. A basalt mine also strips the soil lying over the basalt.",
    metrics: (r, p) => [
      { label: p.ilmFeed === "basalt" ? "Basalt layer mined" : "Soil moved", value: formatQtyText(r.ilmenite?.soilKgPerDay ?? 0, "kg/day") },
      ...(p.ilmFeed === "basalt" ? [{ label: "Overburden stripped", value: formatQtyText(r.excavation.overburdenKgPerDay, "kg/day") }] : []),
      { label: p.ilmFeed === "basalt" ? "Layer per kg O₂" : "Soil per kg O₂", value: formatQtyText(r.ilmenite?.soilPerKgO2 ?? 0, "kg/kg") },
      { label: "Excavators", value: `${r.excavation.excavatorCount} × ${formatQtyText(r.excavation.excavatorKgPerDay, "kg/day")}` },
      ...drivingRows(r),
      { label: "Fleet mass", value: formatQtyText(r.excavation.fleetMassKg, "kg") },
      { label: "Mining energy", value: formatQtyText((r.ilmenite?.secMining_JPerKg ?? 0) / 3.6e6, "kWh/kg") }
    ]
  },
  separator: {
    id: "ILM-01",
    title: "ILMENITE SEPARATION",
    group: "ilmenite",
    module: "ilmenite",
    controlLabels: {
      fIlmenite: "Ilmenite in soil",
      fIlmBasalt: "Ilmenite in basalt",
      ilmConcentrateGrade: "Concentrate grade"
    },
    note: "The hopper takes each hauler load, the belt lifts it to the screens, and the magnetic drum pulls out the concentrate. The crusher and mill appear for a basalt feed. How full each conveyor runs follows its flow.",
    metrics: (r) => {
      const ilmenite = r.ilmenite;
      if (ilmenite === null) return [];
      return [
        ...(ilmenite.basaltFedKgPerDay > 0 ? [{ label: "Basalt ground", value: formatQtyText(ilmenite.basaltFedKgPerDay, "kg/day") }] : []),
        { label: "Sized feed", value: formatQtyText(ilmenite.sizedSoilKgPerDay, "kg/day") },
        { label: "Concentrate made", value: formatQtyText(ilmenite.concentrateKgPerDay, "kg/day") },
        { label: "Concentrate grade", value: formatQtyText(ilmenite.concentrateGrade, "kg/kg", 3) },
        { label: "Tailings", value: formatQtyText(ilmenite.tailingsKgPerDay, "kg/day") },
        { label: "Separation power", value: formatQtyText((ilmenite.secBeneficiation_JPerKg * r.production.targetKgPerDay) / 86_400, "W") },
        { label: "Plant mass", value: formatQtyText(ilmenite.beneficiationMassKg, "kg") }
      ];
    }
  },
  reactor: {
    id: "ILM-02",
    title: "HYDROGEN REDUCTION",
    group: "ilmenite",
    module: "ilmenite",
    controlLabels: {
      tIlmResidenceH: "Residence time",
      TIlmReactor: "Reactor temperature",
      etaIlmHeatRecovery: "Feed heat recovered"
    },
    note: "The bed's sight ports glow with its temperature, the deck gauge reads the share of ilmenite reduced, and electrolyzer stacks appear as the water flow grows. Lamps follow the reactor heater power.",
    metrics: (r) => {
      const ilmenite = r.ilmenite;
      if (ilmenite === null) return [];
      const kgPerS = r.production.targetKgPerDay / 86_400;
      return [
        { label: "O₂ output", value: formatQtyText(r.production.o2KgPerDay, "kg/day") },
        { label: "Concentrate fed", value: formatQtyText(ilmenite.concentrateKgPerDay, "kg/day") },
        { label: "Ilmenite reduced", value: formatQtyText(ilmenite.conversion, "", 3) },
        { label: "Bed hold-up", value: formatQtyText(ilmenite.bedHoldupKg, "kg") },
        { label: "Reactor heater", value: formatQtyText((ilmenite.secSensible_JPerKg + ilmenite.secReaction_JPerKg + ilmenite.secReactorLoss_JPerKg) * kgPerS, "W") },
        { label: "Water split", value: formatQtyText(ilmenite.waterKgPerDay, "kg/day") },
        { label: "Water electrolysis", value: formatQtyText(ilmenite.secWaterElectrolysis_JPerKg * kgPerS, "W") },
        { label: "Hydrogen returned", value: formatQtyText(ilmenite.hydrogenRecycleKgPerDay, "kg/day") }
      ];
    }
  },
  tailings: {
    id: "TY-01",
    title: "TAILINGS YARD",
    group: "construction",
    module: "construction",
    controlLabels: {},
    note: "The heap holds one day's tailings at the soil's density, until the yard runs out of room. Ilmenite reduction leaves loose solids rather than a melt, so nothing is cast on this route.",
    metrics: (r) => [
      { label: "Tailings", value: formatQtyText(r.ilmenite?.tailingsKgPerDay ?? 0, "kg/day") },
      { label: "Spent solids", value: formatQtyText(r.ilmenite?.spentSolidsKgPerDay ?? 0, "kg/day") },
      { label: "Iron in spent solids", value: formatQtyText(r.ilmenite?.ironKgPerDay ?? 0, "kg/day") },
      { label: "Iron put to use", value: formatQtyText(r.metal.usedKgPerYear, "kg/yr") },
      { label: "Slag feed", value: formatQtyText(r.production.slagKgPerDay, "kg/day") }
    ]
  },
  pad: {
    id: "LP-01",
    title: "LANDING SYSTEM",
    group: "logistics",
    module: "logistics",
    controlLabels: {
      IspLander: "Lander specific impulse",
      MdryLander: "Lander dry mass"
    },
    note: "Mission markers scale with logistics and the lander runs its arrival/departure cycle. No slag is cast on this route, so the pad tiles stand for an uncast landing area.",
    metrics: (r) => [
      { label: "Missions", value: formatQtyText(r.logistics.nMissions, "msn", 0) },
      { label: "Payload per mission", value: formatQtyText(r.logistics.payloadPerMissionKg, "kg") },
      { label: "Landed infra", value: formatQtyText(r.logistics.totalInfraMassKg, "kg") }
    ]
  },
  habitat: {
    id: "HAB-01",
    title: "SURFACE HABITAT",
    group: "construction",
    module: "construction",
    controlLabels: {},
    note: "No slag is cast on this route, so the habitat's shielding is not made on site; the roof sections show the designed depth only.",
    metrics: (r) => [
      { label: "Slag for shielding", value: formatQtyText(r.construction.slagPerYearT, "t/yr") },
      { label: "Tailings + spent solids", value: formatQtyText((r.ilmenite?.tailingsKgPerDay ?? 0) + (r.ilmenite?.spentSolidsKgPerDay ?? 0), "kg/day") },
      { label: "Landed infra", value: formatQtyText(r.logistics.totalInfraMassKg, "kg") }
    ]
  }
};

/** The Moon Base runs the equatorial plant; its habitat is the camp the power system also carries. */
function siteConfig(site: SimParams["site"], ridgePlant: boolean, craterCable: boolean): Record<string, AssetConfig> {
  return site === "polar" ? { ...POLAR_CONFIG, ...(ridgePlant ? RIDGE_PLANT_CONFIG : craterCable ? CRATER_CABLE_CONFIG : {}) } : site === "ridge" ? { ...EQUATORIAL_CONFIG, ...RIDGE_CONFIG } : EQUATORIAL_CONFIG;
}

/** Every asset the scene shows, by key; the ilmenite plant has a tailings yard where the casting yard would be. */
function siteConfigs(site: SimParams["site"], ridgePlant: boolean, ilmenite: boolean, craterCable: boolean): Record<string, AssetConfig> {
  const base = siteConfig(site, ridgePlant, craterCable);
  if (!ilmenite) return base;
  const { castingYard: _none, ...plant } = base;
  return { ...plant, ...ILMENITE_CONFIG };
}

const RIDGE_CONFIG: Record<string, AssetConfig> = {
  habitat: {
    id: "CAMP-01",
    title: "BASE CAMP",
    group: "power",
    module: "power",
    controlLabels: {
      outpostLoadKw: "Camp load"
    },
    note: "The camp's modules appear as its load grows. Only the load is modelled: the habitats themselves are not in the landed mass, and the energy per kilogram of oxygen leaves the camp out.",
    metrics: (r) => [
      { label: "Camp load", value: formatQtyText(r.energy.outpostPowerW, "W") },
      { label: "Share of base power", value: formatQtyText((r.energy.outpostPowerW / Math.max(1, r.energy.gridPowerW)) * 100, "%") },
      { label: "Base power system", value: formatQtyText(r.power.architecture === "nuclear" ? r.power.nuclearMassKg : r.power.solarMassKg, "kg") },
      { label: "Slag for shielding", value: formatQtyText(r.construction.slagPerYearT, "t/yr") }
    ]
  }
};

/** What driving takes of the fleet's energy, and how far its wheels throw dust. */
function drivingRows(r: SimResult): Array<{ label: string; value: string }> {
  return [
    { label: "Driving", value: `${Math.round((100 * r.excavation.driveJPerKg) / r.excavation.miningJPerKg)}% of mining energy` },
    { label: "Wheel dust lands within", value: formatQtyText(r.excavation.wheelDustReachM, "m") }
  ];
}

function landingZoneMetrics(r: SimResult): Array<{ label: string; value: string }> {
  const pads = r.sitePrep.landingPads === 0 ? [] : [
    { label: "Reusable pads", value: `${r.sitePrep.landingPads} × ${formatQtyText(r.sitePrep.padAreaM2, "m²")}` },
    { label: "Built in", value: formatQtyText(r.sitePrep.padDays, "days") }
  ];
  if (r.sitePrep.landingZones === 0) return pads;
  return [
    ...pads,
    { label: "Prepared zones", value: `${r.sitePrep.landingZones} × ${formatQtyText(r.sitePrep.landingZoneDiameterM, "m")}` },
    { label: "Ejecta stopped below", value: `${r.sitePrep.ejectaAngleDeg.toFixed(1)}°` }
  ];
}

function habitatCoverMetrics(r: SimResult, p: SimParams): Array<{ label: string; value: string }> {
  if (r.sitePrep.habitatCoverKg === 0) return [];
  return [
    { label: "Raw regolith cover", value: `${formatQtyText(p.tHabitatCoverM, "m")} · ${formatQtyText(r.sitePrep.habitatCoverKg, "kg")}` },
    { label: "Crew's cosmic ray dose", value: `${formatQtyText(r.dose.crewMSvPerYear, "mSv/yr")}` }
  ];
}

const EQUATORIAL_CONFIG: Record<string, AssetConfig> = {
  excavator: {
    id: "EX-01",
    title: "EXCAVATION ROVER",
    group: "excavation",
    module: "excavation",
    controlLabels: {
      zDepth: "Cut depth",
      wBlade: "Blade width",
      vCut: "Cut speed",
      etaDrive: "Drive efficiency"
    },
    note: "Closed-loop traverse speed, articulated boom, bucket stroke, wheel contact, and dust cadence respond to excavation throughput.",
    metrics: (r) => [
      { label: "Regolith feed", value: formatQtyText(r.production.regolithKgPerDay, "kg/day") },
      { label: "Cutting force", value: formatQtyText(r.excavation.cuttingForceN, "N") },
      { label: "Mechanical power", value: formatQtyText(r.excavation.mechPowerW, "W") },
      { label: "Excavators", value: `${r.excavation.excavatorCount} × ${formatQtyText(r.excavation.excavatorKgPerDay, "kg/day")}` },
      ...drivingRows(r),
      { label: "Fleet mass", value: formatQtyText(r.excavation.fleetMassKg, "kg") }
    ]
  },
  hauler: {
    id: "HV-01",
    title: "REGOLITH HAULER",
    group: "excavation",
    module: "excavation",
    controlLabels: {
      eMining: "Mining energy",
      haulDistanceM: "Haul distance",
      vCut: "Excavation speed",
      etaDrive: "Drive efficiency"
    },
    note: "The hauler shuttles between trench and reactor, carries a throughput-scaled load, and raises its dump bed at the process handoff.",
    metrics: (r) => [
      { label: "Regolith moved", value: formatQtyText(r.excavation.soilMovedKgPerDay, "kg/day") },
      { label: "Excavators", value: `${r.excavation.excavatorCount} × ${formatQtyText(r.excavation.excavatorKgPerDay, "kg/day")}` },
      ...drivingRows(r),
      { label: "Fleet mass", value: formatQtyText(r.excavation.fleetMassKg, "kg") },
      { label: "Grid demand", value: formatQtyText(r.energy.gridPowerW, "W") },
      { label: "Product target", value: formatQtyText(r.production.targetKgPerDay, "kg/day") }
    ]
  },
  reactor: {
    id: "MRE-01",
    title: "MOLTEN REGOLITH ELECTROLYSIS",
    group: "electrolysis",
    module: "electrolysis",
    controlLabels: {
      Vcell: "Cell voltage",
      etaCurrent: "Current efficiency",
      Tmelt: "Melt temperature",
      mreReactorKgPerDay: "Largest reactor",
      mreShellLossKw: "Reactor heat loss",
      jOperating: "Anode current density",
      mreActivationOverpotentialV: "Activation overpotential",
      mreAreaSpecificResistanceOhmM2: "Area-specific resistance"
    },
    note: "Feed gate, tap valve, gauge, thermal band, and beacon respond to the current state. Voltage headroom now resolves reversible, activation, ohmic, and concentration terms, while remaining a lumped conceptual reactor model. The scene draws one reactor; the plant lands as many as listed here.",
    metrics: (r) => [
      { label: "O₂ output", value: formatQtyText(r.production.o2KgPerDay, "kg/day") },
      { label: "Reactors", value: `${r.electrolysis.reactorCount} × ${formatQtyText(r.electrolysis.reactorKgPerDay, "kg/day")}` },
      { label: "Soil", value: soilName(r.electrolysis.soil) },
      { label: "Cell voltage", value: formatQtyText(r.electrolysis.cellVoltageV, "V") },
      { label: "Reactor heat loss", value: formatQtyText(r.electrolysis.shellLossW, "W") },
      { label: "Total cell current", value: `${(r.electrolysis.currentA / 1_000).toFixed(1)} kA` },
      { label: "Reaction energy", value: formatQtyText(r.electrolysis.secElec_JPerKg / 3.6e6, "kWh/kg") },
      { label: "Effective O₂ yield", value: formatQtyText(r.electrolysis.xO2Effective, "kg/kg", 3) },
      { label: "Current efficiency", value: `${(r.electrolysis.currentEfficiency * 100).toFixed(1)}%` },
      { label: "Voltage margin", value: formatQtyText(r.electrolysis.voltageMarginV, "V", 4) },
      { label: "Electrode area", value: formatQtyText(r.electrolysis.electrodeAreaM2, "m²", 4) }
    ]
  },
  castingYard: {
    id: "CY-01",
    title: "SLAG CASTING YARD",
    group: "construction",
    module: "construction",
    controlLabels: {
      rhoSlag: "Slag density",
      castDeltaT: "Casting temperature drop",
      dPad: "Pad diameter",
      tPad: "Pad thickness"
    },
    note: "The pour arm cycles over the mold conveyor while the brick field grows and its leading castings cool from orange to gray.",
    metrics: (r) => [
      { label: "Slag feed", value: formatQtyText(r.production.slagKgPerDay, "kg/day") },
      { label: "Cast output", value: formatQtyText(r.construction.slagPerYearT, "t/yr") },
      { label: "Metal in the melt", value: formatQtyText(r.metal.madeKgPerDay, "kg/day") },
      { label: "Metal put to use", value: formatQtyText(r.metal.usedKgPerYear, "kg/yr") },
      { label: "Pads per year", value: formatQtyText(r.construction.padsPerYear, "pads/yr", 2) },
      { label: "Safe cooling ΔT", value: formatQtyText(r.construction.maxSafeCoolingDeltaK, "K") }
    ]
  },
  tanks: {
    id: "CR-01",
    title: "CRYOGENIC STORAGE FARM",
    group: "cryo",
    module: "cryo",
    controlLabels: {
      reserveDays: "Reserve duration",
      Nmli: "MLI layers",
      Ttank: "Tank temperature",
      secLiquefaction: "Liquefaction SEC"
    },
    note: "Each mission product or feed stream receives its own reserve inventory, volume, conditioning duty, heat leak, and loss calculation. The selected heat-control mode shares capacity across those inventories.",
    metrics: (r, p) => [
      { label: "Residual loss", value: formatQtyText(r.cryo.boiloffKgPerDay, "kg/day") },
      { label: "Unmitigated equiv.", value: formatQtyText(r.cryo.unmitigatedBoiloffKgPerDay, "kg/day") },
      { label: "Cryocooler", value: formatQtyText(r.cryo.cryocoolerPowerW, "W") },
      { label: "Independent streams", value: String(r.cryo.inventories.length) },
      { label: "Reserve volume", value: formatQtyText(r.cryo.totalReserveVolumeM3, "m³", 4) },
      { label: `${r.cryo.stream} reserve`, value: formatQtyText(p.reserveDays, "days", 1) }
    ]
  },
  station: {
    id: "PW-01",
    title: "HYBRID POWER HUB",
    group: "power",
    module: "power",
    controlLabels: {
      thetaSun: "Solar incidence",
      etaCell: "Cell efficiency",
      SEreactants: "Fuel cell tank specific energy",
      kReactorKgPerKwt: "Reactor mass per kWt",
      kRadiatorPanelKgPerM2: "Radiator panel mass per m²"
    },
    note: "The selected solar or nuclear branch shares a switchgear deck; trackers follow the lunar cycle and radiator span follows rejected heat.",
    metrics: (r) => [
      { label: "Architecture", value: r.power.architecture.toUpperCase() },
      { label: "Grid power", value: formatQtyText(r.energy.gridPowerW, "W") },
      { label: "Solar array", value: formatQtyText(r.power.solarArrayM2, "m²") },
      { label: "Light lost to dust", value: `${(100 * (1 - r.power.arrayDustTransmittance)).toFixed(1)}%` },
      { label: "Radiator", value: `${formatQtyText(r.power.radiatorM2, "m²")} · ${formatQtyText(r.power.radiatorMassKg, "kg")}` }
    ]
  },
  pad: {
    id: "LP-01",
    title: "LANDING SYSTEM",
    group: "logistics",
    module: "logistics",
    controlLabels: {
      IspLander: "Lander specific impulse",
      MdryLander: "Lander dry mass",
      dPad: "Pad diameter",
      tPad: "Pad thickness"
    },
    note: "Pad tiles and mission markers scale with construction and logistics; the lander runs a restrained arrival/departure cycle with ramp and plume state.",
    metrics: (r) => [
      { label: "Missions", value: formatQtyText(r.logistics.nMissions, "msn", 0) },
      { label: "Payload per mission", value: formatQtyText(r.logistics.payloadPerMissionKg, "kg") },
      { label: "Pads per year", value: formatQtyText(r.construction.padsPerYear, "pads/yr", 2) },
      { label: "Joint utilization", value: `${(r.construction.padJointUtilization * 100).toFixed(1)}%` },
      ...landingZoneMetrics(r)
    ]
  },
  habitat: {
    id: "HAB-01",
    title: "SHIELDED SURFACE HABITAT",
    group: "construction",
    module: "construction",
    controlLabels: {
      shieldDesignM: "Designed shielding",
      areaHabRoof: "Habitat roof area",
      Pinternal: "Internal pressure",
      rhoSlag: "Shield material density"
    },
    note: "Visible roof sections quantize the selected shielding depth while the airlock, pressure shell, radiator, and lit windows expose human scale and function.",
    metrics: (r, p) => [
      { label: "Shield design", value: formatQtyText(r.construction.shieldDesignM, "m", 2) },
      { label: "Full-balance shield", value: formatQtyText(r.construction.shieldFullBalanceM, "m", 2) },
      { label: "Time to shield", value: formatQtyText(r.construction.daysToShieldHabitat, "days") },
      { label: "Roof area", value: formatQtyText(p.areaHabRoof, "m²") },
      ...habitatCoverMetrics(r, p)
    ]
  }
};

const POLAR_CONFIG: Record<string, AssetConfig> = {
  excavator: {
    id: "PX-01",
    title: "POLAR ICE EXCAVATOR",
    group: "excavation",
    module: "excavation",
    controlLabels: {
      zIceCover: "Dry soil over the ice",
      zIceMined: "Icy layer mined",
      eMining: "Mining energy",
      haulDistanceM: "Haul distance",
      zDepth: "Cut depth"
    },
    note: "The pit mine strips dry overburden before it reaches icy regolith, so the fleet moves both. Tracked ground contact, articulated cutter depth, auger speed, route cadence, and dust respond to the excavation load instead of looping as decoration.",
    metrics: (r) => [
      { label: "Icy feed", value: formatQtyText(r.production.regolithKgPerDay, "kg/day") },
      { label: "Overburden stripped", value: formatQtyText(r.excavation.overburdenKgPerDay, "kg/day") },
      { label: "Excavators", value: `${r.excavation.excavatorCount} × ${formatQtyText(r.excavation.excavatorKgPerDay, "kg/day")}` },
      ...drivingRows(r),
      { label: "Fleet mass", value: formatQtyText(r.excavation.fleetMassKg, "kg") },
      { label: "Cutting force", value: formatQtyText(r.excavation.cuttingForceN, "N") }
    ]
  },
  tents: {
    id: "SUB-01",
    title: "SUBLIMATION FIELD CAMP",
    group: "thermal",
    module: "thermal",
    controlLabels: {
      chiIce: "Feedstock ice fraction",
      Tpsr: "PSR temperature",
      Tsub: "Sublimation temperature",
      etaSubHeater: "Heater efficiency",
      kIceExtractorMass: "Extractor mass factor",
      rPore: "Regolith pore radius"
    },
    note: "The model charges the mass and heat of a continuous auger dryer from a NASA polar water study. Here three sealed extraction tents stand in for it, feeding a shared condenser manifold; vent activity and cold-blue status lighting follow the calculated sublimation energy demand.",
    metrics: (r, p) => [
      { label: "Sublimation SEC", value: formatQtyText((r.thermal.secSub_JPerKg ?? 0) / 3.6e6, "kWh/kg") },
      { label: "Extractor mass", value: formatQtyText(r.thermal.extractorMassKg, "kg") },
      { label: "Ice fraction", value: `${(p.chiIce * 100).toFixed(2)}%` },
      { label: "Conductivity", value: formatQtyText(r.thermal.conductivity_WPerMK, "W/(m·K)") },
      { label: "Knudsen diffusion", value: formatQtyText(r.thermal.knudsenD_M2PerS, "m²/s") }
    ]
  },
  receiver: {
    id: "BR-01",
    title: "BEAM RECEIVER + SABATIER PLANT",
    group: "sabatier",
    module: "sabatier",
    controlLabels: {
      Vel: "Electrolyzer voltage",
      etaFaradayEl: "Faradaic efficiency",
      fConversion: "Sabatier conversion",
      Tsabatier: "Reactor temperature",
      kSabatierMass: "Sabatier block mass"
    },
    note: "The beam and receiver are active only when the mass-selected architecture is solar; nuclear cases no longer imply a hypothetical beamed-power supply.",
    metrics: (r) => [
      { label: "Beamed floor power", value: r.power.beamedFloorPowerW === null ? "INACTIVE · NUCLEAR" : formatQtyText(r.power.beamedFloorPowerW, "W") },
      { label: "Delivery margin", value: r.power.beamDeliveryMarginW === null ? "—" : formatQtyText(r.power.beamDeliveryMarginW, "W") },
      { label: "CH₄ output", value: formatQtyText(r.production.ch4KgPerDay, "kg/day") },
      { label: "Unreacted H₂", value: formatQtyText(r.production.h2KgPerDay, "kg/day") },
      { label: "CO₂ import", value: formatQtyText(r.production.co2ImportedKgPerDay, "kg/day") },
      { label: "Water recycle", value: formatQtyText(r.production.waterRecycleKgPerDay, "kg/day") }
    ]
  },
  tanks: {
    id: "PCR-01",
    title: "POLAR CRYOGENIC FARM",
    group: "cryo",
    module: "cryo",
    controlLabels: {
      reserveDays: "Reserve duration",
      Nmli: "MLI layers",
      Ttank: "Tank temperature",
      secLiquefaction: "Liquefaction SEC"
    },
    note: "Water, oxygen, residual hydrogen, methane, and imported carbon dioxide receive independent reserve inventories when the Sabatier chain is active.",
    metrics: (r, p) => [
      { label: "Residual loss", value: formatQtyText(r.cryo.boiloffKgPerDay, "kg/day") },
      { label: "Unmitigated equiv.", value: formatQtyText(r.cryo.unmitigatedBoiloffKgPerDay, "kg/day") },
      { label: "Cryocooler", value: formatQtyText(r.cryo.cryocoolerPowerW, "W") },
      { label: "Independent streams", value: String(r.cryo.inventories.length) },
      { label: "Reserve volume", value: formatQtyText(r.cryo.totalReserveVolumeM3, "m³", 4) },
      { label: `${r.cryo.stream} reserve`, value: formatQtyText(p.reserveDays, "days", 1) }
    ]
  },
  towers: {
    id: "PT-01",
    title: "RIM POWER TOWERS",
    group: "power",
    module: "power",
    controlLabels: {
      thetaSun: "Solar incidence",
      etaCell: "Cell efficiency",
      thetaDivBeam: "Beam divergence",
      rReceiver: "Receiver radius",
      kLaserKgPerKw: "Laser mass per kW",
      IbeamReceiver: "Receiver intensity limit"
    },
    note: "Three terrain-grounded lattice towers track the lunar cycle and feed a narrower, readable power column to the crater-floor receiver.",
    metrics: (r) => [
      { label: "Grid power", value: formatQtyText(r.energy.gridPowerW, "W") },
      { label: "Solar array", value: formatQtyText(r.power.solarArrayM2, "m²") },
      { label: "Light lost to dust", value: `${(100 * (1 - r.power.arrayDustTransmittance)).toFixed(1)}%` },
      { label: "Beamed floor", value: r.power.beamedFloorPowerW === null ? "INACTIVE · NUCLEAR" : formatQtyText(r.power.beamedFloorPowerW, "W") },
      { label: "Laser beams needed", value: r.power.beamLinks.toLocaleString("en-US") },
      { label: "Lasers + receivers", value: formatQtyText(r.power.beamHardwareKg, "kg") },
      { label: "Architecture", value: r.power.architecture.toUpperCase() }
    ]
  },
  station: {
    id: "PN-01",
    title: "POLAR NUCLEAR STATION",
    group: "power",
    module: "power",
    controlLabels: {
      Tsource: "Hot-side temperature",
      Tsink: "Sink temperature",
      epsRecuperator: "Recuperator effectiveness",
      kReactorKgPerKwt: "Reactor mass per kWt",
      kRadiatorPanelKgPerM2: "Radiator panel mass per m²",
      epsRad: "Radiator emissivity",
      dSeparationKm: "Separation from the outpost"
    },
    note: "The rim reactor appears for the nuclear architecture; its radiator span scales with rejected heat and its switchgear lighting follows grid demand.",
    metrics: (r) => [
      { label: "Architecture", value: r.power.architecture.toUpperCase() },
      { label: "Grid power", value: formatQtyText(r.energy.gridPowerW, "W") },
      { label: "Reactor heat", value: formatQtyText(r.power.fissionThermalW, "W") },
      { label: "Nuclear mass", value: formatQtyText(r.power.nuclearMassKg, "kg") },
      { label: "Radiator", value: `${formatQtyText(r.power.radiatorM2, "m²")} · ${formatQtyText(r.power.radiatorMassKg, "kg")}` },
      { label: "Shield · cable", value: `${formatQtyText(r.power.shieldMassKg, "kg")} · ${formatQtyText(r.power.cableMassKg, "kg")}` }
    ]
  },
  habitat: {
    id: "PHAB-01",
    title: "POLAR SURFACE HABITAT",
    group: "construction",
    module: "construction",
    // The pole makes no slag, so the slag-shielding inputs (hidden from the
    // rail here) have nothing to act on.
    controlLabels: {},
    note: "The pressure shell, airlock, radiator, human-scale windows, and shielding sections provide a readable occupied anchor on the crater floor. The pole makes no slag, so its shielding is not produced on site.",
    metrics: (r, p) => [
      { label: "Slag for shielding", value: formatQtyText(r.construction.slagPerYearT, "t/yr") },
      { label: "Landed infra", value: formatQtyText(r.logistics.totalInfraMassKg, "kg") },
      { label: "Product reserve", value: formatQtyText(p.reserveDays, "days", 2) },
      ...habitatCoverMetrics(r, p),
      ...landingZoneMetrics(r)
    ]
  }
};

/** Equipment that differs when the polar plant stands on the ridge and tankers bring its water. */
const RIDGE_PLANT_CONFIG: Record<string, AssetConfig> = {
  tents: {
    ...POLAR_CONFIG.tents!,
    note: "The extractor heats the icy feed at the mine, and its vapor freezes inside a tanker parked beside it. Nothing else runs down here but the excavators."
  },
  tanker: {
    id: "WT-01",
    title: "WATER TANKER",
    group: "transport",
    module: "transport",
    controlLabels: {
      tankerWaterKg: "Water per trip",
      dTankerRouteKm: "Route, one way",
      hTankerClimbM: "Climb",
      vTankerMps: "Driving speed",
      tTankerRechargeH: "Recharge stop"
    },
    note: "One tanker is always filling while the rest drive or recharge. The scene shows up to four, shortens their stops, and squeezes the route into one crater wall; the numbers here are the model's.",
    metrics: (r) => r.ridgePlant === null ? [] : [
      { label: "Fleet", value: `${r.ridgePlant.tankerCount} × ${formatQtyText(r.ridgePlant.tankerMassKg, "kg")} empty` },
      { label: "Battery, each", value: formatQtyText(r.ridgePlant.tankerBatteryKg, "kg") },
      { label: "Trips", value: `${formatQtyText(r.ridgePlant.tripsPerDay, "1", 3)} a day` },
      { label: "Drive, one way", value: formatQtyText(r.ridgePlant.driveHours, "h") },
      { label: "Energy per trip", value: formatQtyText(r.ridgePlant.roundTripWh / 1000, "kWh") },
      { label: "Fleet power", value: formatQtyText(r.ridgePlant.haulPowerW, "W") },
      { label: "Of it, thawing", value: formatQtyText(r.ridgePlant.thawPowerW, "W") }
    ]
  },
  mineSupply: {
    id: "MS-01",
    title: "MINE POWER SUPPLY",
    group: "transport",
    module: "transport",
    controlLabels: { dMineLinkKm: "Distance to the ridge", kPmadKgPerKw: "Converter mass per kW" },
    note: "Only the excavators, the extractor, and the tanker being filled draw power in the crater. A cable from the ridge or a small reactor supplies them.",
    metrics: mineSupplyMetrics
  },
  receiver: {
    id: "BR-01",
    title: "MINE BEAM RECEIVER",
    group: "transport",
    module: "transport",
    controlLabels: { dMineLinkKm: "Distance to the ridge" },
    note: "Laser beams from the ridge run the mine. NASA's beaming station sends one 3 kW beam, so the mine needs many.",
    metrics: mineSupplyMetrics
  },
  tanks: {
    ...POLAR_CONFIG.tanks!,
    title: "RIDGE PLANT + CRYOGENIC FARM",
    note: "Tankers pump thawed water out here, on the sunlit ridge. Electrolysis and liquefaction, if the plant runs them, happen beside these tanks."
  },
  towers: {
    ...POLAR_CONFIG.towers!,
    title: "RIDGE SOLAR TOWERS",
    controlLabels: { thetaSun: "Solar incidence", etaCell: "Cell efficiency", polarIlluminationFraction: "Sunlit share of the time", polarLongestShadowHours: "Longest shadow" },
    note: "The plant stands beside its arrays, so its power is used where it is made instead of being beamed to the crater floor.",
    metrics: (r) => [
      { label: "Ridge load", value: formatQtyText(r.ridgePlant?.busPowerW ?? r.energy.gridPowerW, "W") },
      { label: "Solar array", value: formatQtyText(r.power.solarArrayM2, "m²") },
      { label: "Light lost to dust", value: `${(100 * (1 - r.power.arrayDustTransmittance)).toFixed(1)}%` },
      { label: "Solar option", value: formatQtyText(r.power.solarMassKg, "kg") },
      { label: "Architecture", value: r.power.architecture.toUpperCase() }
    ]
  }
};

/** Assets that change when the crater plant's solar power comes down a cable. */
const CRATER_CABLE_CONFIG: Record<string, AssetConfig> = {
  receiver: {
    ...POLAR_CONFIG.receiver!,
    id: "SS-01",
    title: "SUBSTATION + SABATIER PLANT",
    note: "The cable from the rim ends here in a converter and its radiator. A reactor's power arrives here too, when that is the lighter choice.",
    metrics: (r, p) => POLAR_CONFIG.receiver!.metrics(r, p).filter(({ label }) => label !== "Beamed floor power" && label !== "Delivery margin")
  },
  towers: {
    ...POLAR_CONFIG.towers!,
    controlLabels: { thetaSun: "Solar incidence", etaCell: "Cell efficiency", polarIlluminationFraction: "Sunlit share of the time", polarLongestShadowHours: "Longest shadow" },
    note: "Three towers on the rim, with the energy store beside them, send a steady load down one cable to the crater floor.",
    metrics: (r, p) => [
      { label: "Grid power", value: formatQtyText(r.energy.gridPowerW, "W") },
      { label: "Solar array", value: formatQtyText(r.power.solarArrayM2, "m²") },
      { label: "Light lost to dust", value: `${(100 * (1 - r.power.arrayDustTransmittance)).toFixed(1)}%` },
      { label: "Cable to the floor", value: `${formatQtyText(p.dCraterCableKm, "km")} · ${formatQtyText(r.power.craterCableKg, "kg")}` },
      { label: "Lost on the way", value: formatQtyText(r.power.craterCableLossW, "W") },
      { label: "Solar option", value: formatQtyText(r.power.solarMassKg, "kg") },
      { label: "Architecture", value: r.power.architecture.toUpperCase() }
    ]
  }
};

function mineSupplyMetrics(r: SimResult): Array<{ label: string; value: string }> {
  const plant = r.ridgePlant;
  if (plant === null) return [];
  return [
    { label: "Mine load", value: formatQtyText(plant.minePowerW, "W") },
    ...(plant.linkSentW > 0
      ? [
          { label: "Sent from the ridge", value: formatQtyText(plant.linkSentW, "W") },
          { label: "Lost on the way", value: formatQtyText(plant.linkLossW, "W") }
        ]
      : []),
    ...(plant.linkBeams > 0 ? [{ label: "Laser beams", value: plant.linkBeams.toLocaleString("en-US") }] : []),
    { label: "Supply mass", value: formatQtyText(plant.linkMassKg, "kg") }
  ];
}

export function AssetInspector(): React.JSX.Element | null {
  const selected = useStore((state) => state.ui.selectedAsset);
  const site = useStore((state) => state.params.site);
  const params = useStore((state) => state.params);
  const result = useStore((state) => state.result);
  const setUi = useStore((state) => state.setUi);
  const flyTo = useStore((state) => state.flyTo);

  useEffect(() => {
    if (selected === null) return undefined;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setUi({ selectedAsset: null });
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selected, setUi]);

  const ilmenite = site === "equatorial" && result.ilmenite !== null;
  const ridgePlant = result.ridgePlant !== null;
  const configs = siteConfigs(site, ridgePlant, ilmenite, craterCabled(params));
  const config = selected === null ? undefined : configs[selected];

  if (config === undefined) {
    return null;
  }

  const controls = paramsForGroup(config.group).filter((def) => def.key in config.controlLabels && readsIlmeniteFeed(def.key, params));
  const warnings = result.warnings.filter((warning) => warning.module === config.module);
  const knowledge = assetKnowledge(site, selected ?? "", ilmenite, ridgePlant, craterCabled(params));
  const flows = flowsForAsset(result, params, selected ?? "");
  const nearestBound = controls
    .map((def) => {
      const value = params[def.key];
      if (typeof value !== "number") {
        return null;
      }
      const span = Math.max(1e-12, def.max - def.min);
      const minDistance = (value - def.min) / span;
      const maxDistance = (def.max - value) / span;
      return {
        label: config.controlLabels[def.key] ?? def.label,
        side: minDistance <= maxDistance ? "minimum" : "maximum",
        margin: Math.min(minDistance, maxDistance),
        bound: minDistance <= maxDistance ? def.min : def.max,
        unit: def.unit
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => a.margin - b.margin)[0];
  const status = warnings.some((warning) => warning.severity === "alarm")
    ? "alarm"
    : warnings.some((warning) => warning.severity === "caution")
      ? "caution"
      : "nominal";

  return (
    <aside className="reactor-inspector asset-inspector" aria-label={`${config.title} inspector`}>
      <header className="reactor-inspector-head">
        <div>
          <span className="reactor-eyebrow">SELECTED ASSET · {config.id}</span>
          <h2>{config.title}</h2>
        </div>
        <button type="button" className="reactor-close" onClick={() => setUi({ selectedAsset: null })}>
          CLOSE
        </button>
      </header>

      <div className="reactor-status-row">
        <span className={`reactor-status ${status}`}>{status.toUpperCase()}</span>
        <button type="button" className="reactor-focus" onClick={() => selected !== null && flyTo(selected)}>
          FOCUS CAMERA
        </button>
      </div>

      <div className="reactor-metrics">
        {config.metrics(result, params).map((metric) => (
          <Metric key={metric.label} {...metric} />
        ))}
      </div>

      <div className="reactor-state-note asset-purpose">
        <span className="reactor-section-title">PURPOSE</span>
        <p>{knowledge?.purpose ?? config.note}</p>
        <span className="reactor-section-title">SIMULATED BEHAVIOR</span>
        <p>{config.note}</p>
      </div>

      {knowledge !== null && (
        <section className="asset-flow-section" aria-label="Live subsystem flow">
          <div className="reactor-section-title">LIVE INPUTS → OUTPUTS</div>
          <div className="asset-flow-grid">
            <div>
              <span>INPUTS</span>
              {flows.incoming.map((edge) => (
                <button
                  key={`${edge.from}-${edge.to}`}
                  type="button"
                  onClick={() => {
                    setUi({ selectedAsset: edge.from });
                    flyTo(edge.from);
                  }}
                >
                  <small>{configs[edge.from]?.title ?? edge.from}</small>
                  <strong>{edge.label}</strong>
                </button>
              ))}
              {flows.incoming.length === 0 && knowledge.inputs.slice(0, 3).map((input) => (
                <p key={input}>{input}</p>
              ))}
            </div>
            <i aria-hidden="true">→</i>
            <div>
              <span>OUTPUTS</span>
              {flows.outgoing.map((edge) => (
                <button
                  key={`${edge.from}-${edge.to}`}
                  type="button"
                  onClick={() => {
                    setUi({ selectedAsset: edge.to });
                    flyTo(edge.to);
                  }}
                >
                  <small>{configs[edge.to]?.title ?? edge.to}</small>
                  <strong>{edge.label}</strong>
                </button>
              ))}
              {flows.outgoing.length === 0 && <p>Terminal mission service</p>}
            </div>
          </div>
          <div className="asset-input-tags">
            {knowledge.inputs.map((input) => <span key={input}>{input}</span>)}
          </div>
        </section>
      )}

      <section className="asset-constraint-section">
        <div className="reactor-section-title">ACTIVE CONSTRAINT</div>
        {warnings.length > 0 ? (
          <p className={status}>{warnings[0]?.message}</p>
        ) : nearestBound !== undefined ? (
          <p>
            Nearest model bound: <b>{nearestBound.label}</b> is {Math.max(0, nearestBound.margin * 100).toFixed(0)}%
            of its supported span from the {nearestBound.side} ({formatInputValue(nearestBound.bound)}{nearestBound.unit === "1" ? "" : ` ${nearestBound.unit}`}).
          </p>
        ) : (
          <p>No active model warning for this subsystem.</p>
        )}
      </section>

      {knowledge !== null && (
        <details className="asset-assumptions">
          <summary>
            ASSUMPTIONS + MODEL MATURITY <span>{knowledge.maturity}</span>
          </summary>
          <ul>{knowledge.assumptions.map((assumption) => <li key={assumption}>{assumption}</li>)}</ul>
        </details>
      )}

      {controls.length > 0 && (
        <section className="reactor-controls" aria-labelledby="asset-controls-title">
          <div id="asset-controls-title" className="reactor-section-title">
            LIVE SYSTEM INPUTS
          </div>
          <p className="reactor-control-note">
            Open <b>i</b> beside an input for its source and supported model range.
          </p>
          {controls.map((def) => {
            const warning = warnings.find((item) => item.id === "anode-current" && def.key === "jOperating");
            return (
              <ParamRow
                key={def.key}
                def={def}
                label={config.controlLabels[def.key]}
                warnSeverity={warning?.severity === "alarm" ? "alarm" : warning === undefined ? undefined : "caution"}
                warnLimit={warning?.limit}
              />
            );
          })}
        </section>
      )}
    </aside>
  );
}

function Metric({ label, value }: MetricValue): React.JSX.Element {
  return (
    <div className="reactor-metric">
      <span>{label}</span>
      <strong className="num">{value}</strong>
    </div>
  );
}
