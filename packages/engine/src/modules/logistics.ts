import { PHYSICAL_CONSTANTS } from "../constants";
import type {
  ManifestRow,
  SimParams,
  SimulationSupplementalMass
} from "../types";

export interface LogisticsOutput {
  payloadPerMissionKg: number;
  /** mass in low Earth orbit per landing [kg] */
  launchMassPerMissionKg: number;
  /** product each landed kilogram is measured against [kg/day] */
  productKgPerDay: number;
  totalInfraMassKg: number;
  nMissions: number;
  leverageL: number;
  plantMassThroughputDays: number;
  manifest: ManifestRow[];
}

/** Payload of the lander sized by M0leo [kg]. */
function fullLanderPayloadKg(params: SimParams): number {
  return (
    params.M0leo * Math.exp(-params.dvTotal / (params.IspLander * PHYSICAL_CONSTANTS.g0.value)) -
    params.MdryLander -
    params.MresidProp
  );
}

/** Payload one landing delivers [kg]: a smaller cargo lander's when one is set, else the full lander's. */
export function payloadPerMissionKg(params: SimParams): number {
  const full = fullLanderPayloadKg(params);
  return full > 0 && params.landerPayloadKg > 0 ? params.landerPayloadKg : full;
}

/** Launch mass one landing takes [kg in LEO]. A smaller lander lands the same share of it as the full one. */
export function launchMassPerMissionKg(params: SimParams): number {
  const full = fullLanderPayloadKg(params);
  return full > 0 && params.landerPayloadKg > 0 ? (params.M0leo * params.landerPayloadKg) / full : params.M0leo;
}

export function simulateLogistics(
  params: SimParams,
  fleetMassKg: number,
  reactorMassKg: number,
  powerMassKg: number,
  cryoMassKg: number,
  beneficiationMassKg: number,
  productKgPerDay: number,
  supplementalMasses: readonly SimulationSupplementalMass[] = []
): LogisticsOutput {
  const payload = payloadPerMissionKg(params);
  const supplementalMassKg = supplementalMasses.reduce(
    (total, item) => total + Math.max(0, item.massKg),
    0
  );
  const totalInfraMassKg =
    fleetMassKg +
    reactorMassKg +
    beneficiationMassKg +
    powerMassKg +
    cryoMassKg +
    supplementalMassKg;
  const capacity = params.etaPack * payload;
  const nMissions = capacity > 0 ? Math.max(0, Math.ceil(totalInfraMassKg / capacity)) : 0;
  // Measured against the product, not the target: in propellant mode and the
  // Sabatier loop the target is water processed.
  const plantMassThroughputDays = productKgPerDay > 0 ? totalInfraMassKg / productKgPerDay : 0;
  const annualProductKg = productKgPerDay * 365;
  const leverageL = totalInfraMassKg !== 0 ? (annualProductKg * params.missionYears * params.gearRatio) / totalInfraMassKg : 0;
  const manifest: ManifestRow[] = [
    { subsystem: "excavation fleet", massKg: fleetMassKg },
    { subsystem: "reactor/plant", massKg: reactorMassKg },
    // Only an ilmenite plant sizes and concentrates its feed.
    ...(beneficiationMassKg > 0 ? [{ subsystem: "beneficiation plant", massKg: beneficiationMassKg }] : []),
    { subsystem: "power system", massKg: powerMassKg },
    { subsystem: "cryo block", massKg: cryoMassKg },
    ...supplementalMasses
      .filter((item) => item.massKg > 0)
      .map((item) => ({
        subsystem: item.subsystem,
        massKg: item.massKg
      }))
  ];

  return {
    payloadPerMissionKg: payload,
    launchMassPerMissionKg: launchMassPerMissionKg(params),
    productKgPerDay,
    totalInfraMassKg,
    nMissions,
    leverageL,
    plantMassThroughputDays,
    manifest
  };
}
