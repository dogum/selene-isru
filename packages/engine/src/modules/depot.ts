import { PHYSICAL_CONSTANTS } from "../constants";
import type { DepotResult, SimParams } from "../types";
import { orbitLeoPerKg } from "./haul";
import { landerEngine, makesLanderFuel, type SortiePropellant } from "./refuel";

/** One tanker flight to the depot, and what it is worth. */
export type DepotFlight = Omit<DepotResult, "flightsPerYear" | "tankers" | "haulTankers" | "tankersLeoKg" | "deliveredKgPerYear" | "earthFuelKgPerYear"> & {
  /** a tanker sent from Earth with propellant for its first descent [kg in LEO] */
  tankerLeoKg: number;
  /** a tanker and its cargo tank, empty [kg] */
  tankerDryKg: number;
};

/**
 * A reusable tanker based at the plant lifts `depotLoadKg` of the plant's
 * propellant to a depot in the staging orbit and comes back with the empty
 * tank. A plant that makes no fuel sells oxygen, and the tanker carries fuel
 * for its next flight down from the depot, so the flight's own fuel is part of
 * what it lands. Each kilogram left in orbit saves the launch mass that would
 * put it there; fuel taken from orbit costs the same. Null when a flight
 * leaves nothing net in orbit.
 */
export function depotFlight(params: SimParams): DepotFlight | null {
  const { isp, mixtureRatio } = landerEngine(params);
  const exhaustVelocity = isp * PHYSICAL_CONSTANTS.g0.value;
  const descent = Math.exp(params.dvDescent / exhaustVelocity) - 1;
  const ascentRatio = Math.exp(params.dvAscent / exhaustVelocity);
  const makesFuel = makesLanderFuel(params);
  const tankerDryKg = params.MdryReusable + params.fDepotTank * params.depotLoadKg;
  // Fuel for the next flight is a share of the total, so the total is the root of one linear equation.
  const landedFuelShare = makesFuel ? 0 : 1 / (1 + mixtureRatio);
  const slack = 1 - descent * landedFuelShare * ascentRatio;
  const orbit = orbitLeoPerKg(params);
  if (slack <= 0 || orbit === null) return null;
  const propellantPerFlightKg =
    (descent * tankerDryKg * ascentRatio + (tankerDryKg + params.depotLoadKg) * (ascentRatio - 1)) / slack;
  const earthFuelPerFlightKg = propellantPerFlightKg * landedFuelShare;
  const deliveredPerFlightKg = params.depotLoadKg * (1 - params.fDepotLoss);
  const netOrbitPerFlightKg = deliveredPerFlightKg - earthFuelPerFlightKg;
  if (netOrbitPerFlightKg <= 0) return null;
  const productPerFlightKg = params.depotLoadKg + propellantPerFlightKg - earthFuelPerFlightKg;
  return {
    deliveredPerFlightKg,
    propellantPerFlightKg,
    earthFuelPerFlightKg,
    productPerFlightKg,
    orbitLeoPerKg: orbit,
    leoSavedPerProductKg: (orbit * netOrbitPerFlightKg) / productPerFlightKg,
    tankerDryKg,
    tankerLeoKg: orbit * tankerDryKg * (1 + descent)
  };
}

/** What one flight takes from the plant's stores, cargo and propellant together [kg]; null when it sells nothing. */
export function depotLoad(params: SimParams): Pick<SortiePropellant, "oxidizerKg" | "fuelKg"> | null {
  const flight = depotFlight(params);
  if (flight === null) return null;
  const fuelKg = makesLanderFuel(params) ? flight.productPerFlightKg / (1 + landerEngine(params).mixtureRatio) : 0;
  return { oxidizerKg: flight.productPerFlightKg - fuelKg, fuelKg };
}
