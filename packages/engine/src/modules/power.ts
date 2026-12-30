import { PHYSICAL_CONSTANTS } from "../constants";
import { arrayDust } from "./dust";
import { profileSpans, ridgeLightSpans, sizeForLight } from "./light";
import { mareCycle, polarLight, resolvePolarProfile, measuredRidge } from "./siteProfile";
import type {
  PolarProfileSummary,
  PowerStrategy,
  SimParams,
  Warning
} from "../types";

export interface PowerOutput {
  architecture: "solar" | "nuclear";
  solarMassKg: number;
  nuclearMassKg: number;
  solarArrayM2: number;
  arrayDustMgCm2: number;
  arrayDustTransmittance: number;
  radiatorM2: number;
  radiatorMassKg: number;
  radiatorEffectiveK: number;
  radiatorHotK: number;
  converterOutputFraction: number;
  shieldMassKg: number;
  cableMassKg: number;
  cableLossW: number;
  converterLossW: number;
  converterRadiatorM2: number;
  converterRadiatorKg: number;
  terrainClearKm: number;
  cableRadiusToSkinDepth: number;
  reactorEarthworkKg: number;
  stringFixedKg: number;
  reactorsInstalled: number;
  reactorUnitKwe: number;
  outputWithReactorDown: number;
  stirlingUnits: number;
  cableVoltageV: number;
  horizonKm: number;
  fissionThermalW: number;
  nuclearSpecificKgPerKw: number;
  pCritW: number;
  pCritDynamicW: number;
  solarSlopeKgPerKw: number;
  craterCableKg: number;
  craterCableLossW: number;
  craterCableV: number;
  beamHardwareKg: number;
  beamReceiverM2: number;
  beamLinks: number;
  beamedFloorPowerW: number | null;
  beamDeliveryMarginW: number | null;
  solarDeliveredCapacityW: number;
  solarArrayRatio: number;
  solarStorageHours: number;
  solarStorageKg: number;
  siteDayHours: number;
  siteNightHours: number;
  siteProfile: PolarProfileSummary;
  selectedPowerMassKg: number;
  warnings: Warning[];
}

/**
 * Shield mass at a power [kg]: MshieldKg up to its reference power refKw, then
 * times (kw / refKw)^nShield above it. A smaller reactor keeps the reference
 * shield. The engine calls it on reactor heat; the power chart calls it on
 * electrical output with `shieldRefKwe`.
 */
export function shieldMassKg(MshieldKg: number, refKw: number, nShield: number, kw: number): number {
  return MshieldKg * Math.max(1, kw / refKw) ** nShield;
}

/** Reactors that share the load, and those landed with the spares [count]. */
export function reactorFleet(params: SimParams): { running: number; installed: number } {
  const running = Math.max(1, Math.floor(params.nReactors));
  return { running, installed: running + Math.max(0, Math.floor(params.nReactorsSpare)) };
}

/** Whether the case uses NASA's near-term reactor masses, which cover Brayton and Stirling units. */
export function nearTermFission(params: SimParams): boolean {
  return params.fissionMassBasis === "nearTerm" && params.fissionConverter !== "thermoelectric";
}

/**
 * Separation at which one reactor would give the crew the dose that all the
 * running ones give together [km]. Doses add and fall as 1/d^2, so N reactors
 * have to stand sqrt(N) times farther off (Colozza 2020, NASA/CR-2020-220368:
 * 1.15, 1.99, and 2.81 km for one, three, and six).
 */
function doseSeparationKm(params: SimParams): number {
  return params.dSeparationKm / Math.sqrt(reactorFleet(params).running);
}

/** One reactor's shield relative to a lone one at the reference separation: (dShieldRefKm / doseSeparationKm)^nShieldDistance [1]. */
export function shieldDistanceFactor(params: SimParams): number {
  return (PHYSICAL_CONSTANTS.dShieldRefKm.value / doseSeparationKm(params)) ** params.nShieldDistance;
}

/**
 * Separation past which terrain alone keeps a hidden reactor's dose under the
 * crew's limit [km]. NASA's Monte Carlo runs give 0.096 rem/yr at 1 km from an
 * unshielded reactor in a 3 m depression; the dose is taken as proportional to
 * reactor heat and falling as 1/d^2. The study does not state its reactor's
 * heat; it is taken as the shield's reference, NASA's 40 kWe design. Pass the
 * heat of every running reactor for the plant's own distance.
 */
export function terrainClearKm(params: SimParams, thermalKw: number): number {
  const share = PHYSICAL_CONSTANTS.HTerrainRemPerYr.value / PHYSICAL_CONSTANTS.HCrewLimitRemPerYr.value;
  return Math.sqrt((share * thermalKw) / params.QshieldRefKwt);
}

/**
 * One reactor's shield at its heat and the case's siting and separation [kg].
 * Where the shield protects the crew, it allows for the other running reactors.
 * A near-term unit's shield shrinks below the reference heat as well.
 * A surface reactor's shield follows the power law of `shieldMassKg` times the
 * distance factor: a closer outpost needs a thicker shield and a wider shadow
 * (Mason 2025's 52°, 36°, and 22° included angles at 0.5, 1, and 2 km). A
 * buried reactor's regolith shields the outpost, and its Earth-delivered
 * shield protects the equipment above the hole, so separation does not size it
 * (FSP 2008's emplaced reactor). A bermed reactor stands on the surface inside
 * a regolith ring; its Earth-delivered shield is mostly sized by the equipment
 * above it, so moving out past dBermRefKm saves nothing, and moving in costs
 * what a surface shield would (NASA/TM-2010-216772 case B). A reactor hidden
 * behind terrain keeps only the shield that protects its own equipment, past
 * terrainClearKm; closer in it grows as a surface shield does, and it is never
 * heavier than that shield.
 */
export function fissionShieldKg(params: SimParams, thermalKw: number): number {
  const sized = (referenceKg: number): number =>
    nearTermFission(params)
      ? referenceKg * (Math.max(0, thermalKw) / params.QshieldRefKwt) ** params.nShield
      : shieldMassKg(referenceKg, params.QshieldRefKwt, params.nShield, thermalKw);
  const separationKm = doseSeparationKm(params);
  if (params.fissionSiting === "buried") {
    return sized(params.MshieldBuriedKg);
  }
  if (params.fissionSiting === "berm") {
    const closer = Math.max(1, PHYSICAL_CONSTANTS.dBermRefKm.value / separationKm) ** params.nShieldDistance;
    return sized(params.MshieldBermKg) * closer;
  }
  const surface = sized(params.MshieldKg) * shieldDistanceFactor(params);
  if (params.fissionSiting === "terrain") {
    const closer = Math.max(1, terrainClearKm(params, thermalKw) / separationKm) ** params.nShieldDistance;
    return Math.min(surface, sized(params.MshieldTerrainKg) * closer);
  }
  return surface;
}

/**
 * Efficiencies of the power conversion at the reactor's end and the outpost's
 * end of the cable [1]. Sending: a Brayton alternator's high-frequency
 * three-phase output feeds an AC line through a step-up transformer alone; a
 * Stirling, or any converter feeding a DC line, needs an active rectifier to a
 * DC link and one switching stage with a transformer (an inverter for AC, a
 * DC-DC converter for DC). Receiving: an AC line steps down through a
 * transformer and a DC line through a DC-DC converter, then the power
 * distribution unit.
 */
export function converterEfficiencies(params: SimParams): { sending: number; receiving: number } {
  const ac = params.cableForm === "ac";
  // Thermoelectric output is already DC: one switching stage, an inverter or a DC-DC converter.
  const sending =
    ac && params.fissionConverter === "brayton"
      ? params.etaTransformer
      : params.fissionConverter === "thermoelectric"
        ? params.etaDcDcConverter
        : params.etaRectifier * params.etaDcDcConverter;
  const receiving = (ac ? params.etaTransformer : params.etaDcDcConverter) * params.etaPowerDistribution;
  return { sending, receiving };
}

/** Fraction of the power entering the cable that leaves it at the outpost [1]. */
export function cableEfficiency(params: SimParams): number {
  return 1 - params.fCableLossPerKm * params.dSeparationKm;
}

/**
 * Fraction of the fission plant's electrical output delivered to the outpost's
 * loads [1]: the converters at both ends and the cable between them.
 */
export function lineEfficiency(params: SimParams): number {
  const { sending, receiving } = converterEfficiencies(params);
  return sending * cableEfficiency(params) * receiving;
}

/**
 * Radiating area for the converters' losses, per kW reaching the outpost's
 * loads and control electronics [m^2/kW]. Each power string has its own sending
 * converter and radiator (Mason 2006), so spare strings carry spare ones; the
 * outpost has one. They run at TConverterK, far cooler than the reactor's.
 */
function converterRadiatorM2PerKw(params: SimParams): number {
  const { sending, receiving } = converterEfficiencies(params);
  const lossKw = (powerStrings(params).capacity * (1 - sending)) / lineEfficiency(params) + (1 / receiving - 1);
  return (1000 * lossKw) / converterRadiatorFlux(params);
}

/** Net flux from the converters' radiators, with the main radiator's emissivity and fin efficiency [W/m^2]. */
export function converterRadiatorFlux(params: SimParams): number {
  const k = params.etaRad * params.epsRad * PHYSICAL_CONSTANTS.sigma.value;
  return Math.max(1e-9, k * (params.TConverterK ** 4 - params.Tenv ** 4));
}

/** Power entering the cable for a delivered output [kW]: grossed up for the cable and the outpost's converter. */
export function cableInputKw(params: SimParams, deliveredKwe: number): number {
  return deliveredKwe / (cableEfficiency(params) * converterEfficiencies(params).receiving);
}

/**
 * Regolith moved to site the reactor [kg]; 0 on the open surface. Buried:
 * Mason 2006's 2 m wide, 4 m deep excavation, its cross-section grown with
 * reactor heat as the plug shield that covers it (max(1, Q / QshieldRefKwt)^nShield).
 * Berm: a ring at rReactorBermM, half-round in section (NASA/TM-2010-216772,
 * Fig. 2-4), which clears the reactor's equipment, not its core, so heat does
 * not widen it.
 */
export function reactorEarthworkKg(params: SimParams, thermalKw: number): number {
  if (params.fissionSiting === "berm") {
    const section = (Math.PI / 2) * params.hReactorBermM ** 2;
    return PHYSICAL_CONSTANTS.rhoBerm.value * section * 2 * Math.PI * params.rReactorBermM;
  }
  if (params.fissionSiting !== "buried") {
    return 0;
  }
  const area =
    Math.PI * (params.dReactorHoleM / 2) ** 2 * Math.max(1, thermalKw / params.QshieldRefKwt) ** params.nShield;
  return params.rhoReg * area * params.zReactorHoleM;
}

/** Regolith moved to site a fission plant that delivers `kwe`, a hole or berm for each reactor [kg]. */
export function reactorEarthworkAtKwe(params: SimParams, kwe: number): number {
  const { running, installed } = reactorFleet(params);
  return installed * reactorEarthworkKg(params, (kwe / running + params.PControlKw) / lineEfficiency(params) / fissionPlant(params).eta);
}

const CABLE_V_MIN = 10;
const CABLE_BISECTIONS = 80;

export interface CableDesign {
  /** line-to-line voltage, RMS for AC [V] */
  voltageV: number;
  /** each conductor's cross-section [m^2] */
  conductorAreaM2: number;
  /** each conductor's insulation thickness [m] */
  insulationM: number;
  /** all conductors: two for DC, three for AC [kg/km] */
  conductorKgPerKm: number;
  /** all conductors' insulation [kg/km] */
  insulationKgPerKm: number;
  /** the outer jacket [kg/km] */
  jacketKgPerKm: number;
  /** an AC conductor's radius over its skin depth at fAcHz; 0 for DC [1] */
  radiusToSkinDepth: number;
}

/**
 * Reactor-to-outpost cable at a sent electrical power. Aluminium conductors,
 * each insulated with FEP at a fixed design stress, inside one FEP jacket. DC
 * is a bipolar line: two conductors, each at half the line voltage V to
 * ground, A = 2 rho P / (V^2 f). AC is a three-phase line at unity power
 * factor: three conductors, each insulated for its peak voltage to ground
 * V sqrt(2/3), A = rho P / (V^2 f). Areas are floored at the 16 AWG minimum.
 * A higher voltage shrinks the conductor as 1/V^2 and thickens the insulation
 * as V; the voltage (line to line, RMS for AC) is the one that minimizes their
 * mass, found by bisection on the sign of the slope, and capped so the peak
 * voltage to ground stays within VCableMaxV / 2.
 */
export function cableDesign(params: SimParams, sentKwe: number): CableDesign {
  const rho = PHYSICAL_CONSTANTS.rhoAluminumOhmM.value;
  const rhoM = PHYSICAL_CONSTANTS.densityAluminumKgPerM3.value;
  const rhoI = PHYSICAL_CONSTANTS.densityFEPKgPerM3.value;
  const stress = PHYSICAL_CONSTANTS.EInsulationVPerM.value;
  const jacket = PHYSICAL_CONSTANTS.tCableJacketM.value;
  const aMin = PHYSICAL_CONSTANTS.AConductorMinM2.value;
  const ac = params.cableForm === "ac";
  const conductors = ac ? 3 : 2;
  const peakToGround = ac ? Math.sqrt(2 / 3) : 0.5;
  const bundle = ac ? 1 + 2 / Math.sqrt(3) : 2;
  const lossPerM = params.fCableLossPerKm / 1000;
  const areaCoefficient = ((ac ? 1 : 2) * rho * Math.max(sentKwe, 0) * 1000) / lossPerM;
  const vMax = (params.VCableMaxV * 0.5) / peakToGround;
  const slopeSign = (v: number): number => {
    const area = areaCoefficient / v ** 2;
    const radius = Math.sqrt(area / Math.PI);
    const thickness = (peakToGround * v) / stress;
    return -conductors * rhoM * area + rhoI * Math.PI * (conductors * thickness ** 2 + bundle * jacket * (thickness - radius));
  };
  let lo = CABLE_V_MIN;
  let hi = Math.max(lo, Math.min(Math.sqrt(areaCoefficient / aMin), vMax));
  let voltage: number;
  if (hi === lo || slopeSign(hi) < 0) {
    voltage = hi;
  } else {
    for (let i = 0; i < CABLE_BISECTIONS; i++) {
      const mid = Math.sqrt(lo * hi);
      if (slopeSign(mid) < 0) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    voltage = hi;
  }
  const area = Math.max(aMin, areaCoefficient / voltage ** 2);
  const radius = Math.sqrt(area / Math.PI);
  const thickness = (peakToGround * voltage) / stress;
  const bundleRadius = bundle * (radius + thickness);
  const skinDepth = Math.sqrt(rho / (Math.PI * params.fAcHz * PHYSICAL_CONSTANTS.mu0.value));
  return {
    voltageV: voltage,
    radiusToSkinDepth: ac ? radius / skinDepth : 0,
    conductorAreaM2: area,
    insulationM: thickness,
    conductorKgPerKm: conductors * area * rhoM * 1000,
    insulationKgPerKm: conductors * Math.PI * (2 * radius * thickness + thickness ** 2) * rhoI * 1000,
    jacketKgPerKm: Math.PI * (2 * bundleRadius * jacket + jacket ** 2) * rhoI * 1000
  };
}

/** Reactor-to-outpost cable mass at a sent electrical power [kg]: the fixed mass per km plus the designed cable. */
export function cableMassKg(params: SimParams, sentKwe: number): number {
  const design = cableDesign(params, sentKwe);
  const perKm = params.kCableKgPerKm + design.conductorKgPerKm + design.insulationKgPerKm + design.jacketKgPerKm;
  return params.dSeparationKm * perKm;
}

/** Whether the plant on the crater floor takes its solar power down a cable from the rim. */
export function craterCabled(params: Pick<SimParams, "site" | "polarLayout" | "craterSupply">): boolean {
  return params.site === "polar" && params.polarLayout === "crater" && params.craterSupply === "cable";
}

/** Whether laser beams carry power into the crater: to a plant on its floor, or to a ridge plant's mine. */
export function craterBeamed(params: Pick<SimParams, "site" | "polarLayout" | "craterSupply" | "minePower">): boolean {
  return params.site === "polar" && (params.polarLayout === "crater" ? params.craterSupply : params.minePower) === "beam";
}

/** A cable from a sunlit bus to a load in the crater. */
export interface CableLink {
  /** power taken from the sunlit bus [W] */
  sentW: number;
  /** cable, converters, and the converters' radiators [kg] */
  massKg: number;
  /** [V] */
  voltageV: number;
}

/**
 * The bus in the light is DC, so the sending end is one switching stage
 * whichever form the line takes. The cable is the reactor's design at its own
 * length and loss, with converters charged per kW through each end.
 */
export function cableLink(params: SimParams, lengthKm: number, lossPerKm: number, deliveredW: number): CableLink {
  const line: SimParams = { ...params, dSeparationKm: lengthKm, fCableLossPerKm: lossPerKm };
  const receivedW = deliveredW / converterEfficiencies(line).receiving;
  const cableW = receivedW / cableEfficiency(line);
  const sentW = cableW / params.etaDcDcConverter;
  const heatW = sentW - cableW + (receivedW - deliveredW);
  return {
    sentW,
    massKg:
      cableMassKg(line, cableW / 1000) +
      (params.kPmadKgPerKw * (cableW + receivedW)) / 1000 +
      (params.kConverterRadiatorKgPerM2 * heatW) / converterRadiatorFlux(params),
    voltageV: cableDesign(line, cableW / 1000).voltageV
  };
}

/** The crater cable at a delivered load. */
function craterCable(params: SimParams, deliveredW: number): CableLink {
  return cableLink(params, params.dCraterCableKm, params.fCraterCableLoss / params.dCraterCableKm, deliveredW);
}

/**
 * Line-of-sight distance over a smooth Moon between the reactor's core and the
 * outpost [km]: sqrt(2 R h_reactor) + sqrt(2 R h_outpost). A buried reactor's
 * core is at the surface or below it.
 */
export function horizonKm(params: SimParams): number {
  const reactorM = params.fissionSiting === "buried" ? 0 : params.hReactorM;
  const radius = PHYSICAL_CONSTANTS.rMoonM.value;
  return (Math.sqrt(2 * radius * reactorM) + Math.sqrt(2 * radius * params.hOutpostM)) / 1000;
}

/** Delivered output at which the shield reaches its reference heat [kW]. */
export function shieldRefKwe(params: SimParams): number {
  return Math.max(1e-6, params.QshieldRefKwt * fissionEfficiency(params) * lineEfficiency(params) - params.PControlKw);
}

/**
 * Solar/nuclear crossover [kW]: beta P = Mshield max(1, P / Pref)^n + alpha P.
 * Below the shield's reference power the shield is fixed and this is
 * Mshield / (beta - alpha); above it the closed form of the power law.
 */
export function pCritKw(MshieldKg: number, beta: number, alpha: number, shieldRefKw = 1, nShield = 0): number | null {
  if (beta <= alpha) {
    return null;
  }
  const fixed = MshieldKg / (beta - alpha);
  if (fixed <= shieldRefKw || nShield === 0) {
    return fixed;
  }
  return (MshieldKg / ((beta - alpha) * shieldRefKw ** nShield)) ** (1 / (1 - nShield));
}

/**
 * Solar specific mass after `tYears` of array degradation [kg/kW].
 * Exported so UI charts plot the same slope the crossover is derived from.
 */
export function solarSlopeAtYear(beta: number, dSolar: number, tYears: number): number {
  return beta / (1 - dSolar) ** tYears;
}

/**
 * Nuclear specific mass after `tYears` of reactor derating [kg/kW].
 * Exported so UI charts plot the same slope the crossover is derived from.
 */
export function nuclearSlopeAtYear(alpha: number, dNuclear: number, tYears: number): number {
  return alpha * (1 + dNuclear * tYears);
}

export function pCritDynamicKw(
  MshieldKg: number,
  beta: number,
  alpha: number,
  dSolar: number,
  dNuclear: number,
  tYears: number,
  shieldRefKw = 1,
  nShield = 0
): number | null {
  return pCritKw(
    MshieldKg,
    solarSlopeAtYear(beta, dSolar, tYears),
    nuclearSlopeAtYear(alpha, dNuclear, tYears),
    shieldRefKw,
    nShield
  );
}

/** Temperatures and per-unit-flow work and heat of a recuperated Brayton cycle [K]. */
export interface BraytonCycle {
  /** Compressor pressure ratio the cycle runs at [1] */
  pressureRatio: number;
  compressorExitK: number;
  turbineExitK: number;
  heaterInletK: number;
  /** Gas cooler inlet, where the recuperator hands the waste heat to the radiator loop [K] */
  coolerInletK: number;
  /** Net work over mass flow times heat capacity [K] */
  netWorkK: number;
  /** Reactor heat over mass flow times heat capacity [K] */
  heatInK: number;
}

const RP_MIN = 1.05;
const RP_MAX = 8;
const RP_GRID = 48;
const RP_BISECTIONS = 60;

/**
 * Recuperated closed Brayton cycle on an ideal monatomic gas at a pressure
 * ratio: turbine inlet at Tsource, compressor inlet at Tsink. Work and heat are
 * per unit mass flow and heat capacity, so their ratio is the cycle efficiency.
 */
export function braytonCycleAt(params: SimParams, rp: number): BraytonCycle {
  const gamma = PHYSICAL_CONSTANTS.gammaHeXe.value;
  const k = (gamma - 1) / gamma;
  const t1 = params.Tsink;
  const t3 = params.Tsource;
  const t2 = t1 * (1 + (rp ** k - 1) / params.etaCompressor);
  const expansion = Math.max(1, rp * (1 - params.fPressureLoss));
  const t4 = t3 * (1 - params.etaTurbine * (1 - expansion ** -k));
  const t5 = t2 + params.epsRecuperator * Math.max(0, t4 - t2);
  return {
    pressureRatio: rp,
    compressorExitK: t2,
    turbineExitK: t4,
    heaterInletK: t5,
    coolerInletK: t4 - (t5 - t2),
    netWorkK: t3 - t4 - (t2 - t1),
    heatInK: t3 - t5
  };
}

/**
 * The cycle the plant runs. Converters are built once, at the best pressure
 * ratio for Tsource and Tsink. A reactor run dTBraytonDerateK cooler keeps
 * their speed, pressure ratio, and gas flow, so each makes outputFraction of
 * its design power (Johnson & Mason 2005 find the pressure ratio and the flow
 * also fall a little, so this errs high).
 */
export function braytonOperating(params: SimParams): { design: BraytonCycle; cycle: BraytonCycle; outputFraction: number } {
  const design = braytonCycle(params);
  if (params.dTBraytonDerateK <= 0) {
    return { design, cycle: design, outputFraction: 1 };
  }
  const cycle = braytonCycleAt({ ...params, Tsource: params.Tsource - params.dTBraytonDerateK }, design.pressureRatio);
  const outputFraction = design.netWorkK > 0 ? Math.max(1e-9, cycle.netWorkK / design.netWorkK) : 1;
  return { design, cycle, outputFraction };
}

/** Net work over heat for a cycle, times the alternator's efficiency [1]. */
function cycleEfficiency(params: SimParams, cycle: BraytonCycle): number {
  if (cycle.netWorkK <= 0 || cycle.heatInK <= 0) {
    return 1e-9;
  }
  return Math.max(1e-9, (cycle.netWorkK / cycle.heatInK) * params.etaAlternator);
}

/** Sign-carrying numerator of d(netWork / heatIn) / d(pressure ratio), from braytonCycleAt's own terms. */
function braytonSlope(params: SimParams, rp: number): number {
  const gamma = PHYSICAL_CONSTANTS.gammaHeXe.value;
  const k = (gamma - 1) / gamma;
  const t1 = params.Tsink;
  const t3 = params.Tsource;
  const loss = 1 - params.fPressureLoss;
  const t2 = t1 * (1 + (rp ** k - 1) / params.etaCompressor);
  const dt2 = (t1 * k * rp ** (k - 1)) / params.etaCompressor;
  const expansion = rp * loss;
  let t4 = t3;
  let dt4 = 0;
  if (expansion > 1) {
    t4 = t3 * (1 - params.etaTurbine * (1 - expansion ** -k));
    dt4 = -t3 * params.etaTurbine * k * expansion ** (-k - 1) * loss;
  }
  let t5 = t2;
  let dt5 = dt2;
  if (t4 > t2) {
    t5 = t2 + params.epsRecuperator * (t4 - t2);
    dt5 = dt2 + params.epsRecuperator * (dt4 - dt2);
  }
  const netWork = t3 - t4 - (t2 - t1);
  return (-dt4 - dt2) * (t3 - t5) + netWork * dt5;
}

/**
 * The Brayton cycle at the pressure ratio that maximizes its efficiency. A
 * log-spaced grid over RP_MIN..RP_MAX finds the best point; bisection on the
 * sign of the analytic slope between its neighbours then finds the optimum.
 * Bisecting a slope, unlike comparing two nearly equal efficiencies, converges
 * to the same pressure ratio in any floating-point implementation.
 */
export function braytonCycle(params: SimParams): BraytonCycle {
  const value = (rp: number): number => {
    const cycle = braytonCycleAt(params, rp);
    return cycle.heatInK > 0 ? cycle.netWorkK / cycle.heatInK : -1e9;
  };
  const grid = Array.from({ length: RP_GRID }, (_, i) => RP_MIN * (RP_MAX / RP_MIN) ** (i / (RP_GRID - 1)));
  let best = 0;
  let bestValue = value(grid[0]!);
  for (let i = 1; i < RP_GRID; i++) {
    const v = value(grid[i]!);
    if (v > bestValue) {
      best = i;
      bestValue = v;
    }
  }
  let lo = grid[Math.max(0, best - 1)]!;
  let hi = grid[Math.min(RP_GRID - 1, best + 1)]!;
  for (let i = 0; i < RP_BISECTIONS; i++) {
    const mid = (lo + hi) / 2;
    const cycle = braytonCycleAt(params, mid);
    const rising = cycle.netWorkK > 0 && cycle.heatInK > 0 ? braytonSlope(params, mid) > 0 : mid < grid[best]!;
    if (rising) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return braytonCycleAt(params, (lo + hi) / 2);
}

/**
 * Fission conversion efficiency, electrical output over reactor heat [1].
 * Brayton: the running cycle's net work over its heat input at its converters'
 * pressure ratio, times the alternator and power conditioning efficiency. Stirling: a
 * fraction of Carnot that rises with the Carnot efficiency, fCarnotStirling at
 * 0.5 and dfCarnotStirling per unit (Mason 2006's two Stirlings).
 * Thermoelectric: Carnot times (sqrt(1 + ZT) - 1) / (sqrt(1 + ZT) + Tcold / Thot).
 */
export function fissionEfficiency(params: SimParams): number {
  const carnot = 1 - params.Tsink / params.Tsource;
  if (params.fissionConverter === "stirling") {
    // Between nothing and Carnot itself: the line extrapolated past Mason's designs must not beat Carnot.
    const fraction = Math.min(1, Math.max(0, params.fCarnotStirling + params.dfCarnotStirling * (carnot - 0.5)));
    return Math.max(1e-9, carnot * fraction);
  }
  if (params.fissionConverter === "thermoelectric") {
    const root = Math.sqrt(1 + params.zTThermoelectric);
    return Math.max(1e-9, (carnot * (root - 1)) / (root + params.Tsink / params.Tsource));
  }
  return cycleEfficiency(params, braytonOperating(params).cycle);
}

/**
 * Radiator coolant's cold and hot ends [K]. Brayton: a counterflow gas cooler
 * takes the gas from its inlet T6 to the compressor inlet. The coolant enters
 * at T6 - (T6 - Tsink) / epsGasCooler and, carrying crGasCooler times the gas's
 * heat capacity flow, leaves (T6 - Tsink) / crGasCooler hotter. Stirling and thermoelectric: reject at the cold end.
 */
export function radiatorTemperaturesK(params: SimParams): { coldK: number; hotK: number } {
  if (params.fissionConverter === "stirling" || params.fissionConverter === "thermoelectric") {
    return { coldK: params.Tsink, hotK: params.Tsink };
  }
  const gasK = Math.max(0, braytonOperating(params).cycle.coolerInletK - params.Tsink);
  const coldK = params.Tsink + gasK - gasK / params.epsGasCooler;
  return { coldK, hotK: coldK + gasK / params.crGasCooler };
}

/** Antiderivative of 1 / (T^4 - a^4) with respect to T, for T > a. */
function inverseFluxIntegral(t: number, a: number): number {
  return Math.log((t - a) / (t + a)) / (4 * a ** 3) - Math.atan(t / a) / (2 * a ** 3);
}

/**
 * Net radiated flux averaged over the radiator, its coolant falling linearly
 * in temperature from the hot end to the cold [W/m^2].
 */
export function radiatorFluxWPerM2(params: SimParams): number {
  const k = params.etaRad * params.epsRad * PHYSICAL_CONSTANTS.sigma.value;
  const { coldK, hotK } = radiatorTemperaturesK(params);
  const a = params.Tenv;
  if (coldK <= a || hotK - coldK < 1e-6) {
    return k * (coldK ** 4 - a ** 4);
  }
  return (k * (hotK - coldK)) / (inverseFluxIntegral(hotK, a) - inverseFluxIntegral(coldK, a));
}

function radiatorM2PerKwAt(params: SimParams, etaTherm: number): number {
  return (1000 * (1 / etaTherm - 1)) / Math.max(1e-9, radiatorFluxWPerM2(params));
}

/**
 * Fission radiating area per kW of electrical output [m^2/kW]: the waste heat
 * per kW over the radiator's net flux to its environment.
 */
export function radiatorM2PerKw(params: SimParams): number {
  return radiatorM2PerKwAt(params, fissionEfficiency(params));
}

/** Heat rejection mass per kW of electrical output [kg/kW]: panels by their area, pumps and ducts by the heat they carry. */
function radiatorKgPerKwe(params: SimParams, etaTherm: number): number {
  return params.kRadiatorPanelKgPerM2 * radiatorM2PerKwAt(params, etaTherm) + params.kHeatTransportKgPerKwt * (1 / etaTherm - 1);
}

/**
 * Reactor and conversion specific-mass factor at a reactor heat [1]:
 * (Q / QscaleRefKwt)^(bFissionScale - 1). Below 1 the plant is past the
 * reference size and gains economy of scale.
 */
export function fissionScaleFactor(params: SimParams, thermalKw: number): number {
  return (Math.max(thermalKw, 1e-9) / params.QscaleRefKwt) ** (params.bFissionScale - 1);
}

/**
 * Power conversion and power management mass per kW of electrical output at a
 * reactor heat [kg/kW]. Brayton scales with the reactor (bFissionScale);
 * Stirling's modular convertors by bStirlingScale.
 */
export function conversionKgPerKwe(params: SimParams, thermalKw: number): number {
  if (params.fissionConverter === "stirling") {
    const stirlingScale = (Math.max(thermalKw, 1e-9) / params.QscaleRefKwt) ** (params.bStirlingScale - 1);
    return params.kConversionStirlingKgPerKwe * stirlingScale;
  }
  if (params.fissionConverter === "thermoelectric") {
    // Modular couples, no economy of scale.
    return params.kConversionThermoelectricKgPerKwe;
  }
  return params.kConversionKgPerKwe * fissionScaleFactor(params, thermalKw);
}

export const POWER_STRINGS: Record<SimParams["powerStrings"], { strings: number; capacity: number }> = {
  "4x25": { strings: 4, capacity: 1 },
  "2x50": { strings: 2, capacity: 1 },
  "4x50": { strings: 4, capacity: 2 },
  "2x100": { strings: 2, capacity: 2 },
  "3x50": { strings: 3, capacity: 1.5 },
  "1x100": { strings: 1, capacity: 1 }
};

/**
 * The plant's power conversion strings: how many, and the installed capacity
 * over what it needs [1, 1]. Mason 2025's 4 x 25% carries 100% of the power in
 * four strings; 4 x 50% and 2 x 100% carry 200%, so the plant keeps full power
 * after a failure; Mason 2001's three engines, two needed, carry 150%. NASA's
 * near-term units come with four 25% strings.
 */
export function powerStrings(params: SimParams): { strings: number; capacity: number } {
  return POWER_STRINGS[nearTermFission(params) ? "4x25" : params.powerStrings];
}

/**
 * Mass each power string carries whatever its power, times one reactor's
 * strings [kg]: a Brayton's turbomachinery loses its economy of scale in small
 * units, a Stirling's convertors much less. A near-term unit's mass has it already.
 */
export function stringFixedKg(params: SimParams): number {
  if (nearTermFission(params)) {
    return 0;
  }
  const perString =
    params.fissionConverter === "stirling"
      ? params.mStringStirlingKg
      : params.fissionConverter === "brayton"
        ? params.mStringBraytonKg
        : 0;
  return powerStrings(params).strings * perString;
}

/**
 * Stirling converters one reactor needs when none is larger than the biggest
 * built [count]. Mason 2001's Stirling masses already grow by adding modules,
 * so the count is reported and charged no extra mass.
 */
function stirlingUnitsPerReactor(params: SimParams, sentKwe: number): number {
  const { strings, capacity } = powerStrings(params);
  const perString = (sentKwe * capacity) / strings;
  return strings * Math.max(1, Math.ceil(perString / PHYSICAL_CONSTANTS.PStirlingUnitMaxKwe.value - 1e-9));
}

/** The running plant's efficiency and radiator, and the converters it had to buy. */
interface FissionPlant {
  /** Electrical output over reactor heat as run [1] */
  eta: number;
  radiatorKgPerKwe: number;
  /** The converters' own efficiency at their design temperatures [1] */
  designEta: number;
  /** Power each converter makes as run over its design output [1] */
  outputFraction: number;
}

function fissionPlant(params: SimParams): FissionPlant {
  const eta = fissionEfficiency(params);
  const base = { eta, radiatorKgPerKwe: radiatorKgPerKwe(params, eta) };
  if (params.fissionConverter !== "brayton" || params.dTBraytonDerateK <= 0) {
    return { ...base, designEta: eta, outputFraction: 1 };
  }
  const { design, outputFraction } = braytonOperating(params);
  return { ...base, designEta: cycleEfficiency(params, design), outputFraction };
}

/**
 * Reactor, conversion, and radiator of a near-term unit that delivers `kwe` [kg]:
 * a power law through NASA's 10 to 100 kWe systems (Mason 2025, Table V). They
 * are point designs, so temperatures and string layout do not move this mass.
 */
function nearTermUnitKg(params: SimParams, kwe: number): number {
  const stirling = params.fissionConverter === "stirling";
  const exponent = stirling ? params.bNearStirling : params.bNearBrayton;
  return (stirling ? params.mNearStirlingKg : params.mNearBraytonKg) * (Math.max(0, kwe) / NEAR_TERM_REF_KWE) ** exponent;
}

/** Delivered power at which the near-term unit masses are quoted: NASA's 40 kWe design [kW]. */
const NEAR_TERM_REF_KWE = 40;

/**
 * One reactor, per delivered kW: reactor, conversion, and radiator, all sized on the sent
 * power; conversion and radiator on the installed capacity, spare strings
 * included; and the converters' own radiators. Converters run below their
 * design temperature are bought at their design output.
 */
function specificKgPerKwe(params: SimParams, plant: FissionPlant, kwe: number): number {
  if (nearTermFission(params)) {
    return nearTermUnitKg(params, kwe) / Math.max(1e-12, kwe);
  }
  const { eta, radiatorKgPerKwe, designEta, outputFraction } = plant;
  const line = lineEfficiency(params);
  const heatKw = kwe / line / eta;
  const designHeatKw = kwe / line / outputFraction / designEta;
  const { capacity } = powerStrings(params);
  const perSentKwe =
    (params.kReactorKgPerKwt / eta) * fissionScaleFactor(params, heatKw) +
    capacity * (conversionKgPerKwe(params, designHeatKw) / outputFraction + radiatorKgPerKwe);
  return perSentKwe / line + params.kConverterRadiatorKgPerM2 * converterRadiatorM2PerKw(params);
}

/**
 * Fission specific mass per kW delivered at an output, excluding the shield
 * and the cable [kg/kW]: the reactor on the heat it makes and conversion and
 * power management on the sent output, both scaled with size, and the radiator
 * on its area, all grossed up for the cable's loss. Spare reactors count.
 * Defaults to the output with each reactor at the scaling reference heat.
 */
export function nuclearSpecificKgPerKw(params: SimParams, kwe?: number): number {
  const plant = fissionPlant(params);
  const { running, installed } = reactorFleet(params);
  const eachKwe = kwe === undefined ? params.QscaleRefKwt * plant.eta * lineEfficiency(params) : kwe / running;
  return (specificKgPerKwe(params, plant, eachKwe) * installed) / running;
}

/** Fission mass against delivered output and age, with the efficiency and radiator evaluated once. */
function massCurve(params: SimParams): (kwe: number, tYears: number) => number {
  const plant = fissionPlant(params);
  const { eta } = plant;
  const line = lineEfficiency(params);
  const strings = stringFixedKg(params);
  // The control electronics turn their own power to heat at the outpost.
  const control = nearTermFission(params) ? 0 : (params.kConverterRadiatorKgPerM2 * 1000 * params.PControlKw) / converterRadiatorFlux(params);
  const { running, installed } = reactorFleet(params);
  return (kwe, tYears) => {
    const load = kwe / running + params.PControlKw;
    const shield = fissionShieldKg(params, load / line / eta);
    const cable = cableMassKg(params, cableInputKw(params, load));
    const specific = specificKgPerKwe(params, plant, load);
    return installed * (shield + cable + strings + control + nuclearSlopeAtYear(specific, params.dNuclear, tYears) * load);
  };
}

/**
 * Fission system mass at a delivered electrical output after `tYears` of
 * derating [kg]: the shield and the cable plus the aged rest. The power chart draws this curve, so it
 * and the crossover come from the same mass.
 */
export function nuclearMassAtKwe(params: SimParams, kwe: number, tYears = 0): number {
  return massCurve(params)(kwe, tYears);
}

/**
 * Solar system mass at a delivered output after `tYears` of array degradation
 * [kg]. `beta` is the arrays, storage, and beams per kW, which scale with
 * output; a cable into the crater has a mass of its own at each output, and
 * does not degrade. The power chart draws this curve.
 */
export function solarMassAtKwe(params: SimParams, beta: number, kwe: number, tYears = 0): number {
  const line = craterCabled(params) ? craterCable(params, kwe * 1000).massKg : 0;
  return solarSlopeAtYear(beta, params.dSolar, tYears) * kwe + line;
}

/** Sizes tried across the crossover's 15 decades when solar can only win in the middle. */
const CROSSOVER_GRID_STEPS = 60;

/**
 * Electrical output above which fission stays lighter than solar [kW], or null
 * if it does not below 1 TW. Fission usually has the larger mass at no output
 * and the smaller slope, so the gap has one root, found by bisection on a log
 * scale. A crater cable can outweigh the smallest fission plant; solar may
 * then win only a band in the middle, and this is that band's upper end, or 0
 * when there is no such band.
 */
export function fissionCrossoverKw(params: SimParams, beta: number, tYears = 0): number | null {
  const mass = massCurve(params);
  const gap = (kw: number): number => solarMassAtKwe(params, beta, kw, tYears) - mass(kw, tYears);
  let lo = 1e-6;
  let hi = 1e9;
  if (gap(hi) <= 0) {
    return null;
  }
  if (gap(lo) > 0) {
    // Fission wins at both ends: look for solar's best size between them.
    const step = Math.pow(hi / lo, 1 / CROSSOVER_GRID_STEPS);
    let best = lo;
    let least = gap(lo);
    for (let i = 1; i < CROSSOVER_GRID_STEPS; i++) {
      const kw = lo * Math.pow(step, i);
      const at = gap(kw);
      if (at < least) {
        best = kw;
        least = at;
      }
    }
    let left = best / step;
    let right = best * step;
    for (let i = 0; i < 25; i++) {
      const a = Math.pow(left, 2 / 3) * Math.pow(right, 1 / 3);
      const b = Math.pow(left, 1 / 3) * Math.pow(right, 2 / 3);
      if (gap(a) < gap(b)) right = b;
      else left = a;
    }
    lo = Math.sqrt(left * right);
    if (gap(lo) > 0) return 0;
  }
  for (let i = 0; i < 100; i++) {
    const mid = Math.sqrt(lo * hi);
    if (gap(mid) > 0) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return hi;
}

export function siteCycleHours(params: SimParams, profile?: PolarProfileSummary): { dayHours: number; nightHours: number } {
  if (params.site === "equatorial") {
    return mareCycle(params);
  }
  const light = polarLight(params);
  const nightHours = profile?.longestReceiverOutageHours ?? light.longestShadowHours;
  const fraction = profile === undefined
    ? light.fraction
    : profile.averageDeliveredFraction;
  const cycle = profile?.cycleHours ?? nightHours / (1 - fraction);
  const dayHours = Math.max(1e-6, cycle * fraction);
  return { dayHours, nightHours };
}

/**
 * The night store: electricity back over electricity stored [1], its mass per
 * kWh delivered [kg/kWh], and the mass of its machinery per kW delivered
 * [kg/kW]. A fuel cell's tanks grow with the energy and its stacks with the
 * power; a battery is both at once.
 */
export function nightStore(params: SimParams): { roundTrip: number; kgPerKwh: number; kgPerKw: number } {
  const battery = params.storageType === "battery";
  return {
    roundTrip: battery ? params.etaBattery : params.etaRoundTrip,
    kgPerKwh: 1000 / (params.DoD * params.etaDischarge * (battery ? params.SEbattery : params.SEreactants)),
    kgPerKw: battery ? 0 : params.kFuelCellKgPerKw
  };
}

/**
 * Array output over the load [1] and the load-hours stored [h]. A single light
 * and dark cycle needs just enough array to refill the store in the light;
 * a real order of shadows is walked for the lightest pair.
 */
function solarSizing(
  params: SimParams,
  profile: PolarProfileSummary,
  cycle: { dayHours: number; nightHours: number; arrayKgPerKw: number }
): { arrayRatio: number; storageHours: number } {
  const { roundTrip, kgPerKwh } = nightStore(params);
  if (profile.mode === "scalar") {
    return { arrayRatio: 1 + cycle.nightHours / (cycle.dayHours * roundTrip), storageHours: cycle.nightHours };
  }
  const ridge = measuredRidge(params);
  const spans = profile.mode === "record" && ridge !== null ? ridgeLightSpans(ridge) : profileSpans(profile);
  return sizeForLight(spans, roundTrip, cycle.arrayKgPerKw, kgPerKwh);
}

export function simulatePower(
  params: SimParams,
  gridPowerW: number,
  profile?: PolarProfileSummary,
  strategy: PowerStrategy = "auto",
  busPowerW = gridPowerW
): PowerOutput {
  // A ridge plant's power system also makes what the link to its mine loses.
  const Pgrid = busPowerW;
  const activeProfile = profile ?? resolvePolarProfile(params).profile;
  const { dayHours, nightHours } = siteCycleHours(params, activeProfile);
  const beamed = params.polarLayout === "crater" && craterBeamed(params);
  // A cable keeps the store on the rim with the arrays, so it carries only the load and they supply its loss.
  const line = craterCabled(params) ? craterCable(params, Pgrid) : null;
  const Prim = line === null ? Pgrid : line.sentW;
  const beamTransfer = beamed ? beamEfficiency(params) : 1;
  const deliveryEfficiency = params.etaWire * beamTransfer;
  // The array still delivers its load under the dust it has gathered at the mission's end.
  const dust = arrayDust(params);
  const { arrayRatio, storageHours } = solarSizing(params, activeProfile, {
    dayHours,
    nightHours,
    arrayKgPerKw: (params.Rarray / dust.transmittance + (beamed ? beamHardware(params, 1000).massKg : 0)) / deliveryEfficiency
  });
  const Parray = (Prim * arrayRatio) / deliveryEfficiency;
  const solarDeliveredCapacityW = Parray * deliveryEfficiency * (gridPowerW / Prim);
  const solarDenominator =
    PHYSICAL_CONSTANTS.ISOLAR.value * params.etaCell * Math.cos(params.thetaSun) * params.Fdegrade;
  const arrayKw = Parray / 1000 / dust.transmittance;
  const solarArrayM2 = (arrayKw * 1000) / Math.max(1e-9, solarDenominator);
  const store = nightStore(params);
  const Mstorage = storageHours > 0 ? (Prim / 1000) * (store.kgPerKwh * storageHours + store.kgPerKw) : 0;
  const beam = beamed ? beamHardware(params, Parray) : NO_BEAM;
  const scaledSolarKg = params.Rarray * arrayKw + Mstorage + beam.massKg;
  const solarMassKg = scaledSolarKg + (line === null ? 0 : line.massKg);
  const betaSolar = scaledSolarKg / (Pgrid / 1000);

  const plant = fissionPlant(params);
  const etaTherm = plant.eta;
  // The reactor sends enough to cover the cable's loss to the outpost.
  // Each reactor also powers its distribution module's own control electronics.
  const { running, installed } = reactorFleet(params);
  const nearTerm = nearTermFission(params);
  const landed = installed / running;
  const Pload = Pgrid + running * params.PControlKw * 1000;
  const Psent = Pload / lineEfficiency(params);
  const Qfission = Psent / etaTherm;
  const Qreject = Qfission - Psent;
  const radiatorFlux = radiatorFluxWPerM2(params);
  // Spare strings carry their own converters and radiators (Mason 2001: each engine has its own radiator).
  const { capacity } = powerStrings(params);
  const radiatorM2 = (landed * capacity * Qreject) / Math.max(1e-9, radiatorFlux);
  const { coldK: radiatorColdK, hotK: radiatorHotK } = radiatorTemperaturesK(params);
  const radiatorEffectiveK =
    radiatorFlux > 0
      ? (radiatorFlux / (params.etaRad * params.epsRad * PHYSICAL_CONSTANTS.sigma.value) + params.Tenv ** 4) ** 0.25
      : radiatorColdK;
  // The reactor is charged on the heat it makes and the radiator on its area,
  // so both follow the cycle's efficiency and temperatures; conversion and
  // power management scale with electrical output.
  const radiatorMassKg = nearTerm
    ? 0
    : params.kRadiatorPanelKgPerM2 * radiatorM2 + (params.kHeatTransportKgPerKwt * landed * capacity * Qreject) / 1000;
  const shieldKg = installed * fissionShieldKg(params, Qfission / running / 1000);
  // The cable carries what the reactor's converter sends; the outpost's converter takes what it delivers.
  const Pcable = cableInputKw(params, Pload / 1000) * 1000;
  const PcableOut = Pcable * cableEfficiency(params);
  const cableKg = installed * cableMassKg(params, Pcable / running / 1000);
  const design = cableDesign(params, Pcable / running / 1000);
  const cableVoltageV = design.voltageV;
  const converterRadiatorM2 =
    landed * converterRadiatorM2PerKw(params) * (Pload / 1000) + (installed * params.PControlKw * 1000) / converterRadiatorFlux(params);
  const converterRadiatorKg = nearTerm ? 0 : params.kConverterRadiatorKgPerM2 * converterRadiatorM2;
  const nuclearMassKg = nuclearMassAtKwe(params, Pgrid / 1000);
  const unitKwe = Pgrid / 1000 / running;
  const alphaWithRadiator = nuclearSpecificKgPerKw(params, Pload / 1000);
  const architecture = strategy === "auto"
    ? solarMassKg <= nuclearMassKg ? "solar" : "nuclear"
    : strategy;
  const selectedPowerMassKg = architecture === "solar" ? solarMassKg : nuclearMassKg;
  const pCrit = fissionCrossoverKw(params, betaSolar);
  const pCritDynamic = fissionCrossoverKw(params, betaSolar, params.missionYears);
  const warnings: Warning[] = [];

  if (pCrit === null) {
    warnings.push({
      id: "beta-le-alpha",
      severity: "caution",
      module: "power",
      message: "Solar stays lighter than fission at large sizes, so there is no output above which fission wins.",
      value: betaSolar,
      limit: alphaWithRadiator
    });
  }
  if (params.Tsource <= params.Tsink) {
    warnings.push({
      id: "power-hot-side",
      severity: "alarm",
      module: "power",
      message: "Fission hot-side temperature must exceed sink temperature.",
      value: params.Tsource,
      limit: params.Tsink
    });
  }
  const { cycle } = braytonOperating(params);
  if (architecture === "nuclear" && radiatorHotK > PHYSICAL_CONSTANTS.TWaterHeatPipeMaxK.value) {
    warnings.push({
      id: "radiator-heat-pipes",
      severity: "info",
      module: "power",
      message: "The radiator runs hotter than NASA's water heat pipe designs. It would need cesium or potassium heat pipes; none of their mass is known here.",
      value: radiatorHotK,
      limit: PHYSICAL_CONSTANTS.TWaterHeatPipeMaxK.value
    });
  }
  if (params.fissionConverter === "stirling" && params.Tsource > PHYSICAL_CONSTANTS.TStirlingMaxK.value) {
    warnings.push({
      id: "stirling-hot-end",
      severity: "caution",
      module: "power",
      message: "Stirling hot end is above NASA's 1,050 K refractory Stirling design.",
      value: params.Tsource,
      limit: PHYSICAL_CONSTANTS.TStirlingMaxK.value
    });
  }
  if (params.fissionConverter === "brayton" && params.Tsource > params.Tsink && (cycle.netWorkK <= 0 || cycle.heatInK <= 0)) {
    warnings.push({
      id: "fission-no-net-work",
      // An alarm only when the plant runs on it; solar then carries the load.
      severity: architecture === "nuclear" ? "alarm" : "caution",
      module: "power",
      message: "The Brayton cycle makes no net work at these temperatures and component efficiencies.",
      value: (params.Tsource - params.dTBraytonDerateK) / params.Tsink,
      limit: cycle.netWorkK
    });
  }
  if (architecture === "nuclear" && nearTerm && unitKwe > PHYSICAL_CONSTANTS.PNearTermMaxKwe.value) {
    warnings.push({
      id: "near-term-range",
      severity: "caution",
      module: "power",
      message: "Each reactor is larger than NASA's biggest near-term design, so its mass is extrapolated; share the load among more reactors.",
      value: unitKwe,
      limit: PHYSICAL_CONSTANTS.PNearTermMaxKwe.value
    });
  }
  if (architecture === "nuclear" && design.radiusToSkinDepth > 1) {
    warnings.push({
      id: "cable-skin-effect",
      severity: "info",
      module: "power",
      message:
        "The AC conductor is thicker than its skin depth; it is taken as stranded (Litz wire or parallel feeds) at no extra mass, so its resistance stays its DC value.",
      value: design.radiusToSkinDepth,
      limit: 1
    });
  }
  if (architecture === "solar" && dust.transmittance < 0.5) {
    warnings.push({
      id: "array-dust",
      severity: "caution",
      module: "power",
      message: "Dust blocks more than half the light on the solar arrays; clean them, move them, or build a landing pad.",
      value: dust.transmittance,
      limit: 0.5
    });
  }
  const horizon = horizonKm(params);
  // Every running reactor adds to the dose, so their heats count together.
  const terrainKm = terrainClearKm(params, Qfission / 1000);
  if (architecture === "nuclear" && params.fissionSiting === "terrain" && params.dSeparationKm < terrainKm) {
    warnings.push({
      id: "terrain-too-close",
      severity: "info",
      module: "power",
      message: "Closer than this, a reactor hidden behind terrain still needs shield mass for the crew.",
      value: params.dSeparationKm,
      limit: terrainKm
    });
  }
  if (params.TConverterK <= params.Tenv) {
    warnings.push({
      id: "converter-radiator-temperature",
      severity: architecture === "nuclear" ? "alarm" : "caution",
      module: "power",
      message: "The power converters' radiators must run hotter than their surroundings.",
      value: params.TConverterK,
      limit: params.Tenv
    });
  }
  if (architecture === "nuclear" && params.fissionSiting !== "terrain" && params.dSeparationKm > horizon) {
    warnings.push({
      id: "outpost-beyond-horizon",
      severity: "info",
      module: "power",
      message:
        "The outpost is beyond the reactor's line-of-sight horizon; the ground blocks direct radiation, which only the behind-terrain siting credits.",
      value: params.dSeparationKm,
      limit: horizon
    });
  }
  if (radiatorColdK <= params.Tenv) {
    warnings.push({
      id: "radiator-temperature",
      severity: "alarm",
      module: "power",
      message: "Radiator cold end must exceed its environment temperature.",
      value: radiatorColdK,
      limit: params.Tenv
    });
  }

  const beamedFloorPowerW =
    beamed && architecture === "solar"
      ? Parray * beamEfficiency(params) * params.etaWire
      : null;
  const beamDeliveryMarginW = beamedFloorPowerW === null ? null : beamedFloorPowerW - Pgrid;

  if (beamedFloorPowerW !== null && beam.links > 1) {
    warnings.push({
      id: "beam-links",
      severity: "info",
      module: "power",
      message:
        "NASA's beaming station design sends one 3 kW beam to a 1 kW user; this plant needs many such beams at once, at no economy of scale.",
      value: beam.links,
      limit: 1
    });
  }

  if (beamDeliveryMarginW !== null && beamDeliveryMarginW < -1e-6) {
    warnings.push({
      id: "beam-power-shortfall",
      severity: "alarm",
      module: "power",
      message: "Delivered beamed power is below the crater-floor load.",
      value: beamedFloorPowerW ?? 0,
      limit: Pgrid
    });
  }

  return {
    architecture,
    solarMassKg,
    nuclearMassKg,
    solarArrayM2,
    arrayDustMgCm2: dust.dustMgCm2,
    arrayDustTransmittance: dust.transmittance,
    radiatorM2,
    radiatorMassKg,
    radiatorEffectiveK,
    radiatorHotK,
    converterOutputFraction: plant.outputFraction,
    shieldMassKg: shieldKg,
    cableMassKg: cableKg,
    cableLossW: Pcable - PcableOut,
    converterLossW: Psent - Pcable + (PcableOut - Pgrid),
    converterRadiatorM2,
    converterRadiatorKg,
    terrainClearKm: terrainKm,
    cableRadiusToSkinDepth: design.radiusToSkinDepth,
    reactorEarthworkKg: installed * reactorEarthworkKg(params, Qfission / running / 1000),
    stringFixedKg: installed * stringFixedKg(params),
    reactorsInstalled: installed,
    reactorUnitKwe: unitKwe,
    outputWithReactorDown: Math.min(1, (installed - 1) / running),
    stirlingUnits:
      params.fissionConverter === "stirling" ? installed * stirlingUnitsPerReactor(params, Psent / running / 1000) : 0,
    cableVoltageV,
    horizonKm: horizon,
    fissionThermalW: Qfission,
    nuclearSpecificKgPerKw: alphaWithRadiator,
    pCritW: pCrit === null ? 0 : pCrit * 1000,
    pCritDynamicW: pCritDynamic === null ? 0 : pCritDynamic * 1000,
    solarSlopeKgPerKw: betaSolar,
    craterCableKg: line === null ? 0 : line.massKg,
    craterCableLossW: Prim - Pgrid,
    craterCableV: line === null ? 0 : line.voltageV,
    beamHardwareKg: beam.massKg,
    beamReceiverM2: beam.receiverM2,
    beamLinks: beam.links,
    beamedFloorPowerW,
    beamDeliveryMarginW,
    solarDeliveredCapacityW,
    solarArrayRatio: arrayRatio,
    solarStorageHours: storageHours,
    solarStorageKg: Mstorage,
    siteDayHours: dayHours,
    siteNightHours: nightHours,
    siteProfile: activeProfile,
    selectedPowerMassKg,
    warnings
  };
}

/**
 * Fraction of a laser beam its receiver collects [1]. The optics focus the beam
 * to a spot the receiver just overfills (fBeamSpotFill, which spreads the light
 * enough for the cells to stay cool); past the range where diffraction alone
 * is wider than that, the spot grows and more of the beam misses.
 */
export function beamCapture(params: SimParams): number {
  const focused = params.rReceiver / PHYSICAL_CONSTANTS.fBeamSpotFill.value;
  const diffraction = params.w0Beam + params.thetaDivBeam * params.zCraterDrop;
  const spot = Math.max(focused, diffraction);
  return 1 - Math.exp((-2 * params.rReceiver ** 2) / spot ** 2);
}

/** Rim electrical power to crater-floor electrical power, before the floor's wiring [1]: laser × capture × cell packing × cells. */
export function beamEfficiency(params: SimParams): number {
  return params.etaEmitter * beamCapture(params) * params.etaCellPacking * params.etaPvReceiver;
}

const NO_BEAM = { massKg: 0, receiverM2: 0, links: 0 };

/**
 * Lasers and receivers for a rim array's output [W]. The lasers scale with the
 * beam they emit and the receivers with the area that keeps their cells at
 * temperature; a beam link is one receiver of radius rReceiver.
 */
export function beamHardware(params: SimParams, rimPowerW: number): { massKg: number; receiverM2: number; links: number } {
  const beamW = rimPowerW * params.etaEmitter;
  const receiverM2 = (beamW * beamCapture(params)) / params.IbeamReceiver;
  return {
    massKg: params.kLaserKgPerKw * (beamW / 1000) + params.kBeamReceiverKgPerM2 * receiverM2,
    receiverM2,
    links: Math.ceil(receiverM2 / (Math.PI * params.rReceiver ** 2) - 1e-9)
  };
}
