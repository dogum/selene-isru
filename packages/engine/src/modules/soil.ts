import { DEFAULTS, PHYSICAL_CONSTANTS, SOILS } from "../constants";
import type { NamedSoil, SimParams, SoilType } from "../types";
import { mareSite } from "./siteProfile";

export type FedSoilType = Exclude<SoilType, "site">;

/**
 * The soil a case feeds its reactors: "site" is highlands on the polar ridges, what Apollo brought home
 * near a named landing, and low-titanium mare elsewhere.
 */
export function fedSoilType(params: Pick<SimParams, "site" | "soilType" | "mareLocation">): FedSoilType {
  if (params.soilType !== "site") return params.soilType;
  return params.site === "ridge" ? "highlands" : mareSite(params)?.soil ?? "lowTiMare";
}

/** Straight lines between [x, y] points, level beyond the ends. */
export function interpolate(points: readonly (readonly number[])[], x: number): number {
  let [x0, y0] = points[0] as [number, number];
  if (x <= x0) return y0;
  for (const point of points) {
    const [x1, y1] = point as [number, number];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    [x0, y0] = [x1, y1];
  }
  return y0;
}

/** What the reactors are fed, and how they behave on it at the case's melt temperature. */
export interface FeedSoil extends Omit<NamedSoil, "kind" | "unit" | "source" | "yieldKgPerKg" | "currentEfficiency"> {
  type: FedSoilType;
  /** oxygen a batch gives up before the melt would freeze [kg/kg]; null where `fExtract` sets it */
  yieldKgPerKg: number | null;
  /** [1] */
  etaCurrent: number;
}

/**
 * A named soil brings its own oxides, heat, viscosity, yield, and current
 * efficiency. `fExtract` and `etaCurrent` are quoted for low-titanium mare at
 * 2,200 K, so moving either moves every named soil in proportion. Hand-set
 * soil reads them, and the oxides, as they stand.
 */
export function feedSoil(params: SimParams): FeedSoil {
  const type = fedSoilType(params);
  if (type === "custom") {
    return {
      ...SOILS.lowTiMare,
      type,
      label: "Hand-set",
      oxideSiO2: params.oxideSiO2,
      oxideTiO2: params.oxideTiO2,
      oxideAl2O3: params.oxideAl2O3,
      oxideFeO: params.oxideFeO,
      oxideMgO: params.oxideMgO,
      oxideCaO: params.oxideCaO,
      dHfus: params.dHfus,
      Amu: params.Amu,
      Bmu: params.Bmu,
      T0vft: params.T0vft,
      yieldKgPerKg: null,
      etaCurrent: params.etaCurrent
    };
  }
  const soil = SOILS[type];
  return {
    ...soil,
    type,
    yieldKgPerKg: interpolate(soil.yieldKgPerKg, params.Tmelt) * (params.fExtract / DEFAULTS.fExtract),
    etaCurrent: Math.min(0.99, interpolate(soil.currentEfficiency, params.Tmelt) * (params.etaCurrent / DEFAULTS.etaCurrent))
  };
}

const COLD_CP = [
  PHYSICAL_CONSTANTS.cpSoilCold0.value,
  PHYSICAL_CONSTANTS.cpSoilCold1.value,
  PHYSICAL_CONSTANTS.cpSoilCold2.value,
  PHYSICAL_CONSTANTS.cpSoilCold3.value,
  PHYSICAL_CONSTANTS.cpSoilCold4.value
];

/** Heat to warm soil from 0 K to T, up to 350 K [J/kg]; only differences mean anything. */
function coldSoilHeatJPerKg(T: number): number {
  return COLD_CP.reduce((sum, coefficient, power) => sum + (coefficient * T ** (power + 1)) / (power + 1), 0);
}

/** Average heat capacity of soil warmed between two temperatures below 350 K [J/(kg*K)]. */
export function coldSoilMeanCpJPerKgK(from: number, to: number): number {
  return (coldSoilHeatJPerKg(to) - coldSoilHeatJPerKg(from)) / (to - from);
}

type SoilHeat = Pick<FeedSoil, "cpSolidA" | "cpSolidB" | "cpSolidC" | "cpMolten">;

/** Soil heat capacity: the Apollo fit when cold, the silicate model when hot, constant once molten [J/(kg*K)]. */
export function soilCpJPerKgK(soil: SoilHeat, T: number): number {
  if (T <= PHYSICAL_CONSTANTS.TcpSoilColdMax.value) return COLD_CP.reduce((sum, coefficient, power) => sum + coefficient * T ** power, 0);
  if (T <= PHYSICAL_CONSTANTS.TsoilMelt.value) return soil.cpSolidA + soil.cpSolidB * T + soil.cpSolidC / T ** 2;
  return soil.cpMolten;
}

/** Heat to warm soil between two temperatures, without melting it [J/kg]. */
export function soilSensibleHeatJPerKg(soil: SoilHeat, from: number, to: number): number {
  const cold = PHYSICAL_CONSTANTS.TcpSoilColdMax.value;
  const melt = PHYSICAL_CONSTANTS.TsoilMelt.value;
  const above = (T: number): number => {
    if (T <= cold) return coldSoilHeatJPerKg(T) - coldSoilHeatJPerKg(cold);
    const solid = Math.min(T, melt);
    return (
      soil.cpSolidA * (solid - cold) +
      (soil.cpSolidB / 2) * (solid ** 2 - cold ** 2) -
      soil.cpSolidC * (1 / solid - 1 / cold) +
      soil.cpMolten * Math.max(0, T - melt)
    );
  };
  return above(to) - above(from);
}
