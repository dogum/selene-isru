import { PHYSICAL_CONSTANTS } from "../constants";
import type { OxideYield, SimParams, Warning } from "../types";
import { groundTemperatures } from "./siteProfile";
import { feedSoil, soilSensibleHeatJPerKg, type FeedSoil, type FedSoilType } from "./soil";

export interface ElectrolysisOutput {
  secElec_JPerKg: number;
  secThermal_JPerKg: number;
  secParasitic_JPerKg: number;
  currentA: number;
  cellVoltageV: number;
  jLimit_APerM2: number;
  jOperating_APerM2: number;
  meltViscosityPaS: number;
  drainVelocityMPerS: number;
  reactorCount: number;
  reactorKgPerDay: number;
  reactorMassKg: number;
  shellLossW: number;
  heatBalanceVoltageV: number;
  xO2Effective: number;
  soil: FedSoilType;
  currentEfficiency: number;
  oxideYield: OxideYield[];
  reversibleVoltageV: number;
  activationOverpotentialV: number;
  ohmicOverpotentialV: number;
  concentrationOverpotentialV: number;
  unallocatedVoltageV: number;
  voltageMarginV: number;
  electrodeAreaM2: number;
  currentUtilization: number;
  electricalInputW: number;
  chemicalPowerW: number;
  modeledLossPowerW: number;
  warnings: Warning[];
}

interface OxideDef {
  oxide: string;
  fraction: (soil: FeedSoil) => number;
  oxygens: number;
  molarMassKgPerMol: number;
  ellA_JPerMolO2: number;
  ellB_JPerMolO2K: number;
}

interface OxideModelOutput {
  xO2Effective: number;
  oxideYield: OxideYield[];
  reversibleVoltageV: number;
  thermoneutralVoltageV: number;
  availableVoltageV: number;
}

interface VoltageLosses {
  activationV: number;
  ohmicV: number;
  concentrationV: number;
  availableVoltageV: number;
  jLimit_APerM2: number;
}

const OXIDES: OxideDef[] = [
  {
    oxide: "SiO2",
    fraction: (soil) => soil.oxideSiO2,
    oxygens: 2,
    molarMassKgPerMol: PHYSICAL_CONSTANTS.M_SiO2.value,
    ellA_JPerMolO2: PHYSICAL_CONSTANTS.oxideEllinghamSiO2A.value,
    ellB_JPerMolO2K: PHYSICAL_CONSTANTS.oxideEllinghamSiO2B.value
  },
  {
    oxide: "TiO2",
    fraction: (soil) => soil.oxideTiO2,
    oxygens: 2,
    molarMassKgPerMol: PHYSICAL_CONSTANTS.M_TiO2.value,
    ellA_JPerMolO2: PHYSICAL_CONSTANTS.oxideEllinghamTiO2A.value,
    ellB_JPerMolO2K: PHYSICAL_CONSTANTS.oxideEllinghamTiO2B.value
  },
  {
    oxide: "Al2O3",
    fraction: (soil) => soil.oxideAl2O3,
    oxygens: 3,
    molarMassKgPerMol: PHYSICAL_CONSTANTS.M_Al2O3.value,
    ellA_JPerMolO2: PHYSICAL_CONSTANTS.oxideEllinghamAl2O3A.value,
    ellB_JPerMolO2K: PHYSICAL_CONSTANTS.oxideEllinghamAl2O3B.value
  },
  {
    oxide: "FeO",
    fraction: (soil) => soil.oxideFeO,
    oxygens: 1,
    molarMassKgPerMol: PHYSICAL_CONSTANTS.M_FeO.value,
    ellA_JPerMolO2: PHYSICAL_CONSTANTS.oxideEllinghamFeOA.value,
    ellB_JPerMolO2K: PHYSICAL_CONSTANTS.oxideEllinghamFeOB.value
  },
  {
    oxide: "MgO",
    fraction: (soil) => soil.oxideMgO,
    oxygens: 1,
    molarMassKgPerMol: PHYSICAL_CONSTANTS.M_MgO.value,
    ellA_JPerMolO2: PHYSICAL_CONSTANTS.oxideEllinghamMgOA.value,
    ellB_JPerMolO2K: PHYSICAL_CONSTANTS.oxideEllinghamMgOB.value
  },
  {
    oxide: "CaO",
    fraction: (soil) => soil.oxideCaO,
    oxygens: 1,
    molarMassKgPerMol: PHYSICAL_CONSTANTS.M_CaO.value,
    ellA_JPerMolO2: PHYSICAL_CONSTANTS.oxideEllinghamCaOA.value,
    ellB_JPerMolO2K: PHYSICAL_CONSTANTS.oxideEllinghamCaOB.value
  }
];

export function secElecJPerKg(Vcell: number, etaCurrent: number): number {
  return (Vcell * 4 * PHYSICAL_CONSTANTS.F.value) / (PHYSICAL_CONSTANTS.M_O2.value * etaCurrent);
}

export function meltHeatJPerKg(params: SimParams): number {
  const soil = feedSoil(params);
  return soilSensibleHeatJPerKg(soil, groundTemperatures(params).meanK, params.Tmelt) + soil.dHfus;
}

export function oxideO2KgPerKg(oxygens: number, molarMassKgPerMol: number): number {
  return ((oxygens / 2) * PHYSICAL_CONSTANTS.M_O2.value) / molarMassKgPerMol;
}

export function oxideDecompositionVoltage(ellA_JPerMolO2: number, ellB_JPerMolO2K: number, T: number): number {
  const dGf_JPerMolO2 = ellA_JPerMolO2 + ellB_JPerMolO2K * T;
  return -dGf_JPerMolO2 / (4 * PHYSICAL_CONSTANTS.F.value);
}

export function mreVoltageLosses(params: SimParams): VoltageLosses {
  const jLimit_APerM2 =
    (4 * PHYSICAL_CONSTANTS.F.value * params.Dox * params.Cbulk) / params.deltaDiff;
  const utilization = Math.min(0.999999, Math.max(0, params.jOperating / Math.max(1e-12, jLimit_APerM2)));
  const concentrationV =
    (PHYSICAL_CONSTANTS.R.value * params.Tmelt / (4 * PHYSICAL_CONSTANTS.F.value)) *
    Math.log(1 / Math.max(1e-9, 1 - utilization));
  const activationV = params.mreActivationOverpotentialV;
  const ohmicV = params.jOperating * params.mreAreaSpecificResistanceOhmM2;
  return {
    activationV,
    ohmicV,
    concentrationV,
    availableVoltageV: params.Vcell - activationV - ohmicV - concentrationV,
    jLimit_APerM2
  };
}

/** Oxygen-weighted decomposition voltage at temperature `T`; at 0 K it is the voltage of the reaction's whole heat, entropy included. */
function yieldWeightedVoltage(o2KgPerKg: number[], T: number): number {
  let weighted = 0;
  let total = 0;
  OXIDES.forEach((oxide, index) => {
    weighted += o2KgPerKg[index]! * oxideDecompositionVoltage(oxide.ellA_JPerMolO2, oxide.ellB_JPerMolO2K, T);
    total += o2KgPerKg[index]!;
  });
  return total > 0 ? weighted / total : 0;
}

/** Oxygen in each of a soil's oxides, in `OXIDES` order [kg/kg]. Fractions that add to more than one are scaled back to it. */
function oxygenByOxide(soil: FeedSoil): number[] {
  const fractions = OXIDES.map((oxide) => Math.max(0, oxide.fraction(soil)));
  const scale = Math.max(1, fractions.reduce((total, value) => total + value, 0));
  return OXIDES.map((oxide, i) => (fractions[i]! / scale) * oxideO2KgPerKg(oxide.oxygens, oxide.molarMassKgPerMol));
}

/** Metal left at the cathode by the oxygen each oxide gave [kg per kg of regolith]. */
export function metalYield(rows: readonly OxideYield[]): { metal: string; kgPerKg: number }[] {
  return OXIDES.map((oxide, i) => ({
    metal: oxide.oxide.replace(/\d*O\d*$/, ""),
    kgPerKg: (rows[i]?.o2KgPerKg ?? 0) * (1 / oxideO2KgPerKg(oxide.oxygens, oxide.molarMassKgPerMol) - 1)
  }));
}

/** All the oxygen in a soil's oxides [kg/kg]. */
export function soilOxygenKgPerKg(soil: FeedSoil): number {
  return oxygenByOxide(soil).reduce((total, value) => total + value, 0);
}

/**
 * The cell takes the easiest oxide first, so a batch that stops at a given
 * yield has reduced the iron, then the titanium, then most of the silicon, and
 * left the rest in the slag. Oxides beyond the available voltage stay locked.
 */
export function oxideModelYield(params: SimParams): OxideModelOutput {
  const voltage = mreVoltageLosses(params);
  const soil = feedSoil(params);
  const oxygen = oxygenByOxide(soil);
  const voltages = OXIDES.map((oxide) => oxideDecompositionVoltage(oxide.ellA_JPerMolO2, oxide.ellB_JPerMolO2K, params.Tmelt));
  const totalOxygen = oxygen.reduce((total, value) => total + value, 0);
  const aggregate = !params.oxideModel || totalOxygen <= 0;
  const target = aggregate ? params.xO2 * params.fExtract : (soil.yieldKgPerKg ?? totalOxygen * params.fExtract);

  let remaining = target;
  const reduced = OXIDES.map(() => 0);
  const order = OXIDES.map((_, index) => index).sort((a, b) => voltages[a]! - voltages[b]!);
  for (const index of order) {
    if (!aggregate && voltages[index]! > voltage.availableVoltageV) break;
    reduced[index] = Math.min(remaining, oxygen[index]!);
    remaining -= reduced[index]!;
  }

  return {
    xO2Effective: aggregate ? target : Math.max(1e-9, reduced.reduce((total, value) => total + value, 0)),
    oxideYield: OXIDES.map((oxide, i) => ({
      oxide: oxide.oxide,
      o2KgPerKg: aggregate ? 0 : reduced[i]!,
      decomposed: !aggregate && reduced[i]! > 0
    })),
    reversibleVoltageV: yieldWeightedVoltage(reduced, params.Tmelt),
    thermoneutralVoltageV: yieldWeightedVoltage(reduced, 0),
    availableVoltageV: voltage.availableVoltageV
  };
}

export interface MreReactors {
  count: number;
  /** [kg/day] oxygen each reactor makes */
  kgPerDayEach: number;
  /** [kg] all reactors, with feed systems, hoppers, and oxygen separators */
  massKg: number;
  /** [W] heat all the shells shed */
  shellLossW: number;
}

/** Whole reactors for a target: mass grows slower than output, and shell loss levels off. */
export function mreReactors(params: SimParams): MreReactors {
  const reference = PHYSICAL_CONSTANTS.mreReferenceKgPerDay.value;
  const half = PHYSICAL_CONSTANTS.mreShellHalfKgPerDay.value;
  const count = Math.ceil(params.targetKgPerDay / params.mreReactorKgPerDay - 1e-9);
  const kgPerDayEach = params.targetKgPerDay / count;
  const size = kgPerDayEach / reference;
  return {
    count,
    kgPerDayEach,
    massKg: count * params.kReactorMass * reference * size ** PHYSICAL_CONSTANTS.mreMassExponent.value,
    shellLossW: count * params.mreShellLossKw * feedSoil(params).shellLossRatio * 1000 * size * ((reference + half) / (kgPerDayEach + half))
  };
}

export function simulateElectrolysis(params: SimParams): ElectrolysisOutput {
  const soil = feedSoil(params);
  const voltageLosses = mreVoltageLosses(params);
  const oxideModel = oxideModelYield(params);
  const Rreg = 1 / oxideModel.xO2Effective;
  const Qmelt = meltHeatJPerKg(params);
  const secThermal_JPerKg = Rreg * Qmelt;
  const mdotO2_kgPerS = params.targetKgPerDay / 86400;
  // The current is the melt's only heater, so the cell runs at whichever voltage is higher:
  // the one set, or the one that pays for the reaction, the feed's melting, and the shell loss.
  const reactors = mreReactors(params);
  const secElec_JPerKg = secElecJPerKg(oxideModel.thermoneutralVoltageV, 1);
  const shellLoss_JPerKg = reactors.shellLossW / mdotO2_kgPerS;
  const heatBalanceVoltageV =
    (secElec_JPerKg + secThermal_JPerKg + shellLoss_JPerKg) / secElecJPerKg(1, soil.etaCurrent);
  const operatingVoltageV = Math.max(params.Vcell, heatBalanceVoltageV);
  // Shell loss, and any heat beyond what the melt needs, which has to be shed too.
  const secParasitic_JPerKg =
    shellLoss_JPerKg + (operatingVoltageV - heatBalanceVoltageV) * secElecJPerKg(1, soil.etaCurrent);
  const currentA =
    (mdotO2_kgPerS * 4 * PHYSICAL_CONSTANTS.F.value) /
    (PHYSICAL_CONSTANTS.M_O2.value * soil.etaCurrent);
  const meltViscosityPaS = soil.Amu * params.Tmelt * Math.exp(soil.Bmu / (params.Tmelt - soil.T0vft));
  const drainVelocityMPerS =
    (params.rhoSlag * PHYSICAL_CONSTANTS.gL.value * params.hMelt ** 2 * Math.sin(params.thetaDrain)) /
    (3 * meltViscosityPaS);
  const jLimit_APerM2 = voltageLosses.jLimit_APerM2;
  const jOperating_APerM2 = params.jOperating;
  const electrodeAreaM2 = currentA / jOperating_APerM2;
  const currentUtilization = jOperating_APerM2 / jLimit_APerM2;
  const modeledRequiredVoltageV =
    oxideModel.reversibleVoltageV + voltageLosses.activationV + voltageLosses.ohmicV + voltageLosses.concentrationV;
  const voltageMarginV = operatingVoltageV - modeledRequiredVoltageV;
  const unallocatedVoltageV = Math.max(0, voltageMarginV);
  const electricalInputW = currentA * operatingVoltageV;
  const chemicalPowerW = currentA * soil.etaCurrent * oxideModel.thermoneutralVoltageV;
  const modeledLossPowerW = Math.max(0, electricalInputW - chemicalPowerW);
  const warnings: Warning[] = [];

  if (jOperating_APerM2 > 0.85 * jLimit_APerM2) {
    warnings.push({
      id: "anode-current",
      severity: "alarm",
      module: "electrolysis",
      message: "Operating current density exceeds 85% of limiting current density.",
      value: jOperating_APerM2,
      limit: 0.85 * jLimit_APerM2
    });
  }
  if (heatBalanceVoltageV > params.Vcell * 1.02) {
    warnings.push({
      id: "mre-heat-voltage",
      severity: "info",
      module: "electrolysis",
      message: "The reactors run above the voltage set, because the current has to keep the melt hot. Smaller reactors lose more heat per kilogram.",
      value: heatBalanceVoltageV,
      limit: params.Vcell
    });
  }
  if (voltageMarginV < 0) {
    warnings.push({
      id: "mre-voltage-shortfall",
      severity: "alarm",
      module: "electrolysis",
      message: "Applied MRE voltage is below the modeled reversible, activation, ohmic, and concentration requirement.",
      value: operatingVoltageV,
      limit: modeledRequiredVoltageV
    });
  }
  if (oxideModel.oxideYield.every((row) => !row.decomposed) && params.oxideModel) {
    warnings.push({
      id: "mre-no-oxide-yield",
      severity: "alarm",
      module: "electrolysis",
      message: "No modeled oxide is energetically accessible at the current voltage-loss operating point.",
      value: oxideModel.availableVoltageV,
      limit: Math.min(...OXIDES.map((oxide) => oxideDecompositionVoltage(oxide.ellA_JPerMolO2, oxide.ellB_JPerMolO2K, params.Tmelt)))
    });
  }

  return {
    secElec_JPerKg,
    secThermal_JPerKg,
    secParasitic_JPerKg,
    currentA,
    cellVoltageV: operatingVoltageV,
    jLimit_APerM2,
    jOperating_APerM2,
    meltViscosityPaS,
    drainVelocityMPerS,
    reactorCount: reactors.count,
    reactorKgPerDay: reactors.kgPerDayEach,
    reactorMassKg: reactors.massKg,
    shellLossW: reactors.shellLossW,
    heatBalanceVoltageV,
    xO2Effective: oxideModel.xO2Effective,
    soil: soil.type,
    currentEfficiency: soil.etaCurrent,
    oxideYield: oxideModel.oxideYield,
    reversibleVoltageV: oxideModel.reversibleVoltageV,
    activationOverpotentialV: voltageLosses.activationV,
    ohmicOverpotentialV: voltageLosses.ohmicV,
    concentrationOverpotentialV: voltageLosses.concentrationV,
    unallocatedVoltageV,
    voltageMarginV,
    electrodeAreaM2,
    currentUtilization,
    electricalInputW,
    chemicalPowerW,
    modeledLossPowerW,
    warnings
  };
}
