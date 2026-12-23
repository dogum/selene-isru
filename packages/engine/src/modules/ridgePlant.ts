import { PHYSICAL_CONSTANTS } from "../constants";
import type { MinePowerResult, RidgePlantResult, SimParams, TankerDesign, Warning } from "../types";
import {
  beamEfficiency,
  beamHardware,
  cableEfficiency,
  cableMassKg,
  converterEfficiencies,
  converterRadiatorFlux,
  nuclearMassAtKwe,
  reactorEarthworkAtKwe
} from "./power";

/**
 * NASA's polar layout (Kleinhenz & Paz 2020): ice is mined and heated in the
 * shadowed crater, the vapor freezes in a tanker parked at the extractor, and
 * the tanker hauls it to a plant on the sunlit ridge.
 */
export function plantOnRidge(params: Pick<SimParams, "site" | "polarLayout">): boolean {
  return params.site === "polar" && params.polarLayout === "ridge";
}

/**
 * One tanker, sized by Kleinhenz & Paz 2020's rules: a spherical aluminium tank
 * with ullage, a battery for one loaded climb (it recharges at each end), and a
 * platform of payload / payload ratio, with growth and structure margin on all
 * of it. The battery carries its own mass, a linear loop solved in closed form.
 */
export function tankerDesign(params: SimParams): TankerDesign {
  const C = PHYSICAL_CONSTANTS;
  const water = params.tankerWaterKg;
  const volume = water / C.rhoStore_waterIce.value / (1 - C.fTankerUllage.value);
  const radius = Math.cbrt((3 * volume) / (4 * Math.PI));
  const tankKg = 4 * Math.PI * radius ** 2 * C.tTankerWallM.value * C.densityAluminumKgPerM3.value;
  // Rolling and drive losses with distance, plus the climb through the drive train.
  const legWhPerKg =
    params.eTankerWhPerKgKm * params.dTankerRouteKm +
    (C.gL.value * params.hTankerClimbM) / params.etaDrive / 3600;
  const batteryKgPerKg = legWhPerKg / (C.DoDTankerBattery.value * C.SETankerBatteryWhPerKg.value);
  const margin = 1 + C.fTankerMargin.value;
  const withoutBattery = water + margin * (tankKg + (water + tankKg) / params.tankerPayloadRatio);
  const loadedKg = withoutBattery / (1 - margin * (1 + 1 / params.tankerPayloadRatio) * batteryKgPerKg);
  return {
    massKg: loadedKg - water,
    tankKg,
    batteryKg: batteryKgPerKg * loadedKg,
    climbWh: legWhPerKg * loadedKg,
    // Empty, downhill: no credit for the descent.
    descentWh: params.eTankerWhPerKgKm * params.dTankerRouteKm * (loadedKg - water)
  };
}

/**
 * The mine's power: a cable or laser beams from the ridge, or a fission plant
 * of its own, sized as the site's would be and with its separation and siting.
 */
export function minePowerSupply(params: SimParams, minePowerW: number): MinePowerResult {
  if (params.minePower === "reactor") {
    return { sentW: 0, massKg: nuclearMassAtKwe(params, minePowerW / 1000), beamLinks: 0 };
  }
  if (params.minePower === "beam") {
    const range: SimParams = { ...params, zCraterDrop: params.dMineLinkKm * 1000 };
    const sentW = minePowerW / beamEfficiency(range);
    const beam = beamHardware(range, sentW);
    return { sentW, massKg: beam.massKg, beamLinks: beam.links };
  }
  // The ridge's bus is DC, so the sending end is one switching stage whichever form the line takes.
  const line: SimParams = { ...params, dSeparationKm: params.dMineLinkKm };
  const receivedW = minePowerW / converterEfficiencies(line).receiving;
  const cableW = receivedW / cableEfficiency(line);
  const sentW = cableW / params.etaDcDcConverter;
  const heatW = sentW - cableW + (receivedW - minePowerW);
  return {
    sentW,
    massKg:
      cableMassKg(line, cableW / 1000) +
      (params.kPmadKgPerKw * (cableW + receivedW)) / 1000 +
      (params.kConverterRadiatorKgPerM2 * heatW) / converterRadiatorFlux(params),
    beamLinks: 0
  };
}

export interface TankerFleet {
  tanker: TankerDesign;
  count: number;
  tripsPerDay: number;
  driveHours: number;
  cycleHours: number;
  /** [W] driving, averaged over the day */
  driveW: number;
  /** [W] */
  thawW: number;
  /** [W] standing power of the tankers away from the mine */
  ridgeStandingW: number;
  /** [W] standing power of the one filling at the mine */
  mineStandingW: number;
}

/**
 * Whole tankers for the water the mine makes. One is always filling; the rest
 * cover the drive up, the stop on the ridge, and the drive back. A tanker that
 * fills faster than it recharges still waits at the mine for its battery.
 */
export function tankerFleet(params: SimParams, waterKgPerDay: number): TankerFleet {
  const C = PHYSICAL_CONSTANTS;
  const tanker = tankerDesign(params);
  const tripsPerDay = waterKgPerDay / params.tankerWaterKg;
  const fillHours = 24 / tripsPerDay;
  const driveHours = (params.dTankerRouteKm * 1000) / params.vTankerMps / 3600;
  const cycleHours = Math.max(fillHours, params.tTankerRechargeH) + 2 * driveHours + params.tTankerRechargeH;
  const count = Math.max(2, Math.ceil(cycleHours / fillHours - 1e-9));
  const thawJPerKg = C.dHfusIce.value + C.cIceMean.value * (C.TiceMelt.value - params.Tpsr);
  return {
    tanker,
    count,
    tripsPerDay,
    driveHours,
    cycleHours,
    driveW: (tripsPerDay * (tanker.climbWh + tanker.descentWh)) / 24,
    thawW: (waterKgPerDay * thawJPerKg) / 86_400,
    ridgeStandingW: (count - 1) * params.PTankerW,
    mineStandingW: params.PTankerW
  };
}

/** Power the tankers take [W]. */
export function tankerPowerW(fleet: TankerFleet): number {
  return fleet.driveW + fleet.thawW + fleet.ridgeStandingW + fleet.mineStandingW;
}

/**
 * The ridge plant's haul and power split. `miningPowerW` is what the excavators
 * and the water extractor draw in the crater; the rest of the grid load is on
 * the ridge. The ridge makes the power, so its bus carries the link's loss too,
 * and none of the mine's load when the mine has a reactor of its own.
 */
export function simulateRidgePlant(
  params: SimParams,
  fleet: TankerFleet,
  gridPowerW: number,
  miningPowerW: number
): { result: RidgePlantResult; warnings: Warning[] } {
  const minePowerW = miningPowerW + fleet.mineStandingW;
  const link = minePowerSupply(params, minePowerW);
  const warnings: Warning[] = [];
  if (link.beamLinks > 1) {
    warnings.push({
      id: "beam-links",
      severity: "info",
      module: "transport",
      message:
        "NASA's beaming station design sends one 3 kW beam to a 1 kW user; the mine needs many such beams at once, at no economy of scale.",
      value: link.beamLinks,
      limit: 1
    });
  }
  return {
    result: {
      tankerCount: fleet.count,
      tankerMassKg: fleet.tanker.massKg,
      tankerBatteryKg: fleet.tanker.batteryKg,
      tankerFleetKg: fleet.count * fleet.tanker.massKg,
      tripsPerDay: fleet.tripsPerDay,
      driveHours: fleet.driveHours,
      cycleHours: fleet.cycleHours,
      roundTripWh: fleet.tanker.climbWh + fleet.tanker.descentWh,
      haulPowerW: tankerPowerW(fleet),
      thawPowerW: fleet.thawW,
      minePowerW,
      ridgePowerW: gridPowerW - minePowerW,
      linkSentW: link.sentW,
      linkLossW: Math.max(0, link.sentW - minePowerW),
      linkMassKg: link.massKg,
      linkBeams: link.beamLinks,
      mineReactorEarthworkKg: params.minePower === "reactor" ? reactorEarthworkAtKwe(params, minePowerW / 1000) : 0,
      busPowerW: gridPowerW - minePowerW + link.sentW
    },
    warnings
  };
}
