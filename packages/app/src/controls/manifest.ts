import { craterBeamed, craterCabled, DEFAULTS, fuelsLander, PARAM_META, plantOnRidge, reducesIlmenite } from "@selene-isru/engine";
import type { SimParams, SimResult } from "@selene-isru/engine";
import { evidenceForParam, type ParamEvidence } from "./evidence";
import { measuredRidge } from "../lib/ridgeSites";
import { hasPolarLight, minesSoil } from "../lib/sites";
import { SOIL_KEYS } from "../lib/soil";

type SiteMode = SimParams["site"];

/**
 * Control-rail curation (§2): groups are auto-generated from PARAM_META.group;
 * this manifest only fixes order, labels, per-site visibility, gating, and the
 * live readout shown in each group header. Params are never hardcoded here.
 */
export interface GroupDef {
  id: string;
  label: string;
  engineGroup: string;
  /** restrict to these sites; omit = all */
  sites?: readonly SiteMode[];
  /** boolean param rendered as a toggle in the header; rows hidden when off */
  gatedBy?: "enableSabatier";
  /** live module readout for the header, e.g. EXCAVATION — 2.4 kW */
  readout: (result: SimResult) => { value: number; unit: string };
}

export const GROUPS: GroupDef[] = [
  {
    id: "mission",
    label: "Mission",
    engineGroup: "global",
    readout: (r) => ({ value: r.logistics.plantMassThroughputDays, unit: "days" })
  },
  {
    id: "excavation",
    label: "Excavation",
    engineGroup: "excavation",
    readout: (r) => ({ value: r.excavation.soilMovedKgPerDay, unit: "kg/day" })
  },
  {
    id: "oxygen-process",
    label: "Oxygen process",
    engineGroup: "ilmenite",
    sites: ["equatorial"],
    // Soil the ilmenite plant mines; a dash while the plant runs MRE.
    readout: (r) => ({ value: r.ilmenite === null ? Number.NaN : r.ilmenite.soilKgPerDay, unit: "kg/day" })
  },
  {
    id: "extraction-mre",
    label: "Extraction — MRE",
    engineGroup: "electrolysis",
    sites: ["equatorial", "ridge"],
    readout: (r) => ({ value: r.electrolysis.currentA, unit: "A" })
  },
  {
    id: "extraction-sub",
    label: "Extraction — Sublimation",
    engineGroup: "thermal",
    sites: ["polar"],
    readout: (r) => ({
      value: (r.thermal.secSub_JPerKg ?? 0) / 3.6e6,
      unit: "kWh/kg"
    })
  },
  {
    id: "layout",
    label: "Plant layout",
    engineGroup: "transport",
    sites: ["polar"],
    // Tankers hauling water to the ridge; a dash while the plant stands in the crater.
    readout: (r) => ({ value: r.ridgePlant === null ? Number.NaN : r.ridgePlant.tankerFleetKg, unit: "kg" })
  },
  {
    id: "propellant",
    label: "Propellant plant",
    engineGroup: "propellant",
    sites: ["polar"],
    // Water electrolysis power, in propellant mode or inside the Sabatier loop.
    readout: (r) => ({
      value: r.energy.balances.find((balance) => balance.id === "water-electrolysis-energy")?.electricalInputW ?? 0,
      unit: "W"
    })
  },
  {
    id: "sabatier",
    label: "Sabatier",
    engineGroup: "sabatier",
    sites: ["polar"],
    gatedBy: "enableSabatier",
    readout: (r) => ({ value: r.production.ch4KgPerDay, unit: "kg/day" })
  },
  {
    id: "cryo",
    label: "Cryogenics",
    engineGroup: "cryo",
    readout: (r) => ({ value: r.cryo.boiloffKgPerDay, unit: "kg/day" })
  },
  {
    id: "power",
    label: "Power",
    engineGroup: "power",
    readout: (r) => ({ value: r.energy.gridPowerW, unit: "W" })
  },
  {
    id: "logistics",
    label: "Logistics",
    engineGroup: "logistics",
    readout: (r) => ({ value: r.logistics.nMissions, unit: "msn" })
  },
  {
    id: "campaign",
    label: "Campaign",
    engineGroup: "campaign",
    // Payback day; a dash (NaN) when it does not fall within the campaign.
    readout: (r) => ({ value: r.campaign.paysBackInCampaign ? (r.campaign.paybackDays ?? Number.NaN) : Number.NaN, unit: "days" })
  },
  {
    id: "refuel",
    label: "Reusable lander",
    engineGroup: "refuel",
    // Share of the lander's propellant the plant supplies, or of the product that reaches a depot; a dash without either.
    readout: (r) => ({
      value: r.refuel !== null ? r.refuel.isruShare * 100 : r.depot !== null ? (r.depot.deliveredPerFlightKg / r.depot.productPerFlightKg) * 100 : Number.NaN,
      unit: "%"
    })
  },
  {
    id: "site-prep",
    label: "Site preparation",
    engineGroup: "sitePrep",
    // Regolith the fleet moves for landing zones, berms, and habitat cover.
    readout: (r) => ({ value: r.sitePrep.movedKg, unit: "kg" })
  },
  {
    id: "construction",
    label: "Construction",
    engineGroup: "construction",
    sites: ["equatorial", "ridge"],
    // Slag to cast, or on the ilmenite route, which leaves none, the iron put to use.
    readout: (r) => ({ value: r.ilmenite === null ? r.construction.slagPerYearT : r.metal.usedKgPerYear / 1000, unit: "t/yr" })
  }
];

/**
 * Inputs that only exist at some sites even though their engine group is
 * shared (the power group serves all three). Shown elsewhere they cannot
 * change anything, so the rail leaves them out there.
 */
export const SITE_ONLY_PARAMS: Partial<Record<keyof SimParams, readonly SiteMode[]>> = {
  polarIlluminationFraction: ["polar", "ridge"],
  polarLongestShadowHours: ["polar", "ridge"],
  // The camp whose load the Moon Base power system carries.
  outpostLoadKw: ["ridge"],
  thetaDivBeam: ["polar"],
  zCraterDrop: ["polar"],
  rReceiver: ["polar"],
  etaEmitter: ["polar"],
  etaPvReceiver: ["polar"],
  etaCellPacking: ["polar"],
  w0Beam: ["polar"],
  kLaserKgPerKw: ["polar"],
  kBeamReceiverKgPerM2: ["polar"],
  IbeamReceiver: ["polar"],
  // A polar mine digs frozen ground at Tpsr, under a rim whose surface is measured.
  Tambient: ["equatorial", "ridge"],
  Tsurface: ["equatorial", "ridge"],
  // Only the polar pit mine strips overburden to reach its ore.
  zIceCover: ["polar"],
  zIceMined: ["polar"]
};

/** Params handled outside the rail (top bar / group gates). */
const EXCLUDED: ReadonlySet<string> = new Set(["site", "enableSabatier"]);

export interface NumericParamDef {
  key: keyof SimParams;
  label: string;
  unit: string;
  min: number;
  max: number;
  defaultValue: number;
  description: string;
  source: string;
  evidence: ParamEvidence;
}

/** Numeric, user-adjustable params for one engine group (fixed constants with min === max are skipped). */
export function paramsForGroup(engineGroup: string): NumericParamDef[] {
  const defs: NumericParamDef[] = [];
  for (const [key, meta] of Object.entries(PARAM_META)) {
    if (meta.group !== engineGroup || EXCLUDED.has(key)) {
      continue;
    }
    if (typeof meta.value !== "number" || meta.min === undefined || meta.max === undefined) {
      continue;
    }
    if (meta.min === meta.max) {
      continue;
    }
    const numeric = {
      key: key as keyof SimParams,
      label: meta.description,
      unit: meta.unit,
      min: meta.min,
      max: meta.max,
      defaultValue: meta.value,
      description: meta.description,
      source: meta.source
    };
    defs.push({
      ...numeric,
      evidence: evidenceForParam({
        key: numeric.key,
        group: meta.group,
        source: numeric.source,
        min: numeric.min,
        max: numeric.max,
        unit: numeric.unit
      })
    });
  }
  return defs;
}

/** Conditioning-energy input for each storage stream the engine can carry. */
export const CONDITIONING_PARAM: Record<string, keyof SimParams> = {
  lox: "secCondLox",
  "water-ice": "secCondWaterIce",
  "liquid-water": "secCondLiquidWater",
  lh2: "secCondLh2",
  lch4: "secCondLch4",
  "co2-feed": "secCondCo2"
};

const SOIL_INPUTS = new Set<string>(SOIL_KEYS);
const CONDITIONING_KEYS = new Set<string>(Object.values(CONDITIONING_PARAM));

/** The rail state that decides which inputs a group shows. */
export type RailVisibilityParams = Pick<
  SimParams,
  | "site"
  | "oxideModel"
  | "storageStream"
  | "cryoControlMode"
  | "polarProfileMode"
  | "polarProduct"
  | "enableSabatier"
  | "refuelDemand"
  | "landerFuel"
  | "equatorialProcess"
  | "ilmFeed"
  | "fissionConverter"
  | "fissionSiting"
  | "cableForm"
  | "nLandingZones"
  | "tHabitatCoverM"
  | "nLandingPads"
  | "nDustLandingsPerYear"
  | "padMethod"
  | "metalUsedKgPerYear"
  | "ridgeLocation"
  | "mareLocation"
  | "polarLayout"
  | "minePower"
  | "craterSupply"
  | "storageType"
  | "fissionMassBasis"
  | "deliveryLander"
  | "soilType"
>;

/** Fission inputs that only act on one converter; the other converter hides them. */
const BRAYTON_ONLY = new Set<keyof SimParams>([
  "etaCompressor",
  "etaTurbine",
  "epsRecuperator",
  "fPressureLoss",
  "epsGasCooler",
  "crGasCooler",
  "dTBraytonDerateK",
  "etaAlternator",
  "kConversionKgPerKwe",
  "mStringBraytonKg"
]);
const STIRLING_ONLY = new Set<keyof SimParams>([
  "fCarnotStirling",
  "dfCarnotStirling",
  "kConversionStirlingKgPerKwe",
  "bStirlingScale",
  "mStringStirlingKg"
]);
const THERMOELECTRIC_ONLY = new Set<keyof SimParams>(["zTThermoelectric", "kConversionThermoelectricKgPerKwe"]);
const CONVERTER_ONLY: Record<SimParams["fissionConverter"], Set<keyof SimParams>> = {
  brayton: BRAYTON_ONLY,
  stirling: STIRLING_ONLY,
  thermoelectric: THERMOELECTRIC_ONLY
};

/** Whether a fission input belongs to the converter this case runs; the other converters' inputs are inert. */
export function readsFissionConverter(key: keyof SimParams, params: Pick<SimParams, "fissionConverter">): boolean {
  return Object.entries(CONVERTER_ONLY).every(([converter, keys]) => converter === params.fissionConverter || !keys.has(key));
}

/** Mass inputs that only the megawatt-class basis reads; NASA's near-term units come as whole designs. */
const MEGAWATT_ONLY = new Set<keyof SimParams>([
  "kReactorKgPerKwt", "bFissionScale", "kConversionKgPerKwe", "kConversionStirlingKgPerKwe", "bStirlingScale", "mStringBraytonKg", "mStringStirlingKg",
  "kRadiatorPanelKgPerM2", "kHeatTransportKgPerKwt"
]);
const NEAR_TERM_BRAYTON = new Set<keyof SimParams>(["mNearBraytonKg", "bNearBrayton"]);
const NEAR_TERM_STIRLING = new Set<keyof SimParams>(["mNearStirlingKg", "bNearStirling"]);

/** Whether a reactor mass input belongs to the masses this case uses. */
export function readsFissionMasses(key: keyof SimParams, params: Pick<SimParams, "fissionMassBasis" | "fissionConverter">): boolean {
  const near = params.fissionMassBasis === "nearTerm" && params.fissionConverter !== "thermoelectric";
  if (NEAR_TERM_BRAYTON.has(key)) return near && params.fissionConverter === "brayton";
  if (NEAR_TERM_STIRLING.has(key)) return near && params.fissionConverter === "stirling";
  return !near || !MEGAWATT_ONLY.has(key);
}

/** Shield and earthwork inputs each siting reads; the others hide them. */
const SITING_INPUTS: Record<SimParams["fissionSiting"], ReadonlyArray<keyof SimParams>> = {
  surface: ["MshieldKg", "nShieldDistance", "hReactorM"],
  terrain: ["MshieldTerrainKg", "MshieldKg", "nShieldDistance", "hReactorM"],
  berm: ["MshieldBermKg", "hReactorBermM", "rReactorBermM", "nShieldDistance", "hReactorM"],
  buried: ["MshieldBuriedKg", "dReactorHoleM", "zReactorHoleM"]
};

/** Whether a shield input belongs to this case's siting; the other siting's shield inputs are inert. */
export function readsFissionSiting(key: keyof SimParams, params: Pick<SimParams, "fissionSiting">): boolean {
  return SITING_INPUTS[params.fissionSiting].includes(key) || !Object.values(SITING_INPUTS).some((keys) => keys.includes(key));
}

/** Laser beam inputs, for power beamed to a plant on the crater floor or to a ridge plant's mine. */
const BEAM_INPUTS = new Set<keyof SimParams>([
  "thetaDivBeam", "rReceiver", "etaEmitter", "etaPvReceiver", "etaCellPacking", "w0Beam", "kLaserKgPerKw", "kBeamReceiverKgPerM2", "IbeamReceiver"
]);

/** Whether a power input applies to how the polar plant is laid out. A ridge plant's beam crosses the mine link, not the crater's drop. */
export function readsPolarLayout(key: keyof SimParams, params: Pick<SimParams, "site" | "polarLayout" | "minePower" | "craterSupply">): boolean {
  if (params.site !== "polar") return true;
  if (key === "zCraterDrop" && plantOnRidge(params)) return false;
  return craterBeamed(params) || (key !== "zCraterDrop" && !BEAM_INPUTS.has(key));
}

/** Night store inputs each kind reads; the other kind hides them. */
const STORAGE_INPUTS: Record<SimParams["storageType"], ReadonlyArray<keyof SimParams>> = {
  fuelCell: ["etaRoundTrip", "SEreactants", "kFuelCellKgPerKw"],
  battery: ["etaBattery", "SEbattery"]
};

/** Whether a night store input belongs to the kind this case uses. */
export function readsStorageType(key: keyof SimParams, params: Pick<SimParams, "storageType">): boolean {
  return !STORAGE_INPUTS[params.storageType === "battery" ? "fuelCell" : "battery"].includes(key);
}

/** Inputs of the cable down to a plant on the crater floor. */
const CRATER_CABLE_INPUTS = new Set<keyof SimParams>(["dCraterCableKm", "fCraterCableLoss"]);

/** Dimensions of a landing zone and its berm; without zones they are hidden. */
const LANDING_ZONE_INPUTS = new Set<keyof SimParams>(["dLanderM", "aLandingM", "zLandingZoneM", "hLandingBermM"]);

/** Inputs of a reusable landing pad; without pads they are hidden. */
const LANDING_PAD_INPUTS = new Set<keyof SimParams>([
  "rPadInnerM", "rPadOuterM", "padPowerKw", "ePadInnerKwhPerM2", "ePadOuterKwhPerM2", "kPadSinterKgPerKw"
]);

/** Transmission inputs that only act on an AC line; a DC line hides them. */
const AC_LINE_ONLY = new Set<keyof SimParams>(["fAcHz"]);

/** Whether a transmission input applies to this case's cable form. */
export function readsCableForm(key: keyof SimParams, params: Pick<SimParams, "cableForm">): boolean {
  return params.cableForm === "ac" || !AC_LINE_ONLY.has(key);
}

/** Ilmenite inputs that only act on one feed; the other feed hides them. */
const SOIL_FEED_ONLY = new Set<keyof SimParams>(["fIlmenite", "fIlmSized", "eIlmBeneficiation", "kIlmBeneficiationMass"]);
const BASALT_FEED_ONLY = new Set<keyof SimParams>([
  "fIlmBasalt",
  "fIlmLiberated",
  "fBasaltSized",
  "fBasaltInMined",
  "basaltOverburdenRatio",
  "eIlmComminution",
  "kIlmComminutionMass"
]);

/** Whether an ilmenite input belongs to the feedstock this case runs; inputs of the other feed are inert. */
export function readsIlmeniteFeed(key: keyof SimParams, params: Pick<SimParams, "ilmFeed">): boolean {
  return !(params.ilmFeed === "basalt" ? SOIL_FEED_ONLY : BASALT_FEED_ONLY).has(key);
}

/** A Sabatier plant spends its hydrogen on methane, so it can only refuel a methane lander. */
function needsMethaneLander(params: Pick<SimParams, "site" | "landerFuel" | "enableSabatier" | "polarProduct">): boolean {
  return params.site === "polar" && params.enableSabatier && !fuelsLander(params);
}

const HYDROGEN_LANDER = new Set<keyof SimParams>(["IspReusable"]);
const DEPOT_TANKER = new Set<keyof SimParams>(["depotLoadKg", "fDepotTank", "depotFlightsPerTanker", "fDepotLoss"]);
/** Inputs for cast metal parts. */
export const METAL_INPUTS = new Set<keyof SimParams>(["metalUsedKgPerYear", "fMetalSubstitution", "kMetalShopMass"]);
/**
 * Inputs a Custom Site design decides for itself, so its rail leaves them out:
 * the process follows the equipment placed, a plan has one power station and no
 * named place, and metal parts, water tankers, and crater cables have no
 * planner equipment.
 */
export const PLANNER_FIXED_INPUTS: ReadonlySet<keyof SimParams> = new Set<keyof SimParams>([
  "equatorialProcess", "mareLocation", "polarLayout", "minePower", "craterSupply", "nReactors", "nReactorsSpare",
  ...METAL_INPUTS
]);
const METHANE_LANDER = new Set<keyof SimParams>(["IspMethalox", "mixtureRatioMethalox"]);

/** Whether the plant leaves metal the model can name: iron from ilmenite, or what the melt's oxides give up. */
export function makesMetal(params: Pick<SimParams, "site" | "oxideModel" | "equatorialProcess">): boolean {
  return minesSoil(params.site) && (reducesIlmenite(params) || params.oxideModel);
}

/** Whether tailings are at hand to heap: loose solids beside the plant, once it runs. */
export function heapsTailings(params: Pick<SimParams, "site" | "equatorialProcess" | "polarLayout" | "sitePrepTiming">): boolean {
  return params.sitePrepTiming === "alongside" && (reducesIlmenite(params) || (params.site === "polar" && !plantOnRidge(params)));
}

/** Liquefier mass input for each liquefied product stream. */
export const LIQUEFIER_PARAM: Record<string, keyof SimParams> = {
  lox: "kLiquefierLox",
  lh2: "kLiquefierLh2",
  lch4: "kLiquefierCh4"
};

const LIQUEFIER_KEYS = new Set<string>(Object.values(LIQUEFIER_PARAM));

/**
 * Inputs a rail group shows for the current configuration. Inputs that cannot
 * apply are left out rather than shown inert: the lumped O2 fraction while the
 * oxide-composition model is on, the other site's power inputs, scalar polar
 * illumination while a time-resolved profile drives it, and the custom-cryogen
 * properties unless that stream is selected.
 */
export function railParamsForGroup(
  group: GroupDef,
  params: RailVisibilityParams,
  /** streams the engine is storing (result.cryo.inventories); conditioning inputs for others are hidden */
  activeStreams: ReadonlySet<string> = new Set(Object.keys(CONDITIONING_PARAM))
): NumericParamDef[] {
  const all = paramsForGroup(group.engineGroup).filter((def) =>
    !(params.oxideModel && def.key === "xO2") &&
    // A named ridge brings its own ground temperatures.
    !(measuredRidge(params) !== null && (def.key === "Tambient" || def.key === "Tsurface")) &&
    (SITE_ONLY_PARAMS[def.key]?.includes(params.site) ?? true)
  );
  if (group.id === "layout") {
    if (!plantOnRidge(params)) {
      return craterCabled(params) ? all.filter((def) => CRATER_CABLE_INPUTS.has(def.key) || def.key === "kPmadKgPerKw") : [];
    }
    return all.filter((def) => !CRATER_CABLE_INPUTS.has(def.key) &&
      (def.key !== "dMineLinkKm" || params.minePower !== "reactor") && (def.key !== "kPmadKgPerKw" || params.minePower === "cable")
    );
  }
  if (group.id === "propellant") {
    // Electrolysis runs in propellant mode or inside the Sabatier loop, which
    // carries the same electrolyzer (v0.13); the mixture ratio belongs to
    // propellant mode alone.
    if (params.enableSabatier) return all.filter((def) => def.key !== "mixtureRatio");
    return params.polarProduct === "propellant" ? all : [];
  }
  if (group.id === "oxygen-process") {
    if (!reducesIlmenite(params)) return [];
    // The ilmenite plant heats its feed from the same ambient temperature as
    // the MRE melt, and splits its water with the propellant plant's
    // electrolyzer, whose groups are not shown on this route.
    const shared = new Set<keyof SimParams>(["Tambient", "Vel", "etaFaradayEl", "fElectrolysisBop", "kElectrolyzerMass"]);
    const otherFeed = params.ilmFeed === "basalt" ? SOIL_FEED_ONLY : BASALT_FEED_ONLY;
    return [
      ...all.filter((def) => !otherFeed.has(def.key)),
      ...[...paramsForGroup("electrolysis"), ...paramsForGroup("propellant")].filter((def) => shared.has(def.key))
    ];
  }
  // A named soil brings its own oxides, melting heat, and viscosity.
  if (group.id === "extraction-mre" && !reducesIlmenite(params) && params.soilType !== "custom") {
    return all.filter((def) => !SOIL_INPUTS.has(def.key));
  }
  // The MRE inputs and the slag construction inputs have nothing to act on
  // while the plant reduces ilmenite.
  if (group.id === "extraction-mre" && reducesIlmenite(params)) return [];
  if (group.id === "construction") {
    return all.filter((def) => {
      if (!METAL_INPUTS.has(def.key)) return !reducesIlmenite(params);
      // Metal needs a route that says what it leaves, and a use before its shop matters.
      return makesMetal(params) && (def.key === "metalUsedKgPerYear" || params.metalUsedKgPerYear > 0);
    });
  }
  if (group.id === "refuel") {
    if (!fuelsLander(params) || (params.refuelDemand === "none" && params.deliveryLander !== "refuelled")) return [];
    // The demand splits at the vehicle mixture ratio, which the propellant
    // group shows at the ice plant; elsewhere it lives here.
    const methane = params.landerFuel === "methane";
    const mixture = minesSoil(params.site) && !methane ? paramsForGroup("propellant").filter((def) => def.key === "mixtureRatio") : [];
    // A delivery lander climbs empty, as often as there is cargo.
    const flown = all.filter(
      (def) =>
        !(methane ? HYDROGEN_LANDER : METHANE_LANDER).has(def.key) &&
        (params.refuelDemand === "depot" || !DEPOT_TANKER.has(def.key)) &&
        (params.refuelDemand === "lander" || (def.key !== "sortiesPerYear" && def.key !== "McargoUp")) &&
        (params.refuelDemand !== "depot" || params.deliveryLander === "refuelled" || def.key !== "McargoDown")
    );
    return [...flown, ...mixture];
  }
  if (group.id === "power") {
    const converter = all.filter(
      (def) => readsFissionConverter(def.key, params) && readsFissionSiting(def.key, params) && readsCableForm(def.key, params) && readsPolarLayout(def.key, params) && readsStorageType(def.key, params) && readsFissionMasses(def.key, params) &&
        // How far the landings are matters only while landings throw dust.
        (def.key !== "dArrayLandingKm" || (params.nDustLandingsPerYear > 0 && params.nLandingPads < 1))
    );
    // An imported profile or a named ridge brings its own light.
    if (hasPolarLight(params.site) && (params.polarProfileMode === "profile" || measuredRidge(params) !== null)) {
      return converter.filter((def) => def.key !== "polarIlluminationFraction" && def.key !== "polarLongestShadowHours");
    }
    return converter;
  }
  if (group.id === "site-prep") {
    // A zone's or the cover's dimensions, and the time spent outside it, do nothing until one is asked for.
    return all.filter((def) =>
      (params.nLandingZones >= 1 || !LANDING_ZONE_INPUTS.has(def.key)) &&
      (params.tHabitatCoverM > 0 || (def.key !== "dHabitatM" && def.key !== "hoursOutsidePerWeek")) &&
      (params.nLandingPads >= 1 || !LANDING_PAD_INPUTS.has(def.key)) &&
      (params.padMethod === "sintered" || def.key !== "ePadOuterKwhPerM2")
    );
  }
  if (group.id === "excavation") {
    // Only a mine that strips overburden (the polar pit, or a basalt layer
    // under its soil) has an initial strip to schedule.
    const strips = params.site === "polar" || (reducesIlmenite(params) && params.ilmFeed === "basalt");
    return strips ? all : all.filter((def) => def.key !== "stripAheadDays");
  }
  if (group.id !== "cryo") {
    return all;
  }
  const customOnly = new Set(["rhoCryo", "customLatentHeatJPerKg", "Ttank", "secLiquefaction"]);
  return all.filter((def) => {
    if (customOnly.has(String(def.key)) && params.storageStream !== "custom") {
      return false;
    }
    if (CONDITIONING_KEYS.has(String(def.key)) && ![...activeStreams].some((stream) => CONDITIONING_PARAM[stream] === def.key)) {
      return false;
    }
    if (LIQUEFIER_KEYS.has(String(def.key)) && ![...activeStreams].some((stream) => LIQUEFIER_PARAM[stream] === def.key)) {
      return false;
    }
    // Tanks beside a crater mine never see the Sun, and without it their emissivity cancels out.
    if ((def.key === "alphaTank" || def.key === "epsTank") && params.site === "polar" && !plantOnRidge(params)) return false;
    // An imported profile sets how warm a ridge gets.
    if (def.key === "Tsurface" && params.site === "ridge" && params.polarProfileMode === "profile") return false;
    return def.key !== "coolerCapacityW" || params.cryoControlMode === "capacity-limited";
  });
}

/** Every whitespace-separated term must appear in the plain name, code name, group, or unit. */
export function matchesParamQuery(def: NumericParamDef, groupLabel: string, query: string): boolean {
  const terms = query.toLowerCase().split(/\s+/).filter((term) => term.length > 0);
  if (terms.length === 0) return true;
  const haystack = `${def.label} ${String(def.key)} ${groupLabel} ${def.unit}`.toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

/**
 * Non-numeric inputs a rail group edits through its own controls (selects
 * and the Sabatier switch). They count toward CHANGED like any slider.
 */
const GROUP_MODE_PARAMS: Partial<Record<string, Array<keyof SimParams>>> = {
  mission: ["ridgeLocation", "mareLocation"],
  "oxygen-process": ["equatorialProcess", "ilmFeed"],
  "extraction-mre": ["soilType"],
  "extraction-sub": ["polarProduct"],
  layout: ["polarLayout", "minePower", "craterSupply"],
  cryo: ["storageStream", "cryoControlMode"],
  power: ["polarProfileMode", "fissionConverter", "fissionSiting", "cableForm", "powerStrings", "fissionMassBasis", "storageType"],
  sabatier: ["enableSabatier"],
  campaign: ["deploymentManifest", "deliveryLander"],
  "site-prep": ["sitePrepTiming", "fillSource", "haulRoad", "padMethod"],
  refuel: ["refuelDemand", "landerFuel"]
};

/**
 * The mode inputs a group shows for this configuration: polar profile controls
 * only in polar light, the demand switch only for plants that make lander propellant.
 */
export function railModeParamsForGroup(
  group: GroupDef,
  params: Pick<SimParams, "site" | "enableSabatier" | "polarProduct" | "equatorialProcess" | "polarLayout" | "landerFuel" | "refuelDemand" | "deliveryLander">
): Array<keyof SimParams> {
  // The illumination profile belongs to polar light; the converter and siting to every site.
  if (group.id === "power" && !hasPolarLight(params.site)) return ["fissionConverter", "fissionSiting", "cableForm", "powerStrings", "fissionMassBasis", "storageType"];
  // Each site has its own list of places; the crater is one place.
  if (group.id === "mission") return params.site === "ridge" ? ["ridgeLocation"] : params.site === "equatorial" ? ["mareLocation"] : [];
  // The feed choice belongs to the ilmenite plant.
  if (group.id === "oxygen-process" && params.equatorialProcess !== "ilmenite") return ["equatorialProcess"];
  if (group.id === "extraction-mre" && reducesIlmenite(params)) return [];
  if (group.id === "refuel" && needsMethaneLander(params)) return ["landerFuel"];
  if (group.id === "refuel" && !fuelsLander(params)) return [];
  if (group.id === "refuel" && params.refuelDemand === "none" && params.deliveryLander !== "refuelled") return ["refuelDemand"];
  if (group.id === "campaign" && !fuelsLander(params)) return ["deploymentManifest"];
  // The mine needs its own supply only when the plant is somewhere else.
  if (group.id === "layout") return ["polarLayout", plantOnRidge(params) ? "minePower" : "craterSupply"];
  return GROUP_MODE_PARAMS[group.id] ?? [];
}

/** Mode inputs whose plain name, code name, or group matches the query. */
export function matchesModeQuery(key: keyof SimParams, groupLabel: string, query: string): boolean {
  const terms = query.toLowerCase().split(/\s+/).filter((term) => term.length > 0);
  if (terms.length === 0) return true;
  const haystack = `${PARAM_META[key].description} ${String(key)} ${groupLabel}`.toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

/** True when a numeric input differs from its default beyond float noise. */
export function isChangedFromDefault(value: number, defaultValue: number): boolean {
  return Math.abs(value - defaultValue) > 1e-12 * Math.max(1, Math.abs(defaultValue));
}

/** True when a mode input differs from its default. */
export function isModeChanged(params: SimParams, key: keyof SimParams): boolean {
  return params[key] !== DEFAULTS[key];
}

export function groupsForSite(site: SiteMode): GroupDef[] {
  return GROUPS.filter((g) => g.sites?.includes(site) ?? true);
}

/**
 * Known warning id → offending param key (slider track tick highlight, §6).
 * `pad-shear` and `beta-le-alpha` are deliberately absent: they are
 * unreachable via bounded public inputs and must render generically (no
 * camera fly) per the model contract — the same path future engine ids take.
 */
export const WARNING_PARAM: Partial<Record<string, keyof SimParams>> = {
  "anode-current": "jOperating",
  "mre-voltage-shortfall": "Vcell",
  "mre-heat-voltage": "Vcell",
  "mre-no-oxide-yield": "Vcell",
  "cryo-capacity-shortfall": "coolerCapacityW",
  "thermal-stress": "castDeltaT"
};

/** Known warning id → diorama asset key (camera fly + pulse, §6). */
export const WARNING_ASSET: Partial<Record<string, string>> = {
  "anode-current": "reactor",
  "mre-voltage-shortfall": "reactor",
  "mre-no-oxide-yield": "reactor",
  "energy-balance": "reactor",
  "thermal-stress": "castingYard"
};
