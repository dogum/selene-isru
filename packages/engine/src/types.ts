/** "ridge" is the Moon Base: a sunlit polar ridge outpost whose plant makes oxygen from the soil. */
export type SiteMode = "equatorial" | "polar" | "ridge";
export type PowerArchitecture = "solar" | "nuclear";
export type PowerStrategy = "auto" | PowerArchitecture;
export type DeploymentManifest = "dedicated" | "shared";
export type DeliveryLander = "expendable" | "refuelled";
export type PolarProduct = "water" | "propellant";
/** The whole plant on the crater floor, or the mine there and the processing plant on the ridge. */
export type PolarLayout = "crater" | "ridge";
/** How the ridge layout powers its mine. */
export type MinePower = "beam" | "cable" | "reactor";
/** how solar power reaches a plant on the crater floor */
export type CraterSupply = "beam" | "cable";
/** what carries a solar plant through the dark */
export type StorageType = "fuelCell" | "battery";
/** whose reactor masses a fission plant uses */
export type FissionMassBasis = "megawatt" | "nearTerm";
export type RefuelDemand = "none" | "lander" | "depot";
export type LanderFuel = "hydrogen" | "methane";
export type EquatorialProcess = "mre" | "ilmenite";
export type IlmeniteFeed = "soil" | "basalt";
export type FissionConverter = "brayton" | "stirling" | "thermoelectric";
/** Site works before the first product, or alongside production on the fleet's spare capacity. */
export type FillSource = "regolith" | "tailings";
export type HaulRoadSurface = "none" | "graded";
export type SitePrepTiming = "before" | "alongside";
/** Outer ring of a reusable landing pad; the inner disc is always sintered. */
export type PadMethod = "sintered" | "polymer" | "gravel";

/** Where the Moon Base stands: a ridge with measured terrain, or "manual" sunlight. */
/** The soil a molten regolith plant is fed: the site's own, a named one, or hand-set oxides. */
export type SoilType = "site" | "lowTiMare" | "highTiMare" | "highlands" | "custom";
export type RidgeLocation =
  | "manual"
  | "connecting-ridge"
  | "shackleton-rim"
  | "peak-near-shackleton"
  | "de-gerlache-rim"
  | "leibnitz-beta"
  | "malapert-massif";
export type FissionSiting = "surface" | "terrain" | "berm" | "buried";
export type CableForm = "dc" | "ac";
export type PowerStrings = "4x25" | "2x50" | "4x50" | "2x100" | "3x50" | "1x100";
export type WarningSeverity = "info" | "caution" | "alarm";
export type StorageStreamSelection = "auto" | "lox" | "water-ice" | "liquid-water" | "lh2" | "lch4" | "co2-feed" | "custom";
export type ResolvedStorageStream = Exclude<StorageStreamSelection, "auto">;
export type CryoControlMode = "zero-boiloff" | "passive" | "capacity-limited";
/** A ridge whose ground and light come from NASA's maps. */
export type MareSiteId = "apollo-11" | "apollo-12" | "apollo-15" | "apollo-17";
export type MareLocation = "manual" | MareSiteId;
export type MeasuredRidge = Exclude<RidgeLocation, "manual">;

export type PolarProfileMode = "scalar" | "profile";

export interface Warning {
  id: string;
  severity: WarningSeverity;
  module: string;
  message: string;
  value: number;
  limit: number;
}

export interface FlowEdge {
  from: string;
  to: string;
  /** [kWh/kg product] */
  kWhPerKg: number;
}

export interface ManifestRow {
  subsystem: string;
  /** [kg] */
  massKg: number;
}

export interface MaterialFlow {
  material: string;
  from: string;
  to: string;
  /** [kg/day] */
  kgPerDay: number;
}

export interface ProcessBalance {
  id: string;
  label: string;
  /** [kg/day] */
  massInKgPerDay: number;
  /** [kg/day] */
  massOutKgPerDay: number;
  /** mass-in minus mass-out [kg/day] */
  residualKgPerDay: number;
}

export interface StorageInventory {
  id: string;
  stream: ResolvedStorageStream;
  role: "product" | "feed" | "buffer" | "custom";
  /** [kg/day] */
  rateKgPerDay: number;
  /** [kg] */
  reserveInventoryKg: number;
  /** [m^3] */
  volumeM3: number;
  /** [kg] */
  storageMassKg: number;
  /** liquefaction hardware for a liquefied product [kg] */
  liquefierMassKg: number;
  /** [kg/m^3] */
  densityKgPerM3: number;
  /** [K] */
  storageTemperatureK: number;
  /** [kWh/kg] */
  conditioningSecKWhPerKg: number;
  /** [W] */
  conditioningPowerW: number;
  /** [W] */
  qLeakW: number;
  /** [W] */
  qRemovedW: number;
  /** [W] */
  qResidualW: number;
  /** [kg/day] */
  unmitigatedLossKgPerDay: number;
  /** [kg/day] */
  actualLossKgPerDay: number;
}

export interface EnergyProcessBalance {
  id: string;
  label: string;
  /** modeled electrical/process input [W] */
  electricalInputW: number;
  /** heat or chemical energy entering across the node boundary [W] */
  coupledInputW: number;
  /** useful duty or stored chemical/thermal rate [W] */
  usefulOutputW: number;
  /** rejected heat and modeled losses [W] */
  rejectedHeatW: number;
  /** retained inventory or state-energy rate [W] */
  accumulationW: number;
  /** inputs minus outputs [W] */
  residualW: number;
}

export interface PolarProfilePoint {
  /** elapsed profile hour; points must be strictly increasing */
  hour: number;
  /** normalized array illumination [0..1] */
  illumination: number;
  /** normalized beam receiver visibility [0..1] */
  receiverVisibility: number;
  /** local surface temperature [K] */
  surfaceTemperatureK: number;
}

export interface PolarProfileSummary {
  /** "record" is a named ridge's own year, kept in RIDGE_LIGHT; its points stay empty */
  mode: PolarProfileMode | "record";
  name: string;
  /** [h] */
  cycleHours: number;
  averageIllumination: number;
  averageReceiverVisibility: number;
  /** cycle average of illumination * receiver visibility */
  averageDeliveredFraction: number;
  /** [h] */
  longestShadowHours: number;
  /** [h] */
  longestReceiverOutageHours: number;
  /** [K] */
  minimumSurfaceTemperatureK: number;
  /** [K] */
  maximumSurfaceTemperatureK: number;
  points: PolarProfilePoint[];
}

export interface OxideYield {
  oxide: string;
  /** [kg O2/kg regolith] */
  o2KgPerKg: number;
  decomposed: boolean;
}

export interface ParamMeta {
  value: number | string | boolean;
  min?: number;
  max?: number;
  unit: string;
  kind: "parameter";
  group: string;
  description: string;
  source: string;
}

/** One year of sunlight on a 10 m mast at a named ridge, traced hour by hour. */
export interface RidgeLight {
  kind: string;
  ridge: string;
  /** [h] */
  hours: number;
  /** "hours:percent of full sun" in order; a bare number of hours is full sun */
  spans: string;
  startYear: number;
  /** hour of the year its hardest lunar day starts [h] */
  monthStartH: number;
  /** the Sun's bearing from Earth's at hour 0, clockwise from above [deg] */
  sunFromEarthDeg: number;
  /** share of 18.6 years with Earth in view from the mast [1] */
  earthFraction: number;
  /** [h] */
  longestNoEarthHours: number;
  source: string;
}

/** Ground outside the keep-out around an Apollo lander. */
export type DoseCurveId = "galactic" | "solarStorm";

/** A radiation dose behind regolith, by the mass over each square centimetre. */
export interface DoseCurve {
  kind: string;
  id: DoseCurveId;
  unit: string;
  /** [g/cm^2] */
  coverGPerCm2: readonly number[];
  /** in `unit` */
  dose: readonly number[];
  description: string;
  source: string;
}

/** Radiation a crew member takes at the outpost; see modules/dose.ts. */
export interface DoseResult {
  /** regolith over the habitat [g/cm^2] */
  coverGPerCm2: number;
  /** galactic cosmic rays on the open surface, solar minimum [mSv/yr] */
  bareMSvPerYear: number;
  /** the same behind the cover, all year [mSv/yr] */
  coverMSvPerYear: number;
  /** a crew member who also works outside [mSv/yr] */
  crewMSvPerYear: number;
  /** stay that reaches NASA's career limit [day] */
  careerLimitDays: number;
  /** marrow dose from the October 1989 storms behind the cover; an upper bound past 20 g/cm^2 [mGy-Eq] */
  stormMGyEq: number;
}

export interface MareSite {
  kind: string;
  id: string;
  label: string;
  latitudeDeg: number;
  longitudeEDeg: number;
  /** from the Apollo lander [km] */
  fromLanderKm: number;
  /** the named soil nearest the one brought home */
  soil: "lowTiMare" | "highTiMare";
  /** ilmenite measured in returned soil [kg/kg] */
  fIlmenite: number;
  /** ilmenite measured in returned high-titanium basalt [kg/kg]; null where there is none */
  fIlmBasalt: number | null;
  /** longest spell with less than half the Sun in view from a 10 m mast [h] */
  nightHours: number;
  /** titanium dioxide read from orbit; 1 stands for less than the 2 it can detect [wt%] */
  tiO2MapPct: number;
  /** titanium dioxide in returned soil [wt%] */
  tiO2SoilPct: number;
  source: string;
}

/** A named soil: what it is made of and how a molten regolith reactor behaves on it. */
export interface NamedSoil {
  kind: string;
  label: string;
  oxideSiO2: number;
  oxideTiO2: number;
  oxideAl2O3: number;
  oxideFeO: number;
  oxideMgO: number;
  oxideCaO: number;
  /** solid heat capacity A + B T + C / T^2 [J/(kg*K)] */
  cpSolidA: number;
  cpSolidB: number;
  cpSolidC: number;
  /** [J/(kg*K)] */
  cpMolten: number;
  /** [J/kg] */
  dHfus: number;
  /** [Pa*s/K] */
  Amu: number;
  /** [K] */
  Bmu: number;
  /** [K] */
  T0vft: number;
  /** shell heat loss against a mare reactor's [1] */
  shellLossRatio: number;
  /** [K, kg O2 per kg soil] by melt temperature */
  yieldKgPerKg: number[][];
  /** [K, 1] by melt temperature */
  currentEfficiency: number[][];
  unit: string;
  source: string;
}

export interface PhysicalConstantMeta {
  value: number;
  unit: string;
  kind: "physical";
  description: string;
  source: string;
}

export interface SimParams {
  site: SiteMode;
  /** [kg/day] */
  targetKgPerDay: number;
  /** [yr] */
  missionYears: number;
  enableSabatier: boolean;
  /** [kg/m^3] */
  rhoReg: number;
  /** [Pa] */
  c: number;
  Nc: number;
  Nq: number;
  Ngamma: number;
  /** [m] */
  zDepth: number;
  /** [m] */
  wBlade: number;
  /** [m] */
  dBlade: number;
  /** [m/s] */
  vCut: number;
  etaDrive: number;
  /** [J/kg-regolith] excavation and haul, per kg of soil moved */
  eMining: number;
  /** [kg] one excavator */
  excavatorMassKg: number;
  /** [kg] soil one excavator carries per trip */
  excavatorPayloadKg: number;
  /** [m/s] excavator average driving speed */
  excavatorSpeedMps: number;
  /** [min] digging and dumping per trip */
  excavatorLoadingMin: number;
  /** [h/day] operating hours per excavator between recharges */
  excavatorHoursPerDay: number;
  /** [m] each leg of the mine → plant → tailings → mine loop */
  haulDistanceM: number;
  /** [day] days of mining whose overburden is stripped before production starts */
  stripAheadDays: number;
  /** [m] dry soil stripped to reach the icy layer */
  zIceCover: number;
  /** [m] icy layer mined */
  zIceMined: number;
  chiIce: number;
  /** [J/(kg*K)] */
  /** [K] */
  Tpsr: number;
  /** [K] */
  Tsub: number;
  /** [W/(m*K)] */
  kc: number;
  /** [W/(m*K^4)] */
  kr: number;
  /** [m] */
  rPore: number;
  /** [V] */
  Vcell: number;
  etaCurrent: number;
  xO2: number;
  fExtract: number;
  oxideModel: boolean;
  soilType: SoilType;
  oxideSiO2: number;
  oxideTiO2: number;
  oxideAl2O3: number;
  oxideFeO: number;
  oxideMgO: number;
  oxideCaO: number;
  /** [K] */
  Tmelt: number;
  /** [K] */
  Tambient: number;
  /** [J/kg] */
  dHfus: number;
  /** [Pa*s/K] */
  Amu: number;
  /** [K] */
  Bmu: number;
  /** [K] */
  T0vft: number;
  /** [kg/m^3] */
  rhoSlag: number;
  /** [m] */
  hMelt: number;
  /** [rad] */
  thetaDrain: number;
  /** [m^2/s] */
  Dox: number;
  /** [mol/m^3] */
  Cbulk: number;
  /** [m] */
  deltaDiff: number;
  /** [A/m^2] */
  jOperating: number;
  /** [V] */
  mreActivationOverpotentialV: number;
  /** [ohm*m^2] */
  mreAreaSpecificResistanceOhmM2: number;
  /** [kg/(kg/day)] at the reference reactor size */
  kReactorMass: number;
  /** [kg/day] largest single MRE reactor */
  mreReactorKgPerDay: number;
  /** [kW] shell loss at the reference reactor size */
  mreShellLossKw: number;
  /** [V] */
  Vel: number;
  etaFaradayEl: number;
  polarProduct: PolarProduct;
  polarLayout: PolarLayout;
  minePower: MinePower;
  craterSupply: CraterSupply;
  /** [km] */
  dCraterCableKm: number;
  /** [1] end to end */
  fCraterCableLoss: number;
  /** [kg] */
  tankerWaterKg: number;
  /** [km] one way */
  dTankerRouteKm: number;
  /** [m] */
  hTankerClimbM: number;
  /** [km] */
  dMineLinkKm: number;
  /** [m/s] */
  vTankerMps: number;
  /** [h] at each end */
  tTankerRechargeH: number;
  /** [Wh/(kg km)] per kg of loaded vehicle */
  eTankerWhPerKgKm: number;
  /** payload over platform mass [1] */
  tankerPayloadRatio: number;
  /** [W] per tanker */
  PTankerW: number;
  /** [kg/kW] */
  kPmadKgPerKw: number;
  /** vehicle O/F by mass [kg/kg] */
  mixtureRatio: number;
  /** [1] pumps, deionizer, dryers, and controls, as a fraction of stack power */
  fElectrolysisBop: number;
  /** [kg/(kg/day)] per water processed */
  kElectrolyzerMass: number;
  fConversion: number;
  /** [K] */
  Tsabatier: number;
  /** [kg/(kg/day)] Sabatier reactor, gas handling, and methane dryer, per kg/day of methane */
  kSabatierMass: number;
  /** [day] */
  reserveDays: number;
  storageStream: StorageStreamSelection;
  cryoControlMode: CryoControlMode;
  /** cold-side heat-removal capacity [W] */
  coolerCapacityW: number;
  /** [kg/m^3] */
  rhoCryo: number;
  /** [J/kg] */
  customLatentHeatJPerKg: number;
  alphaTank: number;
  epsTank: number;
  Fview: number;
  /** [K] */
  Tsurface: number;
  /** [K] */
  Ttank: number;
  /** [layers] */
  Nmli: number;
  /** [layers/cm] */
  Nlaydens: number;
  C1mli: number;
  rExp: number;
  C2mli: number;
  epsLayer: number;
  /** [W] */
  qStrutW: number;
  eta2ndLaw: number;
  /** [kWh/kg] */
  secLiquefaction: number;
  /** per-stream conditioning energy [kWh/kg] */
  secCondLox: number;
  /** [kWh/kg] */
  secCondWaterIce: number;
  /** [kWh/kg] */
  secCondLiquidWater: number;
  /** [kWh/kg] */
  secCondLh2: number;
  /** [kWh/kg] */
  secCondLch4: number;
  /** [kWh/kg] */
  secCondCo2: number;
  /** [kg/(kg/day)] */
  kCryoMass: number;
  /** [kg/(kg/day)] per LOX product */
  kLiquefierLox: number;
  /** [kg/(kg/day)] per LH2 product */
  kLiquefierLh2: number;
  /** [kg/(kg/day)] per liquid-methane product */
  kLiquefierCh4: number;
  /** used at the ridge site only; a named ridge replaces the two inputs below */
  ridgeLocation: RidgeLocation;
  mareLocation: MareLocation;
  polarIlluminationFraction: number;
  /** [h] */
  polarLongestShadowHours: number;
  polarProfileMode: PolarProfileMode;
  /** canonical JSON site-profile payload */
  polarProfileData: string;
  etaWire: number;
  etaRoundTrip: number;
  etaCell: number;
  /** [rad] */
  thetaSun: number;
  Fdegrade: number;
  DoD: number;
  etaDischarge: number;
  storageType: StorageType;
  fissionMassBasis: FissionMassBasis;
  /** reactors sharing the load [count] */
  nReactors: number;
  /** [count] */
  nReactorsSpare: number;
  /** [kg] at 40 kWe */
  mNearBraytonKg: number;
  bNearBrayton: number;
  /** [kg] at 40 kWe */
  mNearStirlingKg: number;
  bNearStirling: number;
  /** [Wh/kg] */
  SEreactants: number;
  /** [kg/kW] */
  kFuelCellKgPerKw: number;
  /** [Wh/kg] */
  SEbattery: number;
  etaBattery: number;
  /** [kg/kW] */
  Rarray: number;
  /** [K] */
  Tsource: number;
  /** [K] */
  Tsink: number;
  /** [K] */
  Tenv: number;
  fissionConverter: FissionConverter;
  fissionSiting: FissionSiting;
  cableForm: CableForm;
  powerStrings: PowerStrings;
  /** Stirling efficiency as a fraction of Carnot [1] */
  fCarnotStirling: number;
  /** [1] */
  dfCarnotStirling: number;
  /** [1] */
  zTThermoelectric: number;
  /** [kg/kW] */
  kConversionThermoelectricKgPerKwe: number;
  /** [kg/kW] */
  kConversionStirlingKgPerKwe: number;
  /** Exponent of Stirling conversion mass with reactor heat [1] */
  bStirlingScale: number;
  etaCompressor: number;
  etaTurbine: number;
  epsRecuperator: number;
  /** Loop pressure loss, fraction of compressor exit pressure [1] */
  fPressureLoss: number;
  /** Gas cooler approach: radiator loop below the gas [K] */
  epsGasCooler: number;
  crGasCooler: number;
  dTBraytonDerateK: number;
  etaAlternator: number;
  etaRad: number;
  epsRad: number;
  /** [kg] */
  MshieldKg: number;
  /** Reactor heat the shield mass is quoted at [kW] */
  QshieldRefKwt: number;
  /** Exponent of shield mass with reactor heat [1] */
  nShield: number;
  nShieldDistance: number;
  MshieldBuriedKg: number;
  /** [kg] */
  MshieldBermKg: number;
  /** shield behind terrain, protecting the plant's own equipment, at QshieldRefKwt [kg] */
  MshieldTerrainKg: number;
  /** [m] */
  hReactorBermM: number;
  /** [m] */
  rReactorBermM: number;
  /** [kg] */
  mStringBraytonKg: number;
  /** [kg] */
  mStringStirlingKg: number;
  /** [m] */
  dReactorHoleM: number;
  /** [m] */
  zReactorHoleM: number;
  dSeparationKm: number;
  /** [m] */
  hOutpostM: number;
  /** [m] */
  hReactorM: number;
  kCableKgPerKm: number;
  VCableMaxV: number;
  /** [1] */
  etaTransformer: number;
  /** [1] */
  etaRectifier: number;
  /** [1] */
  etaDcDcConverter: number;
  /** [1] */
  etaPowerDistribution: number;
  /** the distribution module's own control power [kW] */
  PControlKw: number;
  /** [Hz] */
  fAcHz: number;
  fCableLossPerKm: number;
  /** [kg/kW] */
  kReactorKgPerKwt: number;
  kConversionKgPerKwe: number;
  /** Reactor heat the reactor and conversion specific masses are quoted at [kW] */
  QscaleRefKwt: number;
  /** Exponent of reactor and conversion mass with reactor heat [1] */
  bFissionScale: number;
  kRadiatorPanelKgPerM2: number;
  kHeatTransportKgPerKwt: number;
  /** power electronics radiator mass per radiating area [kg/m^2] */
  kConverterRadiatorKgPerM2: number;
  /** converters' radiator temperature [K] */
  TConverterK: number;
  /** [1/yr] */
  dSolar: number;
  /** [kW], ridge site only */
  outpostLoadKw: number;
  dustNaturalMgCm2Yr: number;
  nDustLandingsPerYear: number;
  dArrayLandingKm: number;
  dustCleanYears: number;
  kDustCm2PerMg: number;
  /** [1/yr] */
  dNuclear: number;
  /** [m] */
  w0Beam: number;
  /** [rad] */
  thetaDivBeam: number;
  /** [m] */
  zCraterDrop: number;
  /** [m] */
  rReceiver: number;
  etaEmitter: number;
  etaPvReceiver: number;
  etaCellPacking: number;
  /** [kg/kW] per kW of emitted beam */
  kLaserKgPerKw: number;
  /** [kg/m^2] */
  kBeamReceiverKgPerM2: number;
  /** [W/m^2] */
  IbeamReceiver: number;
  /** [kg] */
  M0leo: number;
  /** [m/s] */
  dvTotal: number;
  /** [s] */
  IspLander: number;
  /** [kg] */
  MdryLander: number;
  /** [kg] */
  MresidProp: number;
  /** [kg]; 0 uses the lander sized by M0leo */
  landerPayloadKg: number;
  etaPack: number;
  /** [kg/kg] */
  gearRatio: number;
  /** [1/yr] */
  landingsPerYear: number;
  /** [day] */
  commissioningDays: number;
  /** [1] */
  plantAvailability: number;
  /** [1/yr] */
  sparesFracPerYear: number;
  deploymentManifest: DeploymentManifest;
  deliveryLander: DeliveryLander;
  sitePrepTiming: SitePrepTiming;
  /** tailings the excavators already haul away can fill berms and cover, once the plant runs */
  fillSource: FillSource;
  haulRoad: HaulRoadSurface;
  /** [1] */
  nLandingZones: number;
  /** [m] */
  dLanderM: number;
  /** [m] */
  aLandingM: number;
  /** [m] */
  zLandingZoneM: number;
  /** [m] */
  hLandingBermM: number;
  /** [m] */
  tHabitatCoverM: number;
  /** [m] */
  dHabitatM: number;
  hoursOutsidePerWeek: number;
  /** [1] */
  nPlantTrains: number;
  nPrepExcavators: number;
  padMethod: PadMethod;
  nLandingPads: number;
  rPadInnerM: number;
  rPadOuterM: number;
  padPowerKw: number;
  ePadInnerKwhPerM2: number;
  ePadOuterKwhPerM2: number;
  kPadSinterKgPerKw: number;
  refuelDemand: RefuelDemand;
  /** what the reusable lander burns with oxygen; it carries the engine's Isp and mixture ratio */
  landerFuel: LanderFuel;
  /** propellant a tanker lifts to the depot per flight [kg] */
  depotLoadKg: number;
  /** cargo tank mass per kg it holds, carried both ways [1] */
  fDepotTank: number;
  /** [1/yr] */
  depotFlightsPerTanker: number;
  /** share of the lifted propellant lost before the depot stores it [1] */
  fDepotLoss: number;
  /** methane lander specific impulse [s] */
  IspMethalox: number;
  /** methane lander oxygen over methane [kg/kg] */
  mixtureRatioMethalox: number;
  /** [1/yr] */
  sortiesPerYear: number;
  /** [kg] */
  MdryReusable: number;
  /** [kg] */
  MtankReusable: number;
  /** [s] */
  IspReusable: number;
  /** [kg] */
  McargoDown: number;
  /** [kg] */
  McargoUp: number;
  /** [m/s] */
  dvDescent: number;
  /** [m/s] */
  dvAscent: number;
  equatorialProcess: EquatorialProcess;
  ilmFeed: IlmeniteFeed;
  /** [kg/kg] */
  fIlmenite: number;
  /** [1] */
  fIlmSized: number;
  /** [1] */
  etaIlmRecovery: number;
  /** [kg/kg] */
  ilmConcentrateGrade: number;
  /** [h] solids residence time in the reduction reactor */
  tIlmResidenceH: number;
  /** [J/mol] apparent activation energy of the bed's reduction rate */
  EaIlmReduction: number;
  /** [K] */
  TIlmReactor: number;
  /** [1] */
  etaIlmHeatRecovery: number;
  /** [1] */
  fIlmHeatLoss: number;
  /** [J/kg-regolith] */
  eIlmBeneficiation: number;
  /** [kg/(kg/day)] per soil processed */
  kIlmBeneficiationMass: number;
  /** [kg/kg] ilmenite in the basalt */
  fIlmBasalt: number;
  /** [1] share of the basalt's ilmenite freed by grinding */
  fIlmLiberated: number;
  /** [1] share of the ground basalt above the reactor's minimum size */
  fBasaltSized: number;
  /** [kg/kg] crushable basalt per kg of layer mined */
  fBasaltInMined: number;
  /** [kg/kg] overburden per kg of basalt layer mined */
  basaltOverburdenRatio: number;
  /** [J/kg] crushing, grinding, screening and separation per kg of basalt */
  eIlmComminution: number;
  /** [kg/(kg/day)] comminution plant per kg/day of basalt */
  kIlmComminutionMass: number;
  /** [kg/(kg/day)] per O2: hydrogen loop, heaters, radiators */
  kIlmGasLoopMass: number;
  /** [kg/kg] fluidized-bed reactor mass per kg of solids held */
  kIlmBedMass: number;
  /** [Pa] */
  Pinternal: number;
  /** [Pa] */
  Eslag: number;
  /** [1/K] */
  alphaCte: number;
  nu: number;
  /** [Pa] */
  sigmaTensile: number;
  /** [kg/m^3] */
  rhoGasPlume: number;
  /** [m/s] */
  vGasPlume: number;
  Cf: number;
  /** [Pa] */
  tauAllowable: number;
  FS: number;
  /** [m] */
  dPad: number;
  /** [m] */
  tPad: number;
  /** [m] */
  shieldDesignM: number;
  /** [m^2] */
  /** [kg/yr] */
  metalUsedKgPerYear: number;
  /** [kg/kg] */
  fMetalSubstitution: number;
  /** [kg per kg/day] */
  kMetalShopMass: number;
  areaHabRoof: number;
  fDistill: number;
  /** captured / mobilized ice [1] */
  etaIceCapture: number;
  /** heat delivered to feed / heater input [1] */
  etaSubHeater: number;
  /** [kg/(kg-regolith/day)] */
  kIceExtractorMass: number;
  /** [K] */
  castDeltaT: number;
}

export interface CampaignResult {
  /** mass in LEO per kg landed: M0leo / (etaPack × payload) [kg/kg]; 0 when a lander lands nothing */
  leoMassPerLandedKg: number;
  /** last infrastructure landing [day] */
  deploymentDays: number;
  /** first train's start: its landing, then commissioning or the groundwork ahead of it, whichever is longer [day] */
  firstProductDay: number;
  /** last train's start, when the plant reaches full output; the same day for a plant of one train [day] */
  fullProductionDay: number;
  /** share of the plant's landed mass every train needs before it can run [1] */
  sharedMassFraction: number;
  /** each production train's start, in order [day] */
  trainStartDays: number[];
  /** `missionYears` after an undivided plant would start, however many trains it has [day] */
  campaignEndDay: number;
  /** average product delivered at full output, after downtime: O2, water, propellant, or the Sabatier products [kg/day] */
  deliveredKgPerDay: number;
  /** launch mass the plant's metal saves by replacing landed parts [kg in LEO/yr] */
  metalLeoSavedKgPerYear: number;
  /** launch mass each kg of used product saves: `gearRatio`, or what a depot's tankers leave in orbit [kg in LEO/kg] */
  creditPerProductKg: number;
  /** delivered product that a demand uses at full output, which the ledger credits; without a demand, all that hauling spares leaves [kg/day] */
  usedKgPerDay: number;
  /** days between the demand's sorties, which the ledger credits one at a time; null without a demand [day] */
  sortieIntervalDays: number | null;
  /** spares landed per year of operation, for the plant and any delivery lander of its own [kg/yr] */
  resupplyKgPerYear: number;
  /** imported process feed (Sabatier CO2) landed per year of operation [kg/yr] */
  feedKgPerYear: number;
  /** product delivered over the campaign [kg] */
  cumulativeProductKg: number;
  /** product used over the campaign [kg] */
  cumulativeUsedKg: number;
  /** plant, spares, and imported feed landed over the campaign [kg] */
  landedMassKg: number;
  /** [kg in LEO] */
  leoMassSpentKg: number;
  /** [kg in LEO] */
  leoMassSavedKg: number;
  /** saved − spent [kg in LEO] */
  netLeoMassKg: number;
  /** saved / spent over the campaign [kg/kg]; 0 when nothing is spent */
  returnRatio: number;
  /** when cumulative saved first reaches spent, on a sortie day with a demand [day]; null if output never outpaces spares and feed */
  paybackDays: number | null;
  paysBackInCampaign: boolean;
}

/** When the refuelled lander hauls, and how much. */
export interface HaulPlan {
  /** share of the spares and imported feed it lands, once it lands them [1] */
  supplyShare: number;
  /** days of full output before it lands any spares: 0, or up to the first sortie after full output when a demand comes first [day] */
  supplyFromOutputDays: number;
  /** the first plant landing after production starts, counted from 0 */
  firstLanding: number;
  /** plant cargo it lands at that landing and each one after [kg] */
  landingKg: number[];
}

/** Delivery by a reusable lander refuelled at the plant, instead of landers used once. */
/** Metal made beside the oxygen, and what the site uses of it. */
export interface MetalResult {
  /** at full output; empty at the pole, and for a hand-set yield with no oxides */
  byMetal: { metal: string; kgPerDay: number }[];
  /** [kg/day] */
  madeKgPerDay: number;
  /** the site's need, or everything the plant makes if that is less [kg/yr] */
  usedKgPerYear: number;
  /** parts from Earth it replaces [kg/yr] */
  landedSavedKgPerYear: number;
  /** casting shop, zero when no metal is used [kg] */
  shopMassKg: number;
}

/** Tankers lifting the plant's propellant to a depot in the staging orbit. */
export interface DepotResult {
  /** in the depot, after losses [kg] */
  deliveredPerFlightKg: number;
  /** burned both ways [kg] */
  propellantPerFlightKg: number;
  /** fuel taken from orbit for the next flight; 0 when the plant makes it [kg] */
  earthFuelPerFlightKg: number;
  /** the plant's product lifted and burned [kg] */
  productPerFlightKg: number;
  /** launch mass per kg delivered to the staging orbit from Earth [kg in LEO/kg] */
  orbitLeoPerKg: number;
  /** launch mass each kg of the plant's product saves; replaces `gearRatio` [kg in LEO/kg] */
  leoSavedPerProductKg: number;
  /** at full output, after downtime [1/yr] */
  flightsPerYear: number;
  tankers: number;
  /** of those, sent because the cargo they haul down takes flights as well [1] */
  haulTankers: number;
  /** sending the tankers, charged at production start [kg in LEO] */
  tankersLeoKg: number;
  /** [kg/yr] */
  deliveredKgPerYear: number;
  /** [kg/yr] */
  earthFuelKgPerYear: number;
}

export interface HaulResult extends HaulPlan {
  /** launch mass per kg delivered to the staging orbit [kg in LEO/kg] */
  orbitLeoPerKg: number;
  /** launch mass per kg of net cargo landed; compare `leoMassPerLandedKg` [kg in LEO/kg] */
  leoPerLandedKg: number;
  /** cargo each flight lands, after fuel from Earth for the next one [kg] */
  netCargoKg: number;
  /** [kg] */
  propellantPerFlightKg: number;
  /** fuel from Earth per flight; 0 when the plant makes it [kg] */
  earthFuelPerFlightKg: number;
  /** the plant's product burned per kg of net cargo [kg/kg] */
  productPerCargoKg: number;
  /** launch mass each kg of the plant's product saves by hauling; compare `gearRatio` [kg in LEO/kg] */
  leoSavedPerProductKg: number;
  /** sending the lander itself; 0 when a demand already has one, or nothing is hauled [kg in LEO] */
  landerLeoKg: number;
  /** plant, spares, and feed it lands over the campaign [kg] */
  cargoKg: number;
  /** flights that takes; a mass share, so not whole [1] */
  flights: number;
  /** the plant's product those flights burn [kg] */
  productBurnedKg: number;
  /** net LEO mass against the same campaign on expendable landers; negative when it loses [kg in LEO] */
  netLeoGainKg: number;
}

/** Hydrogen reduction of ilmenite; energies per kg O2. */
export interface IlmeniteResult {
  /** fraction of the fed ilmenite reduced, from temperature and residence time [1] */
  conversion: number;
  /** soil or basalt layer mined per kg O2 [kg/kg] */
  soilPerKgO2: number;
  /** basalt crushed and ground, 0 on a soil feed [kg/day] */
  basaltFedKgPerDay: number;
  /** soil or basalt layer mined [kg/day] */
  soilKgPerDay: number;
  /** soil inside the reactor feed size window [kg/day] */
  sizedSoilKgPerDay: number;
  /** concentrate fed to the reactor [kg/day] */
  concentrateKgPerDay: number;
  /** ilmenite mass fraction of the concentrate actually fed [kg/kg] */
  concentrateGrade: number;
  /** solids rejected: soil by sizing and separation, or the basalt layer's soil and oversize plus the ground basalt separation rejects [kg/day] */
  tailingsKgPerDay: number;
  /** ilmenite reduced to iron and rutile [kg/day] */
  ilmeniteReducedKgPerDay: number;
  /** water made in the reactor and split [kg/day] */
  waterKgPerDay: number;
  /** hydrogen returned from electrolysis to the reactor [kg/day] */
  hydrogenRecycleKgPerDay: number;
  /** reduced concentrate discharged: iron, rutile, unreduced ilmenite and gangue [kg/day] */
  spentSolidsKgPerDay: number;
  /** metallic iron in the spent solids [kg/day] */
  ironKgPerDay: number;
  /** excavation energy per kg O2 [J/kg] */
  secMining_JPerKg: number;
  /** sizing, magnetic separation, and handling energy per kg O2 [J/kg] */
  secBeneficiation_JPerKg: number;
  /** feed heating after heat recovery, per kg O2 [J/kg] */
  secSensible_JPerKg: number;
  /** endothermic reduction heat per kg O2 [J/kg] */
  secReaction_JPerKg: number;
  /** reactor heat loss, heater inefficiency, and gas recycle per kg O2 [J/kg] */
  secReactorLoss_JPerKg: number;
  /** water electrolysis per kg O2 [J/kg] */
  secWaterElectrolysis_JPerKg: number;
  /** excavation fleet [kg] */
  miningMassKg: number;
  /** sizing, separation, and handling plant [kg] */
  beneficiationMassKg: number;
  /** solids held in the fluidized bed: feed rate × residence time [kg] */
  bedHoldupKg: number;
  /** fluidized-bed reactor, scaled with its hold-up [kg] */
  bedMassKg: number;
  /** reduction reactor: hydrogen loop, heaters and radiators plus the bed [kg] */
  reactorMassKg: number;
  /** water electrolyzer [kg] */
  electrolyzerMassKg: number;
}

/** A surface-based reusable lander refuelled with the plant's product. */
export interface RefuelResult {
  /** propellant burned landing from the staging orbit with the down cargo [kg] */
  descentPropellantKg: number;
  /** propellant burned climbing to the staging orbit with the up cargo and the descent load [kg] */
  ascentPropellantKg: number;
  /** propellant loaded on the surface per sortie [kg] */
  propellantPerSortieKg: number;
  /** [kg] */
  oxidizerPerSortieKg: number;
  /** hydrogen or methane per sortie [kg] */
  fuelPerSortieKg: number;
  /** [kg/day] */
  demandO2KgPerDay: number;
  /** [kg/day] */
  demandFuelKgPerDay: number;
  /** oxygen the plant makes, after storage losses and downtime [kg/day] */
  supplyO2KgPerDay: number;
  /** the lander's fuel the plant makes, after storage losses and downtime; 0 where it makes none [kg/day] */
  supplyFuelKgPerDay: number;
  /** oxygen the plant supplies to the demand, after downtime [kg/day] */
  isruO2KgPerDay: number;
  /** fuel the plant supplies to the demand, after downtime [kg/day] */
  isruFuelKgPerDay: number;
  /** share of the propellant burned that the plant supplies [1] */
  isruShare: number;
  /** propellant the demand still needs from Earth [kg/yr] */
  earthPropellantKgPerYear: number;
  /** product made but not needed by the demand [kg/day] */
  surplusKgPerDay: number;
  /** sorties a year whose oxidizer the plant could supply [1/yr] */
  oxidizerSortiesPerYear: number;
  /** sorties a year whose fuel the plant could supply; 0 if it makes none [1/yr] */
  fuelSortiesPerYear: number;
  /** product the demand uses, after downtime [kg/day] */
  usedKgPerDay: number;
  /** days between sorties: 365 / sortiesPerYear [day] */
  sortieIntervalDays: number;
}

export interface SimResult {
  site: SiteMode;
  production: {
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
    /** LOX + LH2 usable at the vehicle mixture ratio [kg/day]; 0 outside propellant mode */
    propellantKgPerDay: number;
    /** oxygen beyond the mixture ratio [kg/day] */
    excessO2KgPerDay: number;
  };
  energy: {
    secTotal_kWhPerKg: number;
    flows: FlowEdge[];
    /** process power plus the outpost's [W] */
    gridPowerW: number;
    /** the outpost's continuous load, which SEC leaves out [W]; 0 away from the ridge */
    outpostPowerW: number;
    balances: EnergyProcessBalance[];
    /** [W] */
    maxAbsResidualW: number;
    /** grid power minus the modeled electrical allocations [W] */
    gridAllocationResidualW: number;
  };
  excavation: {
    /** [N] */
    cuttingForceN: number;
    /** [W] */
    mechPowerW: number;
    /** [kg] whole excavators × mass of one */
    fleetMassKg: number;
    /** [1] whole excavators, at least one */
    excavatorCount: number;
    /** [1/day] whole loops one excavator completes in its operating hours */
    excavatorTripsPerDay: number;
    /** [kg/day] soil one excavator moves */
    excavatorKgPerDay: number;
    /** [J/kg soil moved] digging and driving over this haul */
    miningJPerKg: number;
    /** [J/kg soil moved] driving round the haul loop */
    driveJPerKg: number;
    /** [W] what soft soil and roughness take on bare ground, and a road saves */
    surfaceDriveW: number;
    /** [m] how far the excavators' wheels throw dust */
    wheelDustReachM: number;
    /** [day] the whole fleet stripping the first stripAheadDays of overburden; 0 without overburden */
    initialStripDays: number;
    /** [1] share of the target the same fleet reaches on ice one standard error under LCROSS's; null off the pole */
    leanIceOutputFraction: number | null;
    /** [day] the whole fleet digging a buried reactor's hole or raising its berm before the strip; 0 on the open surface or without fission */
    reactorEarthworkDays: number;
    /** [kg/day] soil the fleet moves: the plant's feed plus any overburden */
    soilMovedKgPerDay: number;
    /** [kg/day] overburden stripped: polar dry regolith over the ice, or the soil over an ilmenite plant's basalt; 0 otherwise */
    overburdenKgPerDay: number;
  };
  electrolysis: {
    /** [J/kg O2] */
    secElec_JPerKg: number;
    /** [J/kg O2] */
    secThermal_JPerKg: number;
    /** [A] */
    currentA: number;
    /** [V] */
    /** [V] the higher of the voltage set and the heat-balance voltage */
    cellVoltageV: number;
    /** [A/m^2] */
    jLimit_APerM2: number;
    /** [A/m^2] */
    jOperating_APerM2: number;
    /** [Pa*s] */
    meltViscosityPaS: number;
    /** [m/s] */
    drainVelocityMPerS: number;
    /** [kg O2/kg regolith] */
    xO2Effective: number;
    /** the soil fed */
    soil: Exclude<SoilType, "site">;
    /** current efficiency on that soil at the melt temperature [1] */
    currentEfficiency: number;
    oxideYield: OxideYield[];
    /** O2-yield-weighted equilibrium decomposition voltage [V] */
    reversibleVoltageV: number;
    /** [V] */
    activationOverpotentialV: number;
    /** [V] */
    ohmicOverpotentialV: number;
    /** [V] */
    concentrationOverpotentialV: number;
    /** [V] */
    unallocatedVoltageV: number;
    /** applied voltage minus modeled required voltage [V] */
    voltageMarginV: number;
    /** [m^2] */
    electrodeAreaM2: number;
    /** operating / limiting current density */
    currentUtilization: number;
    /** [W] */
    electricalInputW: number;
    /** [W] */
    chemicalPowerW: number;
    /** [W] */
    modeledLossPowerW: number;
    reactorCount: number;
    /** [kg/day] oxygen each reactor makes */
    reactorKgPerDay: number;
    /** [W] heat all the reactor shells shed */
    shellLossW: number;
    /** [V] voltage at which the current alone keeps the melt hot */
    heatBalanceVoltageV: number;
  };
  thermal: {
    /** heat delivered to the feed per kg of captured water [J/kg H2O] */
    secSub_JPerKg: number | null;
    /** heater input lost before reaching the feed, per kg of captured water [J/kg H2O] */
    heaterLoss_JPerKg: number | null;
    /** polar water-extractor hardware mass [kg] */
    extractorMassKg: number;
    /** [m^2/s] */
    knudsenD_M2PerS: number;
    /** [W/(m*K)] */
    conductivity_WPerMK: number;
  };
  cryo: {
    stream: ResolvedStorageStream;
    controlMode: CryoControlMode;
    /** [kg/m^3] */
    densityKgPerM3: number;
    /** [K] */
    storageTemperatureK: number;
    /** [kWh/kg] */
    conditioningSecKWhPerKg: number;
    /** [W] */
    qLeakW: number;
    /** [W] */
    qRemovedW: number;
    /** [W] */
    qResidualW: number;
    /** [kg/day] */
    unmitigatedBoiloffKgPerDay: number;
    /** [kg/day] */
    boiloffKgPerDay: number;
    /** [W] */
    cryocoolerPowerW: number;
    /** [W/m^2] */
    mliFlux_WPerM2: number;
    inventories: StorageInventory[];
    /** [kg] */
    totalStorageMassKg: number;
    /** [m^3] */
    totalReserveVolumeM3: number;
    /** [W] */
    totalConditioningPowerW: number;
  };
  power: {
    architecture: PowerArchitecture;
    /** [kg] */
    solarMassKg: number;
    /** [kg] */
    nuclearMassKg: number;
    /** [m^2] */
    solarArrayM2: number;
    /** dust on the arrays when it is thickest, at the mission's end or before a cleaning [mg/cm^2] */
    arrayDustMgCm2: number;
    /** light that still reaches the cells under that dust; the array is sized for it [1] */
    arrayDustTransmittance: number;
    /** fission radiating area [m^2] */
    radiatorM2: number;
    /** fission radiator mass, part of nuclearMassKg [kg] */
    radiatorMassKg: number;
    /** temperature at which a uniform radiator would shed the same flux as the fission radiator [K] */
    radiatorEffectiveK: number;
    /** fission shield mass at the reactor's heat and the outpost's separation, part of nuclearMassKg [kg] */
    shieldMassKg: number;
    /** reactor-to-outpost cable mass, part of nuclearMassKg [kg] */
    cableMassKg: number;
    /** power the cable's conductors lose between the reactor's converter and the outpost's [W] */
    cableLossW: number;
    /** power the converters at both ends of the cable lose, and the outpost end's own control power [W] */
    converterLossW: number;
    /** radiating area that cools both ends' converters and the outpost's control electronics [m^2] */
    converterRadiatorM2: number;
    /** mass of the converters' radiators, part of nuclearMassKg [kg] */
    converterRadiatorKg: number;
    /** separation past which terrain alone keeps the crew's dose from a hidden reactor under its limit [km] */
    terrainClearKm: number;
    /** Hottest radiator coolant, fed by the gas cooler or the converter's cold end [K] */
    radiatorHotK: number;
    /** Power each converter makes over its design output; below 1 when the reactor runs cooler than its converters were designed for [1] */
    converterOutputFraction: number;
    /** an AC conductor's radius over its skin depth at fAcHz; 0 for DC [1] */
    cableRadiusToSkinDepth: number;
    /** regolith moved to site the reactor: a buried one's hole or a berm; 0 on the open surface [kg] */
    reactorEarthworkKg: number;
    /** mass each power conversion string carries whatever its power, times the strings, part of nuclearMassKg [kg] */
    stringFixedKg: number;
    /** fission reactors landed, spares included [count] */
    reactorsInstalled: number;
    /** power each running reactor delivers to the plant [kW] */
    reactorUnitKwe: number;
    /** share of the plant's load fission still carries with one reactor down [1] */
    outputWithReactorDown: number;
    /** Stirling converters needed if none is larger than the biggest NASA has built; 0 for the other converters [count] */
    stirlingUnits: number;
    /** the cable's line-to-line voltage (RMS for AC): the lightest for its power, capped by VCableMaxV [V] */
    cableVoltageV: number;
    /** line-of-sight horizon between the reactor's core and the outpost over a smooth Moon [km] */
    horizonKm: number;
    /** fission reactor heat for the grid load and the cable's loss: sent electrical output over conversion efficiency [W] */
    fissionThermalW: number;
    /** fission specific mass per delivered kW at the grid power, excluding the shield and the cable's fixed mass; radiator and conductor included [kg/kW] */
    nuclearSpecificKgPerKw: number;
    /** [W] */
    pCritW: number;
    /** [W] */
    pCritDynamicW: number;
    /** arrays, storage, and beams per kW of load, the part of solarMassKg that scales with output; a crater cable is apart [kg/kW] */
    solarSlopeKgPerKw: number;
    /** cable down the crater wall, its converters, and their radiators, part of solarMassKg; 0 elsewhere or on beams [kg] */
    craterCableKg: number;
    /** power the crater cable and its converters lose, made by the rim arrays; 0 elsewhere or on beams [W] */
    craterCableLossW: number;
    /** crater cable voltage, line to line; 0 elsewhere or on beams [V] */
    craterCableV: number;
    /** lasers, beam directors, and receivers that carry a polar solar plant's power to the crater floor, part of solarMassKg; 0 at the equator [kg] */
    beamHardwareKg: number;
    /** receiver area on the crater floor that keeps its cells inside their temperature; 0 at the equator [m^2] */
    beamReceiverM2: number;
    /** whole beams, one receiver of radius rReceiver each; 0 at the equator [1] */
    beamLinks: number;
    /** [W] */
    beamedFloorPowerW: number | null;
    /** [W] */
    beamDeliveryMarginW: number | null;
    /** [W] */
    solarDeliveredCapacityW: number;
    /** array output in full sun, delivered, over the load [1] */
    solarArrayRatio: number;
    /** hours of the load the storage carries [h] */
    solarStorageHours: number;
    /** fuel cells with their tanks, or batteries [kg] */
    solarStorageKg: number;
    /** [h] */
    siteDayHours: number;
    /** [h] */
    siteNightHours: number;
    siteProfile: PolarProfileSummary;
  };
  logistics: {
    /** [kg] */
    payloadPerMissionKg: number;
    /** mass in low Earth orbit per landing [kg] */
    launchMassPerMissionKg: number;
    /** product each landed kilogram is measured against: O2, water, usable propellant, or the Sabatier products [kg/day] */
    productKgPerDay: number;
    /** [kg] */
    totalInfraMassKg: number;
    nMissions: number;
    /** annual product × mission years × gearRatio / landed plant mass [kg/kg] */
    leverageL: number;
    /** landed plant mass / product [day] */
    plantMassThroughputDays: number;
    manifest: ManifestRow[];
  };
  /** deployment-to-end mass ledger in kg of LEO mass; see modules/campaign.ts */
  campaign: CampaignResult;
  /** null unless a refuelling demand is set and the plant makes propellant for its lander */
  refuel: RefuelResult | null;
  metal: MetalResult;
  /** null unless the plant sells to an orbiting depot, and each flight leaves something there */
  depot: DepotResult | null;
  /** the refuelled delivery lander; null when landers are used once, or it cannot help */
  haul: HaulResult | null;
  /** null unless the equatorial plant reduces ilmenite */
  ilmenite: IlmeniteResult | null;
  /** tankers and the mine's power link when the polar plant stands on the ridge; null otherwise */
  ridgePlant: RidgePlantResult | null;
  /** landing zones, ejecta berms, and habitat cover dug by the fleet; see modules/sitePrep.ts */
  sitePrep: SitePrepResult;
  dose: DoseResult;
  materials: {
    flows: MaterialFlow[];
    balances: ProcessBalance[];
    /** [kg/day] */
    maxAbsResidualKgPerDay: number;
  };
  construction: {
    /** [t/yr] */
    slagPerYearT: number;
    /** [m] */
    shieldFullBalanceM: number;
    /** [m] */
    shieldDesignM: number;
    /** [K] */
    maxSafeCoolingDeltaK: number;
    /** [Pa] */
    padShearPa: number;
    padJointUtilization: number;
    padsPerYear: number;
    daysToShieldHabitat: number;
  };
  warnings: Warning[];
}

export interface SitePrepResult {
  /** whole prepared zones [1] */
  landingZones: number;
  /** [m] */
  landingZoneDiameterM: number;
  /** centre to centre, with a berm between [m] */
  landingSpacingM: number;
  /** steepest ejecta a zone's cut and berm stop, for a lander at the edge of its landing accuracy [deg] */
  ejectaAngleDeg: number;
  /** [kg] */
  zoneCutKg: number;
  /** [kg] */
  landingBermKg: number;
  /** [kg] */
  habitatCoverKg: number;
  /** plant tailings heaped as fill, which the fleet does not dig [kg] */
  tailingsFillKg: number;
  /** the larger of cut and fill, less any tailings, which the fleet moves [kg] */
  movedKg: number;
  /** [day]; null when alongside production leaves the fleet no spare capacity */
  days: number | null;
  /** digging and hauling energy, reported but not charged to the power plant [kWh] */
  energyKWh: number;
  /** [kg] */
  extraExcavatorKg: number;
  /** weight of the habitat's cover on its roof [Pa] */
  coverPressurePa: number;
  /** whole reusable landing pads [1] */
  landingPads: number;
  /** surfaced area of one pad [m^2] */
  padAreaM2: number;
  /** building every pad, after the digging [day] */
  padDays: number;
  /** sintering energy, reported but not charged to the power plant [kWh] */
  padEnergyKWh: number;
  /** construction equipment and polymer landed, zero without pads [kg] */
  padMassKg: number;
  /** haul loop graded and compacted, zero on bare ground [km] */
  roadKm: number;
  /** building the road [day] */
  roadDays: number;
  /** building the road, reported but not charged to the power plant [kWh] */
  roadEnergyKWh: number;
  /** drive unit, grader, and compactor landed for the road [kg] */
  roadMassKg: number;
}

export interface SimulationOptions {
  powerStrategy?: PowerStrategy;
  supplementalLoads?: readonly SimulationSupplementalLoad[];
  supplementalMasses?: readonly SimulationSupplementalMass[];
}

export interface SimulationSupplementalLoad {
  id: string;
  label: string;
  powerW: number;
  disposition: "useful" | "loss";
}

export interface SimulationSupplementalMass {
  subsystem: string;
  massKg: number;
}

export interface TimeseriesOptions {
  cycles: number;
  samplesPerCycle: number;
}

export interface TimeseriesPoint {
  /** [h] */
  tHours: number;
  daylight: boolean;
  /** [W] */
  solarOutputW: number;
  /** [W] */
  loadW: number;
  /** [0..1] */
  batterySoC: number;
  /** [kg] */
  tankFillKg: number;
  /** [kg/day] */
  boiloffKgPerDay: number;
  /** [kg/day] */
  netProductionKgPerDay: number;
  illumination: number;
  receiverVisibility: number;
  /** [K] */
  surfaceTemperatureK: number;
  /** the Sun's bearing from Earth's at a named ridge, clockwise from above; null elsewhere [deg] */
  sunFromEarthDeg: number | null;
}

export interface TimeseriesResult {
  points: TimeseriesPoint[];
  summary: {
    minSoC: number;
    dutyCycle: number;
    /** [kg] */
    tankPeakKg: number;
    curtailedFraction: number;
  };
}

export interface UncertaintySpec {
  key: keyof SimParams;
  /** relative sigma */
  rel: number;
}

export interface UncertaintyBand {
  p10: number;
  p50: number;
  p90: number;
  mean: number;
}

export type UncertaintyResult = Record<"plantMassThroughputDays" | "secTotal" | "nMissions" | "leverageL", UncertaintyBand>;

/** The plant target sized to a refuelling demand, from `sizeToDemand()`. */
export interface DemandSizing {
  /** smallest plant target at which every component the plant makes meets its demand; in the product the target is set in [kg/day] */
  targetKgPerDay: number;
  /** the component that meets its demand last, and so sets the size: usually hydrogen in polar propellant mode, oxygen at the equator */
  limitedBy: "oxygen" | LanderFuel;
  /** "within" the target's bounds; "min" when even the smallest plant meets the demand; "unmet" when no size within the bounds meets it, and the target is the size that comes closest */
  bound: "within" | "min" | "unmet";
}

export interface TankerDesign {
  /** empty [kg] */
  massKg: number;
  /** [kg] */
  tankKg: number;
  /** [kg] */
  batteryKg: number;
  /** loaded, mine to ridge [Wh] */
  climbWh: number;
  /** empty, ridge to mine [Wh] */
  descentWh: number;
}

export interface MinePowerResult {
  /** power the ridge sends the mine [W]; 0 when the mine has its own reactor */
  sentW: number;
  /** [kg] */
  massKg: number;
  /** whole laser beams [1] */
  beamLinks: number;
}

/** A polar plant on the ridge with its mine in the crater; see modules/ridgePlant.ts. */
export interface RidgePlantResult {
  /** whole tankers, at least two [1] */
  tankerCount: number;
  /** one empty tanker [kg] */
  tankerMassKg: number;
  /** [kg] in each tanker */
  tankerBatteryKg: number;
  /** [kg] */
  tankerFleetKg: number;
  /** [1/day] */
  tripsPerDay: number;
  /** one way [h] */
  driveHours: number;
  /** filling, drives, and the ridge stop [h] */
  cycleHours: number;
  /** [Wh] */
  roundTripWh: number;
  /** driving, thawing, and standing power [W] */
  haulPowerW: number;
  /** [W] */
  thawPowerW: number;
  /** excavators, water extractor, and the filling tanker [W] */
  minePowerW: number;
  /** [W] */
  ridgePowerW: number;
  /** [W] */
  linkSentW: number;
  /** [W] */
  linkLossW: number;
  /** [kg] */
  linkMassKg: number;
  /** whole laser beams to the mine [1] */
  linkBeams: number;
  /** regolith moved to bury or berm the mine's own reactor; 0 without one [kg] */
  mineReactorEarthworkKg: number;
  /** what the ridge's power system makes: the ridge's own load and what it sends the mine [W] */
  busPowerW: number;
}
