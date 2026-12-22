import { PHYSICAL_CONSTANTS } from "../constants";
import type { SimParams, Warning } from "../types";

export interface LandingPadDesign {
  /** whole pads [1] */
  pads: number;
  /** [m^2] */
  innerM2: number;
  /** [m^2] */
  outerM2: number;
  /** building every pad, one after another [day] */
  days: number;
  /** sintering energy for every pad [kWh] */
  energyKWh: number;
  /** construction equipment and polymer landed [kg] */
  massKg: number;
}

/**
 * Reusable landing pads by method (Metzger & Autry 2022). Each is graded and
 * compacted, its inner disc sintered with microwaves, and its outer ring
 * sintered, bound with polymer, or laid in gravel. Sintering takes its energy
 * over the power given to it; one set of equipment builds every pad, and
 * polymer is landed for each.
 */
export function landingPadDesign(params: SimParams): LandingPadDesign {
  const pads = Math.floor(params.nLandingPads);
  const innerM2 = Math.PI * params.rPadInnerM ** 2;
  const outerM2 = Math.PI * Math.max(0, params.rPadOuterM ** 2 - params.rPadInnerM ** 2);
  const sintersOuter = params.padMethod === "sintered";
  const energyEachKWh = innerM2 * params.ePadInnerKwhPerM2 + (sintersOuter ? outerM2 * params.ePadOuterKwhPerM2 : 0);
  const gradeDays = (innerM2 + outerM2) / PHYSICAL_CONSTANTS.padGradeM2PerDay.value;
  const ringDays = sintersOuter
    ? 0
    : outerM2 / (params.padMethod === "polymer" ? PHYSICAL_CONSTANTS.padPolymerM2PerDay.value : PHYSICAL_CONSTANTS.padGravelM2PerDay.value);
  const ringEquipmentKg = sintersOuter
    ? 0
    : params.padMethod === "polymer" ? PHYSICAL_CONSTANTS.mPadPolymerKg.value : PHYSICAL_CONSTANTS.mPadGravelKg.value;
  const polymerKg = params.padMethod === "polymer" ? pads * outerM2 * PHYSICAL_CONSTANTS.kPadPolymerKgPerM2.value : 0;
  return {
    pads,
    innerM2,
    outerM2,
    days: pads * (gradeDays + energyEachKWh / (params.padPowerKw * 24) + ringDays),
    energyKWh: pads * energyEachKWh,
    massKg:
      pads > 0
        ? PHYSICAL_CONSTANTS.mPadGradeKg.value + params.kPadSinterKgPerKw * params.padPowerKw + ringEquipmentKg + polymerKg
        : 0
  };
}

/** Sintering cannot draw more than the plant's own supply. */
export function landingPadWarnings(params: SimParams, pad: LandingPadDesign, gridPowerW: number): Warning[] {
  const gridKw = gridPowerW / 1000;
  if (pad.pads === 0 || params.padPowerKw <= gridKw) return [];
  return [{
    id: "pad-power",
    severity: "caution",
    module: "sitePrep",
    message: "Sintering the landing pad is given more power than the plant's supply carries.",
    value: params.padPowerKw,
    limit: gridKw
  }];
}
