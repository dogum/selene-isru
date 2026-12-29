import { DEFAULTS, DOSE_CURVES, MARE_SITES, PARAM_META, PHYSICAL_CONSTANTS, RIDGE_LIGHT, SOILS } from "./constants";
import { normalizeParams } from "./normalize";
import { simulateConstruction } from "./modules/construction";
import { simulateCryo, type StorageDemand } from "./modules/cryo";
import { fuelsLander, landerEngine, makesLanderFuel, simulateRefuel, sortiePropellantKg, type SortiePropellant } from "./modules/refuel";
import { energyLedger } from "./modules/energyLedger";
import { metalYield, simulateElectrolysis } from "./modules/electrolysis";
import { simulateExcavation } from "./modules/excavation";
import { reducesIlmenite, simulateIlmenite } from "./modules/ilmenite";
import { simulateCampaign } from "./modules/campaign";
import { simulateLogistics } from "./modules/logistics";
import { simulateDose } from "./modules/dose";
export { wheelDustReachM } from "./modules/fleet";
export { coverGPerCm2, galacticDoseMSvPerDay, stormDoseMGyEq } from "./modules/dose";
import { simulateMetal } from "./modules/metal";
import { materialLedger } from "./modules/materials";
import { nightStore, simulatePower } from "./modules/power";
import { simulateSabatier, simulateWaterElectrolysis, type WaterElectrolysisOutput } from "./modules/sabatier";
import { landingPadDesign, landingPadWarnings } from "./modules/landingPads";
import { plantOnRidge, simulateRidgePlant, tankerFleet, tankerPowerW } from "./modules/ridgePlant";
import { haulRoad, simulateSitePrep } from "./modules/sitePrep";
import { groundTemperatures, measuredRidge, resolvePolarProfile, samplePolarProfile, type GroundTemperatures } from "./modules/siteProfile";
import { meanLight, profileSpans, ridgeLightSpans, ridgeMonth, ridgeSunFromEarthDeg, walkStore } from "./modules/light";
import { feedSoil } from "./modules/soil";
import { simulateThermal } from "./modules/thermal";
import {
  compileSiteDesign,
  evaluateSiteInstallation
} from "./site-design/evaluate";
import type {
  SiteDesignDocument,
  SiteDesignEvaluation
} from "./site-design/types";
import type {
  DemandSizing,
  FlowEdge,
  HaulPlan,
  DepotResult,
  HaulResult,
  IlmeniteResult,
  PolarProfilePoint,
  PowerStrategy,
  SimParams,
  SoilType,
  SimResult,
  SitePrepResult,
  SitePrepTiming,
  SimulationOptions,
  StorageInventory,
  TimeseriesOptions,
  TimeseriesResult,
  UncertaintyBand,
  UncertaintyResult,
  UncertaintySpec,
  Warning
} from "./types";

const J_PER_KWH = 3_600_000;
const SECONDS_PER_DAY = 86_400;

export { DEFAULTS, DOSE_CURVES, MARE_SITES, PARAM_META, PHYSICAL_CONSTANTS, RIDGE_LIGHT, SOILS };
export { normalizeParams } from "./normalize";
export type { NormalizedParams } from "./normalize";
export { shieldFullBalanceM } from "./modules/construction";
export {
  meltHeatJPerKg,
  oxideDecompositionVoltage,
  oxideModelYield,
  oxideO2KgPerKg,
  mreVoltageLosses,
  secElecJPerKg,
  soilOxygenKgPerKg
} from "./modules/electrolysis";
export { campaignAt, campaignTimeline } from "./modules/campaign";
export {
  feedsBasalt,
  ilmeniteConversion,
  ilmeniteFeedGrade,
  ilmeniteOverburdenPerKgO2,
  ilmeniteOxygenFraction,
  ilmeniteSeparates,
  ilmeniteSoilPerKgO2,
  reducesIlmenite
} from "./modules/ilmenite";
export type { CampaignFlows, CampaignPoint, CampaignSource, CampaignTimelinePoint } from "./modules/campaign";
export { launchMassPerMissionKg, payloadPerMissionKg } from "./modules/logistics";
import { depotFlight, depotLoad } from "./modules/depot";
export { depotFlight } from "./modules/depot";
export { haulTerms } from "./modules/haul";
export type { HaulTerms } from "./modules/haul";
export { fuelsLander, landerEngine, makesLanderFuel, refuelTimeline, sortiePropellantKg } from "./modules/refuel";
export type { RefuelSource, RefuelTimelinePoint, SortiePropellant } from "./modules/refuel";
export type { BraytonCycle, CableDesign } from "./modules/power";
export type { CableForm, FissionConverter, FissionSiting, PadMethod, RidgeLight, RidgeLocation, MareLocation, MareSite, MareSiteId, MeasuredRidge } from "./types";
export {
  beamCapture,
  beamEfficiency,
  beamHardware,
  craterBeamed,
  craterCabled,
  solarMassAtKwe,
  braytonCycle,
  braytonCycleAt,
  braytonOperating,
  conversionKgPerKwe,
  fissionCrossoverKw,
  fissionEfficiency,
  fissionScaleFactor,
  nuclearMassAtKwe,
  nuclearSlopeAtYear,
  nuclearSpecificKgPerKw,
  pCritDynamicKw,
  pCritKw,
  radiatorFluxWPerM2,
  radiatorM2PerKw,
  radiatorTemperaturesK,
  shieldMassKg,
  shieldRefKwe,
  cableDesign,
  cableLink,
  cableMassKg,
  fissionShieldKg,
  horizonKm,
  terrainClearKm,
  lineEfficiency,
  cableEfficiency,
  cableInputKw,
  converterEfficiencies,
  reactorEarthworkKg,
  reactorFleet,
  nearTermFission,
  powerStrings,
  stringFixedKg,
  shieldDistanceFactor,
  siteCycleHours,
  nightStore,
  solarSlopeAtYear
} from "./modules/power";
export { arrayDust, landingDustMgCm2 } from "./modules/dust";
export { landingPadDesign } from "./modules/landingPads";
export { plantOnRidge } from "./modules/ridgePlant";
export { habitatCoverKg, landingZoneGeometry } from "./modules/sitePrep";
export { sabatierKp } from "./modules/sabatier";
export { groundTemperatures, mareSite, measuredRidge, polarLight, resolvePolarProfile, samplePolarProfile, RIDGE_SUNLIGHT, RIDGE_TEMPERATURES } from "./modules/siteProfile";
export { coldSoilMeanCpJPerKgK, fedSoilType, feedSoil, soilCpJPerKgK, soilSensibleHeatJPerKg } from "./modules/soil";
export type { FedSoilType, FeedSoil } from "./modules/soil";
export { secSubDeliveredJPerKg, secSubJPerKg } from "./modules/thermal";
export type {
  CampaignResult,
  DemandSizing,
  DeliveryLander,
  DeploymentManifest,
  DepotResult,
  EquatorialProcess,
  FlowEdge,
  HaulPlan,
  HaulResult,
  IlmeniteResult,
  MetalResult,
  FillSource,
  HaulRoadSurface,
  MinePower,
  CraterSupply,
  StorageType,
  FissionMassBasis,
  PolarLayout,
  PolarProduct,
  LanderFuel,
  RefuelDemand,
  RefuelResult,
  RidgePlantResult,
  ManifestRow,
  MaterialFlow,
  OxideYield,
  ParamMeta,
  PowerStrategy,
  SimParams,
  SoilType,
  SimResult,
  SimulationOptions,
  SimulationSupplementalLoad,
  SimulationSupplementalMass,
  ProcessBalance,
  EnergyProcessBalance,
  StorageInventory,
  PolarProfileMode,
  PolarProfilePoint,
  PolarProfileSummary,
  CryoControlMode,
  ResolvedStorageStream,
  StorageStreamSelection,
  TimeseriesOptions,
  TimeseriesPoint,
  TimeseriesResult,
  UncertaintyBand,
  UncertaintyResult,
  UncertaintySpec,
  Warning
} from "./types";
export * from "./site-design";

export function simulate(
  input: Partial<SimParams> = {},
  options: SimulationOptions = {}
): SimResult {
  const normalized = normalizeParams(input);
  const params = normalized.params;
  const electrolysis = simulateElectrolysis(params);
  const excavation = simulateExcavation(params, electrolysis.xO2Effective);
  const thermal = simulateThermal(params);
  const siteProfile = resolvePolarProfile(params);
  // The equatorial plant runs MRE unless it reduces ilmenite with hydrogen.
  const ilmenite = reducesIlmenite(params) ? simulateIlmenite(params, params.targetKgPerDay) : null;
  const mre = params.site !== "polar" && ilmenite === null;
  const sabatier =
    params.site === "polar" && params.enableSabatier
      ? simulateSabatier(params, params.targetKgPerDay)
      : null;
  // Propellant mode splits all the water into O2 and H2 without the Sabatier
  // loop; with the loop on, its own electrolysis step does that job.
  const propellant =
    params.site === "polar" && !params.enableSabatier && params.polarProduct === "propellant"
      ? simulateWaterElectrolysis(params, params.targetKgPerDay)
      : null;
  const waterElectrolysis = sabatier ?? propellant;
  // A refuelling demand applies to plants that make propellant for its lander.
  const makesLanderPropellant = fuelsLander(params);
  const refuelSortie =
    params.refuelDemand === "lander" && makesLanderPropellant
      ? sortiePropellantKg(params)
      : null;

  const production = productionState(params, excavation.regolithPerKgProduct, sabatier, propellant, ilmenite !== null);
  const sellsToDepot = params.refuelDemand === "depot" && makesLanderPropellant;
  const cryo = simulateCryo(params, storageDemands(params, production, refuelSortie ?? (sellsToDepot ? depotLoad(params) : null)), siteProfile.profile);
  const tankers = plantOnRidge(params) ? tankerFleet(params, production.waterKgPerDay) : null;
  const processEnergyLines = energyLineItems(
    params,
    excavation.secExcavation_JPerKg,
    electrolysis,
    thermal.secSub_JPerKg,
    thermal.heaterLoss_JPerKg,
    cryo.conditioningSecKWhPerKg,
    cryo.cryocoolerPowerW,
    waterElectrolysis,
    ilmenite,
    tankers === null ? 0 : tankerPowerW(tankers)
  );
  const supplementalLoads = (options.supplementalLoads ?? [])
    .filter((load) => Number.isFinite(load.powerW) && load.powerW > 0);
  const productMassFlowKgPerS = params.targetKgPerDay / SECONDS_PER_DAY;
  const energyLines = [
    ...processEnergyLines,
    ...supplementalLoads.map((load) => ({
      from: "grid",
      to: `site-${load.id}`,
      jPerKg: load.powerW / productMassFlowKgPerS
    }))
  ];
  const flows = energyLines.map((line) => ({
    from: line.from,
    to: line.to,
    kWhPerKg: line.jPerKg / J_PER_KWH
  }));
  const secTotal_JPerKg = energyLines.reduce((total, line) => total + line.jPerKg, 0);
  const secTotal_kWhPerKg = secTotal_JPerKg / J_PER_KWH;
  // At the ridge the plant's power system also carries the outpost, which SEC leaves out.
  const outpostPowerW = params.site === "ridge" ? params.outpostLoadKw * 1000 : 0;
  const gridPowerW = (params.targetKgPerDay / SECONDS_PER_DAY) * secTotal_JPerKg + outpostPowerW;
  const energyAccounting = energyLedger(
    params,
    gridPowerW,
    energyLines,
    excavation.mechPowerW,
    electrolysis,
    cryo,
    waterElectrolysis,
    ilmenite,
    tankers === null ? null : { thawW: tankers.thawW },
    outpostPowerW > 0
      ? [...supplementalLoads, { id: "outpost", label: "Outpost", powerW: outpostPowerW, disposition: "useful" }]
      : supplementalLoads
  );
  // The mine's share: digging and heating the ice. The rest runs on the ridge.
  const ridge =
    tankers === null
      ? null
      : simulateRidgePlant(
          params,
          tankers,
          gridPowerW,
          productMassFlowKgPerS *
            energyLines.reduce((sum, line) => sum + (line.from === "mine" || line.from === "sublimation" ? line.jPerKg : 0), 0)
        );
  const power = simulatePower(
    params,
    gridPowerW,
    siteProfile.profile,
    options.powerStrategy ?? "auto",
    ridge === null ? gridPowerW : ridge.result.busPowerW
  );
  // Before the first product, the fleet digs a buried reactor's hole or raises its berm, then strips the first
  // overburden. A mine with a reactor of its own needs that work whatever powers the ridge.
  const reactorEarthworkDays =
    ((power.architecture === "nuclear" ? power.reactorEarthworkKg : 0) + (ridge === null ? 0 : ridge.result.mineReactorEarthworkKg)) /
    excavation.groundworkKgPerDay;
  // Polar plants always carry the water extractor; propellant mode and the
  // Sabatier loop add the water electrolyzer, and the loop its reactor and gas
  // handling, sized on the methane it makes. Equatorial plants are the MRE
  // reactor, or the ilmenite reactor and its electrolyzer, whose beneficiation
  // plant is listed apart. Liquefiers and the CO2 feed store are part of the
  // cryo block.
  const reactorMassKg =
    (mre ? electrolysis.reactorMassKg : 0) +
    (propellant !== null || sabatier !== null ? params.kElectrolyzerMass * params.targetKgPerDay : 0) +
    (sabatier !== null ? params.kSabatierMass * sabatier.ch4KgPerDay : 0) +
    (ilmenite !== null ? ilmenite.reactorMassKg + ilmenite.electrolyzerMassKg : 0) +
    thermal.extractorMassKg;
  // The product each landed kilogram is measured against, before storage
  // losses and downtime: O2 at the equator, water at the pole, propellant
  // usable at the vehicle mixture ratio, or the Sabatier products.
  const productKgPerDay =
    propellant !== null
      ? production.propellantKgPerDay
      : params.site !== "polar"
        ? production.o2KgPerDay
        : params.enableSabatier
          ? production.o2KgPerDay + production.ch4KgPerDay + production.h2KgPerDay
          : production.waterKgPerDay;
  const metal = simulateMetal(
    params,
    ilmenite !== null
      ? [{ metal: "Fe", kgPerDay: ilmenite.ironKgPerDay }]
      : mre
        ? metalYield(electrolysis.oxideYield).map(({ metal: name, kgPerKg }) => ({ metal: name, kgPerDay: kgPerKg * production.regolithKgPerDay }))
        : []
  );
  const shopKgPerDay = metal.usedKgPerYear / 365 / params.plantAvailability;
  const pad = landingPadDesign(params);
  const road = haulRoad(params);
  const logistics = simulateLogistics(
    params,
    excavation.fleetMassKg + Math.floor(params.nPrepExcavators) * params.excavatorMassKg,
    reactorMassKg,
    power.selectedPowerMassKg,
    cryo.cryoMassKg,
    ilmenite === null ? 0 : ilmenite.beneficiationMassKg,
    productKgPerDay,
    [
      { subsystem: "landing pad construction", massKg: pad.massKg },
      { subsystem: "haul road machinery", massKg: road.massKg },
      { subsystem: "metal casting shop", massKg: metal.shopMassKg },
      ...(ridge === null
        ? []
        : [
            { subsystem: "water tankers", massKg: ridge.result.tankerFleetKg },
            { subsystem: "mine power supply", massKg: ridge.result.linkMassKg }
          ]),
      ...(options.supplementalMasses ?? [])
    ]
  );
  // What the plant delivers: O2 at the equator, water at the pole, propellant
  // usable at the vehicle mixture ratio, or the Sabatier products, whose
  // imported CO2 feed must be landed. Storage losses (passive or
  // capacity-limited control) are product never delivered, and feed lost in
  // storage must be landed again.
  // While water is being split it is the electrolyser's buffer, and while the
  // Sabatier loop runs CO2 is its process feed, whatever role a one-stream
  // storage what-if gives them; without the loop there is no feed. Water lost
  // from the buffer never reaches electrolysis, so the products and the
  // loop's CO2 draw scale down with it.
  const isFeed = (inventory: StorageInventory): boolean =>
    inventory.role === "feed" || (sabatier !== null && inventory.stream === "co2-feed");
  const isWaterBuffer = (inventory: StorageInventory): boolean =>
    inventory.role === "buffer" || (waterElectrolysis !== null && inventory.stream === "water-ice");
  const isProduct = (inventory: StorageInventory): boolean =>
    !isFeed(inventory) && !isWaterBuffer(inventory) && (inventory.role === "product" || inventory.role === "custom");
  const storageLossKgPerDay = (matches: (inventory: StorageInventory) => boolean): number =>
    cryo.inventories.filter(matches).reduce((total, inventory) => total + inventory.actualLossKgPerDay, 0);
  const bufferLossKgPerDay = storageLossKgPerDay(isWaterBuffer);
  const loopThroughput =
    bufferLossKgPerDay > 0 && production.waterKgPerDay > 0
      ? Math.max(0, 1 - bufferLossKgPerDay / production.waterKgPerDay)
      : 1;
  // Oxygen, hydrogen, and methane that reach the vehicle. Only auto storage
  // keeps them in stores of their own; a one-stream what-if store holds the
  // whole product whatever its stream is called, so its loss takes each down
  // in proportion.
  const ownStore = (inventory: StorageInventory): boolean =>
    params.storageStream === "auto" && (inventory.stream === "lox" || inventory.stream === "lh2" || inventory.stream === "lch4");
  const otherProductLossKgPerDay = storageLossKgPerDay((inventory) => isProduct(inventory) && !ownStore(inventory));
  const ownStoreLossKgPerDay = (stream: string): number =>
    storageLossKgPerDay((inventory) => isProduct(inventory) && ownStore(inventory) && inventory.stream === stream);
  const storedO2KgPerDay = Math.max(0, production.o2KgPerDay * loopThroughput - ownStoreLossKgPerDay("lox"));
  const storedH2KgPerDay = Math.max(0, production.h2KgPerDay * loopThroughput - ownStoreLossKgPerDay("lh2"));
  const storedCh4KgPerDay = Math.max(0, production.ch4KgPerDay * loopThroughput - ownStoreLossKgPerDay("lch4"));
  const storedKgPerDay = storedO2KgPerDay + storedH2KgPerDay + storedCh4KgPerDay;
  const keptShare =
    otherProductLossKgPerDay > 0 && storedKgPerDay > 0 ? Math.max(0, 1 - otherProductLossKgPerDay / storedKgPerDay) : 1;
  const netO2KgPerDay = storedO2KgPerDay * keptShare;
  const netH2KgPerDay = storedH2KgPerDay * keptShare;
  const netCh4KgPerDay = storedCh4KgPerDay * keptShare;
  const netProductKgPerDay = Math.max(0, productKgPerDay * loopThroughput - storageLossKgPerDay(isProduct));
  // What the lander can take, and the product it cannot burn. A soil plant's oxygen is its whole product.
  const madeFuelKgPerDay = !makesLanderFuel(params) ? 0 : params.landerFuel === "methane" ? netCh4KgPerDay : netH2KgPerDay;
  const landerSupply =
    waterElectrolysis === null
      ? { o2KgPerDay: netProductKgPerDay, fuelKgPerDay: 0, otherKgPerDay: 0 }
      : { o2KgPerDay: netO2KgPerDay, fuelKgPerDay: madeFuelKgPerDay, otherKgPerDay: netH2KgPerDay + netCh4KgPerDay - madeFuelKgPerDay };
  // With a demand, each component is used against its own need and Earth
  // tops up the other, so all the oxygen and fuel made can be useful.
  const refuelOutput =
    refuelSortie === null
      ? null
      : simulateRefuel(params, refuelSortie, landerSupply);
  // A depot takes what the tanker burns: both components in its ratio, or oxygen alone.
  const soldKgPerDay = makesLanderFuel(params)
    ? usablePropellantKgPerDay(landerSupply.o2KgPerDay, landerSupply.fuelKgPerDay, landerEngine(params).mixtureRatio)
    : landerSupply.o2KgPerDay;
  // Landing zones, berms, and habitat cover: before the first product, or on the capacity mining leaves.
  const { warnings: sitePrepWarnings, ...sitePrep } = simulateSitePrep(
    params,
    { fleetKgPerDay: excavation.groundworkKgPerDay, miningKgPerDay: excavation.soilMovedKgPerDay },
    logistics.nMissions,
    pad,
    road,
    // Molten regolith leaves slag, which is cast; ilmenite reduction and ice extraction leave loose grains.
    // A plant on the ridge leaves its grains down at the mine.
    (ilmenite !== null
      ? ilmenite.tailingsKgPerDay + ilmenite.spentSolidsKgPerDay - shopKgPerDay
      : params.site === "polar" && !plantOnRidge(params)
        ? production.regolithKgPerDay * (1 - params.chiIce)
        : 0) * params.plantAvailability
  );
  const { warnings: campaignWarnings, haul, depot, ...campaign } = simulateCampaign(params, logistics, {
    productKgPerDay: sellsToDepot
      ? soldKgPerDay
      : propellant === null
        ? netProductKgPerDay
        : refuelOutput !== null
          ? netO2KgPerDay + netH2KgPerDay
          : usablePropellantKgPerDay(netO2KgPerDay, netH2KgPerDay, params.mixtureRatio),
    importedFeedKgPerDay: production.co2ImportedKgPerDay * loopThroughput + storageLossKgPerDay(isFeed),
    usedKgPerDay: refuelOutput === null ? null : refuelOutput.refuel.usedKgPerDay,
    sortieIntervalDays: refuelOutput === null ? null : refuelOutput.refuel.sortieIntervalDays,
    initialStripDays: excavation.initialStripDays,
    reactorEarthworkDays,
    sitePrepDays: params.sitePrepTiming === "before" ? (sitePrep.days ?? 0) + sitePrep.padDays + sitePrep.roadDays : 0,
    // One reactor feeds the whole plant, and one fleet digs for it; solar arrays and tanks come with their train.
    sharedMassKg:
      excavation.fleetMassKg +
      Math.floor(params.nPrepExcavators) * params.excavatorMassKg +
      pad.massKg +
      road.massKg +
      (ridge === null ? 0 : ridge.result.linkMassKg) +
      (power.architecture === "nuclear" ? power.selectedPowerMassKg : 0),
    refuel: refuelOutput === null ? null : refuelOutput.refuel,
    landerSupply: makesLanderPropellant ? landerSupply : null,
    metalLandedSavedKgPerYear: metal.landedSavedKgPerYear
  });
  const construction = simulateConstruction(params, Math.max(0, production.slagKgPerDay - shopKgPerDay));
  const materials = materialLedger(params, production, ilmenite, shopKgPerDay);
  const warnings: Warning[] = [
    ...normalized.warnings,
    ...siteProfile.warnings,
    ...(mre ? electrolysis.warnings : []),
    ...cryo.warnings,
    ...power.warnings,
    ...(ridge === null ? [] : ridge.warnings),
    ...construction.warnings,
    ...sitePrepWarnings,
    ...landingPadWarnings(params, pad, gridPowerW),
    ...campaignWarnings,
    ...(refuelOutput === null ? [] : refuelOutput.warnings)
  ];

  if (materials.maxAbsResidualKgPerDay > 1e-6) {
    warnings.push({
      id: "material-balance",
      severity: "alarm",
      module: "materials",
      message: "A process-node material balance exceeds the conservation tolerance.",
      value: materials.maxAbsResidualKgPerDay,
      limit: 1e-6
    });
  }
  if (energyAccounting.maxAbsResidualW > 1e-6) {
    warnings.push({
      id: "energy-balance",
      severity: "alarm",
      module: "energy",
      message: "A process-node energy balance or grid allocation exceeds the conservation tolerance.",
      value: energyAccounting.maxAbsResidualW,
      limit: 1e-6
    });
  }
  if (mre && params.oxideModel) {
    const soil = feedSoil(params);
    const oxideSum =
      soil.oxideSiO2 + soil.oxideTiO2 + soil.oxideAl2O3 +
      soil.oxideFeO + soil.oxideMgO + soil.oxideCaO;
    if (Math.abs(oxideSum - 1) > 0.05) {
      warnings.push({
        id: "oxide-composition-sum",
        severity: "caution",
        module: "electrolysis",
        message: "Oxide fractions differ from unity by more than five percentage points; the model normalizes them.",
        value: oxideSum,
        limit: 1
      });
    }
  }

  return {
    site: params.site,
    production,
    energy: {
      secTotal_kWhPerKg,
      flows,
      gridPowerW,
      outpostPowerW,
      balances: energyAccounting.balances,
      maxAbsResidualW: energyAccounting.maxAbsResidualW,
      gridAllocationResidualW: energyAccounting.gridAllocationResidualW
    },
    excavation: {
      cuttingForceN: excavation.cuttingForceN,
      mechPowerW: excavation.mechPowerW,
      fleetMassKg: excavation.fleetMassKg,
      excavatorCount: excavation.excavatorCount,
      excavatorTripsPerDay: excavation.excavatorTripsPerDay,
      miningJPerKg: excavation.miningJPerKg,
      driveJPerKg: excavation.driveJPerKg,
      surfaceDriveW: excavation.surfaceDriveW,
      wheelDustReachM: excavation.wheelDustReachM,
      excavatorKgPerDay: excavation.excavatorKgPerDay,
      initialStripDays: excavation.initialStripDays,
      leanIceOutputFraction: excavation.leanIceOutputFraction,
      reactorEarthworkDays,
      soilMovedKgPerDay: excavation.soilMovedKgPerDay,
      overburdenKgPerDay: excavation.overburdenKgPerDay
    },
    electrolysis: {
      secElec_JPerKg: mre ? electrolysis.secElec_JPerKg : 0,
      secThermal_JPerKg: mre ? electrolysis.secThermal_JPerKg : 0,
      currentA: mre ? electrolysis.currentA : 0,
      reactorCount: mre ? electrolysis.reactorCount : 0,
      reactorKgPerDay: mre ? electrolysis.reactorKgPerDay : 0,
      shellLossW: mre ? electrolysis.shellLossW : 0,
      heatBalanceVoltageV: mre ? electrolysis.heatBalanceVoltageV : 0,
      cellVoltageV: mre ? electrolysis.cellVoltageV : params.Vcell,
      jLimit_APerM2: electrolysis.jLimit_APerM2,
      jOperating_APerM2: params.jOperating,
      meltViscosityPaS: electrolysis.meltViscosityPaS,
      drainVelocityMPerS: electrolysis.drainVelocityMPerS,
      xO2Effective: electrolysis.xO2Effective,
      soil: electrolysis.soil,
      currentEfficiency: electrolysis.currentEfficiency,
      oxideYield: electrolysis.oxideYield,
      reversibleVoltageV: electrolysis.reversibleVoltageV,
      activationOverpotentialV: electrolysis.activationOverpotentialV,
      ohmicOverpotentialV: electrolysis.ohmicOverpotentialV,
      concentrationOverpotentialV: electrolysis.concentrationOverpotentialV,
      unallocatedVoltageV: electrolysis.unallocatedVoltageV,
      voltageMarginV: electrolysis.voltageMarginV,
      electrodeAreaM2: electrolysis.electrodeAreaM2,
      currentUtilization: electrolysis.currentUtilization,
      electricalInputW: electrolysis.electricalInputW,
      chemicalPowerW: electrolysis.chemicalPowerW,
      modeledLossPowerW: electrolysis.modeledLossPowerW
    },
    thermal,
    cryo: {
      stream: cryo.stream,
      controlMode: cryo.controlMode,
      densityKgPerM3: cryo.densityKgPerM3,
      storageTemperatureK: cryo.storageTemperatureK,
      conditioningSecKWhPerKg: cryo.conditioningSecKWhPerKg,
      qLeakW: cryo.qLeakW,
      qRemovedW: cryo.qRemovedW,
      qResidualW: cryo.qResidualW,
      unmitigatedBoiloffKgPerDay: cryo.unmitigatedBoiloffKgPerDay,
      boiloffKgPerDay: cryo.boiloffKgPerDay,
      cryocoolerPowerW: cryo.cryocoolerPowerW,
      mliFlux_WPerM2: cryo.mliFlux_WPerM2,
      inventories: cryo.inventories,
      totalStorageMassKg: cryo.cryoMassKg,
      totalReserveVolumeM3: cryo.totalReserveVolumeM3,
      totalConditioningPowerW: cryo.totalConditioningPowerW
    },
    power: {
      architecture: power.architecture,
      solarMassKg: power.solarMassKg,
      nuclearMassKg: power.nuclearMassKg,
      solarArrayM2: power.solarArrayM2,
      arrayDustMgCm2: power.arrayDustMgCm2,
      arrayDustTransmittance: power.arrayDustTransmittance,
      radiatorM2: power.radiatorM2,
      radiatorMassKg: power.radiatorMassKg,
      radiatorEffectiveK: power.radiatorEffectiveK,
      shieldMassKg: power.shieldMassKg,
      cableMassKg: power.cableMassKg,
      cableLossW: power.cableLossW,
      cableVoltageV: power.cableVoltageV,
      converterLossW: power.converterLossW,
      converterRadiatorM2: power.converterRadiatorM2,
      converterRadiatorKg: power.converterRadiatorKg,
      terrainClearKm: power.terrainClearKm,
      radiatorHotK: power.radiatorHotK,
      converterOutputFraction: power.converterOutputFraction,
      cableRadiusToSkinDepth: power.cableRadiusToSkinDepth,
      reactorEarthworkKg: power.reactorEarthworkKg,
      stringFixedKg: power.stringFixedKg,
      reactorsInstalled: power.reactorsInstalled,
      reactorUnitKwe: power.reactorUnitKwe,
      outputWithReactorDown: power.outputWithReactorDown,
      stirlingUnits: power.stirlingUnits,
      horizonKm: power.horizonKm,
      fissionThermalW: power.fissionThermalW,
      nuclearSpecificKgPerKw: power.nuclearSpecificKgPerKw,
      pCritW: power.pCritW,
      pCritDynamicW: power.pCritDynamicW,
      solarSlopeKgPerKw: power.solarSlopeKgPerKw,
      craterCableKg: power.craterCableKg,
      craterCableLossW: power.craterCableLossW,
      craterCableV: power.craterCableV,
      beamHardwareKg: power.beamHardwareKg,
      beamReceiverM2: power.beamReceiverM2,
      beamLinks: power.beamLinks,
      beamedFloorPowerW: power.beamedFloorPowerW,
      beamDeliveryMarginW: power.beamDeliveryMarginW,
      solarDeliveredCapacityW: power.solarDeliveredCapacityW,
      solarArrayRatio: power.solarArrayRatio,
      solarStorageHours: power.solarStorageHours,
      solarStorageKg: power.solarStorageKg,
      siteDayHours: power.siteDayHours,
      siteNightHours: power.siteNightHours,
      siteProfile: power.siteProfile
    },
    logistics,
    campaign,
    refuel: refuelOutput === null ? null : refuelOutput.refuel,
    haul,
    metal,
    depot,
    ilmenite,
    materials,
    construction,
    ridgePlant: ridge === null ? null : ridge.result,
    sitePrep,
    dose: simulateDose(params),
    warnings
  };
}

interface EnergyLine {
  from: string;
  to: string;
  jPerKg: number;
}

interface ProductionState {
  targetKgPerDay: number;
  regolithKgPerDay: number;
  slagKgPerDay: number;
  o2KgPerDay: number;
  waterKgPerDay: number;
  grossH2KgPerDay: number;
  h2KgPerDay: number;
  co2ImportedKgPerDay: number;
  ch4KgPerDay: number;
  waterRecycleKgPerDay: number;
  propellantKgPerDay: number;
  excessO2KgPerDay: number;
}

interface ActiveElectrolysis {
  secElec_JPerKg: number;
  secThermal_JPerKg: number;
  secParasitic_JPerKg: number;
}

interface ActiveSabatier {
  secWaterElectrolysis_JPerKg: number;
  grossH2KgPerDay: number;
  h2UnreactedKgPerDay: number;
  o2KgPerDay: number;
  co2ImportedKgPerDay: number;
  ch4KgPerDay: number;
  waterRecycleKgPerDay: number;
}

/** Oxygen and fuel burnable at mixture ratio O/F; the scarcer side sets it. */
function usablePropellantKgPerDay(o2KgPerDay: number, fuelKgPerDay: number, mixtureRatio: number): number {
  return Math.min(o2KgPerDay, mixtureRatio * fuelKgPerDay) + Math.min(fuelKgPerDay, o2KgPerDay / mixtureRatio);
}

function productionState(
  params: SimParams,
  regolithPerKgProduct: number,
  sabatier: ActiveSabatier | null,
  propellant: WaterElectrolysisOutput | null,
  reducesIlmenite: boolean
): ProductionState {
  const regolithKgPerDay = params.targetKgPerDay * regolithPerKgProduct;
  if (params.site !== "polar") {
    return {
      targetKgPerDay: params.targetKgPerDay,
      regolithKgPerDay,
      // Ilmenite reduction leaves granular tailings and spent solids, not a
      // castable melt.
      slagKgPerDay: reducesIlmenite ? 0 : regolithKgPerDay - params.targetKgPerDay,
      o2KgPerDay: params.targetKgPerDay,
      waterKgPerDay: 0,
      grossH2KgPerDay: 0,
      h2KgPerDay: 0,
      co2ImportedKgPerDay: 0,
      ch4KgPerDay: 0,
      waterRecycleKgPerDay: 0,
      propellantKgPerDay: 0,
      excessO2KgPerDay: 0
    };
  }

  if (propellant !== null) {
    // Electrolysis gives O/F 7.94 by mass, richer than any vehicle mixture
    // ratio in range, so hydrogen sets the usable propellant and the rest of
    // the oxygen is surplus.
    const oxidizerKgPerDay = Math.min(propellant.o2KgPerDay, params.mixtureRatio * propellant.grossH2KgPerDay);
    return {
      targetKgPerDay: params.targetKgPerDay,
      regolithKgPerDay,
      slagKgPerDay: 0,
      o2KgPerDay: propellant.o2KgPerDay,
      waterKgPerDay: params.targetKgPerDay,
      grossH2KgPerDay: propellant.grossH2KgPerDay,
      h2KgPerDay: propellant.grossH2KgPerDay,
      co2ImportedKgPerDay: 0,
      ch4KgPerDay: 0,
      waterRecycleKgPerDay: 0,
      propellantKgPerDay: usablePropellantKgPerDay(propellant.o2KgPerDay, propellant.grossH2KgPerDay, params.mixtureRatio),
      excessO2KgPerDay: propellant.o2KgPerDay - oxidizerKgPerDay
    };
  }

  return {
    targetKgPerDay: params.targetKgPerDay,
    regolithKgPerDay,
    slagKgPerDay: 0,
    o2KgPerDay: sabatier === null ? 0 : sabatier.o2KgPerDay,
    waterKgPerDay: params.targetKgPerDay,
    grossH2KgPerDay: sabatier === null ? 0 : sabatier.grossH2KgPerDay,
    h2KgPerDay: sabatier === null ? 0 : sabatier.h2UnreactedKgPerDay,
    co2ImportedKgPerDay: sabatier === null ? 0 : sabatier.co2ImportedKgPerDay,
    ch4KgPerDay: sabatier === null ? 0 : sabatier.ch4KgPerDay,
    waterRecycleKgPerDay: sabatier === null ? 0 : sabatier.waterRecycleKgPerDay,
    propellantKgPerDay: 0,
    excessO2KgPerDay: 0
  };
}

// A refuelled lander or a depot tanker loads a whole flight at once, so the LOX and fuel stores
// must hold at least one sortie's oxidizer and fuel. A one-stream storage
// what-if holds the plant's whole product, whatever its stream: the sortie's
// oxygen, and its fuel too where the plant makes it.
function storageDemands(params: SimParams, production: ProductionState, sortie: Pick<SortiePropellant, "oxidizerKg" | "fuelKg"> | null): StorageDemand[] {
  const demands = baseStorageDemands(params, production);
  if (sortie === null) return demands;
  if (params.storageStream !== "auto") {
    const productLoadKg = makesLanderFuel(params) ? sortie.oxidizerKg + sortie.fuelKg : sortie.oxidizerKg;
    return demands.map((demand) => ({ ...demand, minInventoryKg: productLoadKg }));
  }
  const fuelStream = params.landerFuel === "methane" ? "lch4" : "lh2";
  return demands.map((demand) =>
    demand.role === "product" && (demand.stream === "lox" || demand.stream === fuelStream)
      ? { ...demand, minInventoryKg: demand.stream === "lox" ? sortie.oxidizerKg : sortie.fuelKg }
      : demand
  );
}

function baseStorageDemands(params: SimParams, production: ProductionState): StorageDemand[] {
  if (params.storageStream !== "auto") {
    return [{
      id: "selected-primary",
      stream: params.storageStream,
      role: params.storageStream === "custom" ? "custom" : "product",
      rateKgPerDay: params.targetKgPerDay
    }];
  }
  if (params.site !== "polar") {
    return [{ id: "oxygen-product", stream: "lox", role: "product", rateKgPerDay: production.o2KgPerDay }];
  }
  if (!params.enableSabatier && params.polarProduct === "propellant") {
    return [
      { id: "water-feed-buffer", stream: "water-ice", role: "buffer", rateKgPerDay: production.waterKgPerDay },
      { id: "oxygen-product", stream: "lox", role: "product", rateKgPerDay: production.o2KgPerDay },
      { id: "hydrogen-product", stream: "lh2", role: "product", rateKgPerDay: production.h2KgPerDay }
    ];
  }
  if (!params.enableSabatier) {
    return [{ id: "water-product", stream: "water-ice", role: "product", rateKgPerDay: production.waterKgPerDay }];
  }
  return [
    { id: "water-feed-buffer", stream: "water-ice", role: "buffer", rateKgPerDay: production.waterKgPerDay },
    { id: "oxygen-product", stream: "lox", role: "product", rateKgPerDay: production.o2KgPerDay },
    { id: "hydrogen-product", stream: "lh2", role: "product", rateKgPerDay: production.h2KgPerDay },
    { id: "methane-product", stream: "lch4", role: "product", rateKgPerDay: production.ch4KgPerDay },
    { id: "carbon-dioxide-feed", stream: "co2-feed", role: "feed", rateKgPerDay: production.co2ImportedKgPerDay }
  ];
}

function energyLineItems(
  params: SimParams,
  secExcavation_JPerKg: number,
  electrolysis: ActiveElectrolysis,
  secSub_JPerKg: number | null,
  heaterLoss_JPerKg: number | null,
  conditioningSecKWhPerKg: number,
  cryocoolerPowerW: number,
  waterElectrolysis: Pick<WaterElectrolysisOutput, "secWaterElectrolysis_JPerKg"> | null,
  ilmenite: IlmeniteResult | null,
  tankerW: number
): EnergyLine[] {
  const mdotProduct_kgPerS = params.targetKgPerDay / SECONDS_PER_DAY;
  const cryoJPerKg =
    conditioningSecKWhPerKg * J_PER_KWH +
    (mdotProduct_kgPerS > 0 ? cryocoolerPowerW / mdotProduct_kgPerS : 0);

  if (ilmenite !== null) {
    return [
      { from: "mine", to: "beneficiation", jPerKg: secExcavation_JPerKg },
      { from: "beneficiation", to: "reduction", jPerKg: ilmenite.secBeneficiation_JPerKg },
      { from: "reduction", to: "electrolysis", jPerKg: ilmenite.secSensible_JPerKg + ilmenite.secReaction_JPerKg },
      { from: "reduction", to: "parasitic", jPerKg: ilmenite.secReactorLoss_JPerKg },
      { from: "electrolysis", to: "product", jPerKg: ilmenite.secWaterElectrolysis_JPerKg },
      { from: "cryo", to: "product", jPerKg: cryoJPerKg }
    ];
  }

  if (params.site !== "polar") {
    return [
      { from: "mine", to: "melt", jPerKg: secExcavation_JPerKg },
      { from: "melt", to: "electrolysis", jPerKg: electrolysis.secThermal_JPerKg },
      { from: "electrolysis", to: "product", jPerKg: electrolysis.secElec_JPerKg },
      { from: "electrolysis", to: "parasitic", jPerKg: electrolysis.secParasitic_JPerKg },
      { from: "cryo", to: "product", jPerKg: cryoJPerKg }
    ];
  }

  const sublimationJPerKg = secSub_JPerKg === null ? 0 : secSub_JPerKg;
  const lines: EnergyLine[] = [
    { from: "mine", to: "sublimation", jPerKg: secExcavation_JPerKg },
    { from: "sublimation", to: "product", jPerKg: sublimationJPerKg },
    {
      from: "sublimation",
      to: "parasitic",
      jPerKg: (heaterLoss_JPerKg ?? 0) + params.fDistill * sublimationJPerKg
    },
    { from: "cryo", to: "product", jPerKg: cryoJPerKg }
  ];

  if (waterElectrolysis !== null) {
    lines.push({
      from: "electrolysis",
      to: "product",
      jPerKg: waterElectrolysis.secWaterElectrolysis_JPerKg
    });
  }

  if (tankerW > 0) {
    lines.push({ from: "tankers", to: "product", jPerKg: tankerW / mdotProduct_kgPerS });
  }

  return lines;
}

/** A named ridge's light over one step of its record, on ground that cools with it. */
function ridgePoint(spans: Parameters<typeof meanLight>[0], hour: number, stepHours: number, ground: GroundTemperatures): PolarProfilePoint {
  const illumination = meanLight(spans, hour, hour + stepHours);
  return {
    hour,
    illumination,
    receiverVisibility: 1,
    surfaceTemperatureK: ground.coldestK + (ground.warmestK - ground.coldestK) * illumination
  };
}

/**
 * Sample one or more lunar day/night cycles from the steady-state simulation.
 * A named ridge plays the lunar day that holds its year's hardest spell.
 * Time is in hours; powers are W; tank inventory is kg; production/boil-off are kg/day.
 */
export function simulateTimeseries(
  input: Partial<SimParams> = {},
  opts: Partial<TimeseriesOptions> = {},
  simulationOptions: SimulationOptions = {}
): TimeseriesResult {
  const params = normalizeParams(input).params;
  const result = simulate(params, simulationOptions);
  const cycles = Math.max(1, Math.trunc(opts.cycles ?? 1));
  const samplesPerCycle = Math.max(2, Math.trunc(opts.samplesPerCycle ?? 96));
  const tDay = result.power.siteDayHours;
  const ground = groundTemperatures(params);
  const tNight = result.power.siteNightHours;
  const profile = result.power.siteProfile;
  const ridge = profile.mode === "record" ? measuredRidge(params) : null;
  const month = ridge === null ? null : ridgeMonth(ridge);
  const spans = ridge === null ? profileSpans(profile) : ridgeLightSpans(ridge);
  const cycleHours = month !== null ? month.hours : params.site !== "equatorial" ? profile.cycleHours : tDay + tNight;
  const steps = cycles * samplesPerCycle;
  const dtHours = cycleHours / samplesPerCycle;
  const loadNominalW = result.energy.gridPowerW;
  const pArrayW = result.power.solarDeliveredCapacityW;
  const reserveSoC = 1 - params.DoD;
  const { roundTrip } = nightStore(params);
  const netProductionNominalKgPerDay = Math.max(0, result.production.targetKgPerDay - result.cryo.boiloffKgPerDay);
  const points = [];
  let deliveredWh = 0;
  const storageCapacityWh = Math.max(1e-9, loadNominalW * result.power.solarStorageHours / (params.DoD * params.etaDischarge));
  // A real record may still be refilling its store when the sampled stretch opens.
  let batterySoC = 1;
  if (result.power.architecture === "solar" && profile.mode !== "scalar") {
    const { shortfallHours } = walkStore(spans, result.power.solarArrayRatio, roundTrip, month?.startHour ?? 0);
    batterySoC = Math.max(reserveSoC, 1 - loadNominalW * shortfallHours / params.etaDischarge / storageCapacityWh);
  }
  let tankFillKg = 0;
  const requestedWh = loadNominalW * steps * dtHours;

  for (let step = 0; step <= steps; step += 1) {
    const tHours = step * dtHours;
    const inCycle = tHours % cycleHours;
    const profilePoint = month !== null
      ? ridgePoint(spans, month.startHour + inCycle, dtHours, ground)
      : params.site !== "equatorial"
      ? samplePolarProfile(profile, inCycle)
      : {
          hour: inCycle,
          illumination: inCycle < tDay ? 1 : 0,
          receiverVisibility: 1,
          surfaceTemperatureK: inCycle < tDay ? ground.warmestK : ground.coldestK
        };
    const daylight = profilePoint.illumination > 0.05;
    let solarOutputW = 0;
    let loadW = loadNominalW;

    if (result.power.architecture === "solar") {
      solarOutputW = pArrayW * profilePoint.illumination * profilePoint.receiverVisibility;
      if (step < steps) {
        const netW = solarOutputW - loadNominalW;
        if (netW >= 0) {
          batterySoC = Math.min(1, batterySoC + netW * dtHours * roundTrip / storageCapacityWh);
        } else {
          const availableWh = Math.max(0, batterySoC - reserveSoC) * storageCapacityWh;
          const requiredWh = -netW * dtHours / params.etaDischarge;
          if (availableWh + 1e-9 >= requiredWh) {
            batterySoC = Math.max(reserveSoC, batterySoC - requiredWh / storageCapacityWh);
          } else {
            const batteryDeliveredW = availableWh * params.etaDischarge / dtHours;
            loadW = Math.max(0, Math.min(loadNominalW, solarOutputW + batteryDeliveredW));
            batterySoC = reserveSoC;
          }
        }
      }
    } else {
      solarOutputW = 0;
      batterySoC = 1;
    }

    if (step < steps) {
      deliveredWh += loadW * dtHours;
    }

    const loadFraction = loadNominalW > 0 ? loadW / loadNominalW : 1;
    const netProductionKgPerDay = netProductionNominalKgPerDay * loadFraction;
    points.push({
      tHours,
      daylight,
      solarOutputW,
      loadW,
      batterySoC,
      tankFillKg,
      boiloffKgPerDay: result.cryo.boiloffKgPerDay,
      netProductionKgPerDay,
      illumination: profilePoint.illumination,
      receiverVisibility: profilePoint.receiverVisibility,
      surfaceTemperatureK: profilePoint.surfaceTemperatureK,
      sunFromEarthDeg: ridge === null || month === null ? null : ridgeSunFromEarthDeg(ridge, month.startHour + inCycle)
    });
    if (step < steps) {
      tankFillKg = Math.max(0, tankFillKg + netProductionKgPerDay * dtHours / 24);
    }
  }

  const minSoC = points.reduce((minimum, point) => Math.min(minimum, point.batterySoC), 1);
  const tankPeakKg = points.reduce((maximum, point) => Math.max(maximum, point.tankFillKg), 0);
  const dutyCycle = loadNominalW > 0 ? deliveredWh / requestedWh : 1;
  const curtailedRaw = Math.max(0, 1 - dutyCycle);
  const curtailedFraction = curtailedRaw < 1e-12 ? 0 : curtailedRaw;

  return {
    points,
    summary: {
      minSoC,
      dutyCycle,
      tankPeakKg,
      curtailedFraction
    }
  };
}

function evaluationPowerStrategy(
  evaluation: Pick<SiteDesignEvaluation, "powerStrategy">
): PowerStrategy {
  return evaluation.powerStrategy === "solar" ||
    evaluation.powerStrategy === "nuclear"
    ? evaluation.powerStrategy
    : "auto";
}

/**
 * Compile and evaluate a persisted custom-site graph without consulting
 * rendering or editor state. The steady-state result remains the continuously
 * sized requirement; achievable output is gated by design validity.
 */
export function evaluateSiteDesign(
  design: SiteDesignDocument
): SiteDesignEvaluation {
  const compiled = compileSiteDesign(design);
  const requiredResult = simulate(compiled.effectiveParams, {
    powerStrategy: evaluationPowerStrategy(compiled)
  });
  const plan = evaluateSiteInstallation(compiled, requiredResult);
  const designWarnings: Warning[] = plan.evaluation.findings.map((finding) => ({
    id: `site-design:${finding.id}`,
    severity: finding.severity === "error"
      ? "alarm"
      : finding.severity,
    module: "site-design",
    message: finding.message,
    value: plan.evaluation.achievableOutputKgPerDay,
    limit: plan.evaluation.plannedTargetKgPerDay
  }));
  const baseResult = {
    ...requiredResult,
    warnings: [...requiredResult.warnings, ...designWarnings]
  };
  const achievedResult = (
    plan.evaluation.topologyValid &&
    plan.evaluation.achievableOutputKgPerDay > 0
  )
    ? simulate({
        ...plan.evaluation.effectiveParams,
        targetKgPerDay: plan.evaluation.achievableOutputKgPerDay
      }, plan.achievedSimulationOptions)
    : requiredResult;
  return {
    ...plan.evaluation,
    baseResult,
    achievedResult: {
      ...achievedResult,
      warnings: [...achievedResult.warnings, ...designWarnings]
    }
  };
}

function siteEvaluationSimulationOptions(
  evaluation: SiteDesignEvaluation
): SimulationOptions {
  return {
    powerStrategy: evaluationPowerStrategy(evaluation),
    supplementalLoads: [
      ...(evaluation.spatial.transportPowerW > 0
        ? [{
            id: "route-transport",
            label: "Granular route transport",
            powerW: evaluation.spatial.transportPowerW,
            disposition: "useful" as const
          }]
        : []),
      ...(evaluation.spatial.cableLossW > 0
        ? [{
            id: "power-distribution-loss",
            label: "Site power distribution loss",
            powerW: evaluation.spatial.cableLossW,
            disposition: "loss" as const
          }]
        : [])
    ],
    supplementalMasses: evaluation.spatial.cableMassKg > 0
      ? [{
          subsystem: "site power cabling",
          massKg: evaluation.spatial.cableMassKg
        }]
      : []
  };
}

/**
 * Apply the custom topology gate to the transient operating profile. A broken
 * graph may still expose the required steady-state design for diagnosis, but
 * it carries no operating load or production through the timeseries.
 */
export function simulateSiteDesignTimeseries(
  design: SiteDesignDocument,
  opts: Partial<TimeseriesOptions> = {}
): TimeseriesResult {
  const evaluation = evaluateSiteDesign(design);
  const timeseries = simulateTimeseries(
    {
      ...evaluation.effectiveParams,
      targetKgPerDay: evaluation.topologyValid
        ? evaluation.achievableOutputKgPerDay
        : evaluation.plannedTargetKgPerDay
    },
    opts,
    siteEvaluationSimulationOptions(evaluation)
  );
  if (
    evaluation.topologyValid &&
    evaluation.achievableOutputKgPerDay > 0
  ) {
    return timeseries;
  }
  const sourceAvailable =
    evaluation.powerStrategy !== "unavailable" &&
    evaluation.powerStrategy !== "conflict";
  return {
    points: timeseries.points.map((point) => ({
      ...point,
      solarOutputW: sourceAvailable ? point.solarOutputW : 0,
      loadW: 0,
      batterySoC: 1,
      tankFillKg: 0,
      boiloffKgPerDay: 0,
      netProductionKgPerDay: 0
    })),
    summary: {
      minSoC: 1,
      dutyCycle: 0,
      tankPeakKg: 0,
      curtailedFraction: 1
    }
  };
}

/**
 * Deterministically sample Gaussian relative parameter uncertainty with splitmix64
 * and return percentile bands for the headline steady-state KPIs.
 */
export function sampleUncertainty(
  base: Partial<SimParams>,
  spec: UncertaintySpec[],
  opts: { n: number; seed: number }
): UncertaintyResult {
  const n = Math.max(1, Math.trunc(opts.n));
  const rng = new SplitMix64(opts.seed);
  const baseParams = normalizeParams(base).params;
  const samples: Record<keyof UncertaintyResult, number[]> = {
    plantMassThroughputDays: [],
    secTotal: [],
    nMissions: [],
    leverageL: []
  };

  for (let i = 0; i < n; i += 1) {
    const params: Partial<SimParams> = { ...baseParams };
    for (const item of spec) {
      const baseValue = baseParams[item.key];
      if (typeof baseValue !== "number" || !Number.isFinite(baseValue)) {
        continue;
      }
      const rel = Number.isFinite(item.rel) ? item.rel : 0;
      const sampled = baseValue * (1 + rel * rng.gaussian());
      (params as Record<string, unknown>)[item.key] = sampled;
    }
    const result = simulate(params);
    samples.plantMassThroughputDays.push(result.logistics.plantMassThroughputDays);
    samples.secTotal.push(result.energy.secTotal_kWhPerKg);
    samples.nMissions.push(result.logistics.nMissions);
    samples.leverageL.push(result.logistics.leverageL);
  }

  return {
    plantMassThroughputDays: summarize(samples.plantMassThroughputDays),
    secTotal: summarize(samples.secTotal),
    nMissions: summarize(samples.nMissions),
    leverageL: summarize(samples.leverageL)
  };
}

/** Bisection stops once the bracket is this narrow relative to its top [1]. */
const SIZING_REL_TOL = 1e-12;
/** A guard on the bisection; one grid step needs about 40 halvings. */
const SIZING_MAX_STEPS = 200;
/** Log-spaced sizes scanned across the target's bounds, about 13% apart. */
const SIZING_GRID_STEPS = 64;

/**
 * Size the plant to its refuelling demand: the smallest target at which every
 * component the plant makes meets the lander's demand for it, so the plant
 * supplies all the demand it can and Earth only what the plant cannot make.
 * Each component's coverage is its supply after storage losses and downtime
 * over its demand; the plant is sized where the smaller coverage reaches 1.
 * A larger plant only adds product the lander does not burn. Water splits
 * richer in oxygen than the lander burns it, so a plant sized to its hydrogen
 * leaves oxygen over.
 *
 * Coverage need not rise with the target: under a capacity-limited cooler the
 * stores can outgrow the cooler and boil off all their hydrogen, so a plant
 * that meets the demand can sit below a larger one that cannot. The solver
 * scans a log grid over the target's bounds for the first size that meets the
 * demand, then bisects inside that step. Where the coverage rises and turns
 * over between grid sizes, a golden-section search finds the peak, which can
 * meet the demand in a window narrower than a grid step. It returns the
 * bracket's low end, short by under a part in 1e12, so float noise never shows
 * as surplus. When no size meets the demand it returns the one that comes
 * closest, marked "unmet". Returns null when no demand applies.
 */
export function sizeToDemand(input: Partial<SimParams>): DemandSizing | null {
  const params = normalizeParams(input).params;
  type Component = "oxygen" | "fuel";
  type Coverage = Record<Component, number>;
  const coverage = (targetKgPerDay: number): Coverage | null => {
    const refuel = simulate({ ...params, targetKgPerDay }).refuel;
    if (refuel === null) return null;
    return {
      oxygen: refuel.demandO2KgPerDay > 0 ? refuel.supplyO2KgPerDay / refuel.demandO2KgPerDay : 0,
      fuel: refuel.demandFuelKgPerDay > 0 ? refuel.supplyFuelKgPerDay / refuel.demandFuelKgPerDay : 0
    };
  };

  const min: number = PARAM_META.targetKgPerDay.min;
  const max: number = PARAM_META.targetKgPerDay.max;
  const lowCover = coverage(min);
  if (lowCover === null) return null;
  // The components the plant makes, from its mode: always oxygen, and the fuel
  // where it makes the lander's. Not from what is delivered: a store that boils
  // off all its hydrogen still owes it.
  const made: Component[] = makesLanderFuel(params) ? ["oxygen", "fuel"] : ["oxygen"];
  const scarcer = (cover: Coverage): Component => made.reduce((last, component) => (cover[component] < cover[last] ? component : last));
  const limiting = (cover: Coverage): DemandSizing["limitedBy"] => (scarcer(cover) === "fuel" ? params.landerFuel : "oxygen");
  const covered = (cover: Coverage): number => cover[scarcer(cover)];

  if (covered(lowCover) >= 1) return { targetKgPerDay: min, limitedBy: limiting(lowCover), bound: "min" };

  // Log-spaced sizes across the bounds, evaluated as the scan reaches them.
  const sizes = Array.from({ length: SIZING_GRID_STEPS + 1 }, (_, index) =>
    index === 0 ? min : index === SIZING_GRID_STEPS ? max : min * (max / min) ** (index / SIZING_GRID_STEPS)
  );
  const covers: number[] = [covered(lowCover)];
  const coverAt = (index: number): number => {
    while (covers.length <= index) covers.push(covered(coverage(sizes[covers.length]!)!));
    return covers[index]!;
  };
  const coveredAt = (size: number): number => covered(coverage(size)!);
  // The smallest size meeting the demand between a size that falls short and one that meets it.
  const bisect = (short: number, meets: number): DemandSizing => {
    let low = short;
    let high = meets;
    for (let step = 0; step < SIZING_MAX_STEPS && high - low > high * SIZING_REL_TOL; step += 1) {
      const middle = (low + high) / 2;
      if (coveredAt(middle) >= 1) high = middle;
      else low = middle;
    }
    return { targetKgPerDay: low, limitedBy: limiting(coverage(low)!), bound: "within" };
  };

  // The size that comes closest, in case none meets the demand; ties go to the larger.
  let best = { size: min, cover: covers[0]! };
  const consider = (size: number, cover: number): void => {
    if (cover >= best.cover) best = { size, cover };
  };
  for (let index = 0; index <= SIZING_GRID_STEPS; index += 1) {
    const cover = coverAt(index);
    consider(sizes[index]!, cover);
    if (cover >= 1) return bisect(sizes[index - 1]!, sizes[index]!);
    // A rise that turns over between grid sizes can peak above 1 unseen: a
    // capacity-limited cooler's stores outgrow it and the coverage falls away.
    const left = index > 0 ? covers[index - 1]! : -Infinity;
    const right = index < SIZING_GRID_STEPS ? coverAt(index + 1) : -Infinity;
    if (cover > 0 && cover > left && cover >= right) {
      const from = sizes[Math.max(0, index - 1)]!;
      const peak = goldenPeak(coveredAt, from, sizes[Math.min(SIZING_GRID_STEPS, index + 1)]!);
      consider(peak.size, peak.cover);
      if (peak.cover >= 1) return bisect(from, peak.size);
    }
  }
  return { targetKgPerDay: best.size, limitedBy: limiting(coverage(best.size)!), bound: "unmet" };
}

/** Golden-section steps; two grid steps narrow to under a part in 1e12. */
const GOLDEN_STEPS = 60;
const GOLDEN_RATIO = (Math.sqrt(5) - 1) / 2;

/** The highest value of a single-peaked function between two sizes, by golden-section search. */
function goldenPeak(value: (size: number) => number, from: number, to: number): { size: number; cover: number } {
  let a = from;
  let b = to;
  let c = b - GOLDEN_RATIO * (b - a);
  let d = a + GOLDEN_RATIO * (b - a);
  let valueC = value(c);
  let valueD = value(d);
  for (let step = 0; step < GOLDEN_STEPS; step += 1) {
    if (valueC >= valueD) {
      b = d;
      d = c;
      valueD = valueC;
      c = b - GOLDEN_RATIO * (b - a);
      valueC = value(c);
    } else {
      a = c;
      c = d;
      valueC = valueD;
      d = a + GOLDEN_RATIO * (b - a);
      valueD = value(d);
    }
  }
  return valueC >= valueD ? { size: c, cover: valueC } : { size: d, cover: valueD };
}

const U64_MASK = (1n << 64n) - 1n;
const DOUBLE_UNIT = 9007199254740992;

class SplitMix64 {
  private state: bigint;

  constructor(seed: number) {
    this.state = BigInt.asUintN(64, BigInt(Math.trunc(seed)));
  }

  nextDouble(): number {
    const bits = this.nextU64() >> 11n;
    return Number(bits) / DOUBLE_UNIT;
  }

  gaussian(): number {
    const u1 = Math.max(this.nextDouble(), Number.MIN_VALUE);
    const u2 = this.nextDouble();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  private nextU64(): bigint {
    this.state = (this.state + 0x9e3779b97f4a7c15n) & U64_MASK;
    let z = this.state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & U64_MASK;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & U64_MASK;
    return (z ^ (z >> 31n)) & U64_MASK;
  }
}

function summarize(values: number[]): UncertaintyBand {
  const sorted = values.slice().sort((a, b) => a - b);
  const total = values.reduce((sum, value) => sum + value, 0);
  return {
    p10: percentile(sorted, 0.1),
    p50: percentile(sorted, 0.5),
    p90: percentile(sorted, 0.9),
    mean: total / values.length
  };
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 1) {
    return sorted[0]!;
  }
  const rank = (sorted.length - 1) * p;
  const lower = Math.floor(rank);
  const upper = Math.ceil(rank);
  const lowerValue = sorted[lower]!;
  const upperValue = sorted[upper]!;
  return lowerValue + (upperValue - lowerValue) * (rank - lower);
}
