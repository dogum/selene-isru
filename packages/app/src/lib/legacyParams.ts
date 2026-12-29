import { DEFAULTS } from "@selene-isru/engine";

/**
 * Inputs that v0.9 and later renamed or retired, for records saved before
 * them: library cases, study and case files, and shared links.
 *
 * v0.9 put every plant's mining on one soil basis. The ilmenite plant's own
 * mining inputs meant exactly the shared ones, so an ilmenite case keeps its
 * values under the shared keys; on any other case they never acted and are
 * dropped. `kExcFleet` sized the fleet per kg of product and has no
 * soil-basis equivalent, so it is dropped and the case takes the soil-basis
 * fleet. A saved `eMining` keeps its value: its meaning (energy per kg of
 * soil) did not change, only its default.
 *
 * v0.10 derived ilmenite conversion from temperature and residence time, so
 * `fIlmConversion` is an outcome, not an input; and it split the reactor
 * into a hydrogen loop scaled with oxygen and a bed scaled with its hold-up,
 * so `kIlmReactorMass` (the whole block at one feed) has no equivalent. Both
 * are dropped and the case takes the new defaults, which reproduce v0.8's
 * 90% and 18.6 kg per kg/day at Eagle's design point.
 *
 * v0.12 lands whole excavators sized from their trips, so the continuous
 * fleet coefficient `kMiningMass` (kg per kg/day of soil) has no equivalent:
 * one vehicle's mass is a different quantity. It is dropped, along with the
 * ilmenite key v0.9 mapped onto it, and the case takes the default fleet.
 *
 * v0.18 charges the fission reactor per kW of heat and its conversion per kW
 * of output, so `alphaSpecific` (one mass per kW of output, excluding the
 * shield and radiator) has no single equivalent. It is dropped and the case
 * takes the new defaults, which reproduce its 28 kg/kW at the default
 * efficiency.
 *
 * v0.20 computes fission efficiency from a recuperated Brayton cycle, so
 * `etaMech` (a fixed fraction of Carnot) has no equivalent among the cycle's
 * component efficiencies. It is dropped and the case takes the cycle defaults.
 *
 * v0.24 runs the Brayton cycle at the pressure ratio that maximizes its
 * efficiency, so `rpBrayton` (a held pressure ratio) is an outcome, not an
 * input. It is dropped and the case takes the optimum, which at the default
 * temperatures gives the same 26.3%.
 *
 * v0.39 gives the Moon Base a location whose sunlight replaces the two
 * sunlight inputs. A Moon Base case that sets either one and names no
 * location was saved on hand-set sunlight, so it becomes "manual".
 *
 * v0.40 closes the molten regolith reactor's heat balance, so `fParasitic`
 * (losses as a fraction of everything else) has no equivalent: the loss is now
 * heat from the shell of each whole reactor. It is dropped and the case takes
 * the default shell loss.
 *
 * v0.42 takes the gas cooler from its effectiveness, so `dTGasCoolerK` (a
 * fitted approach) has no equivalent, and splits `kRadiatorKgPerM2` (panels
 * and plumbing per m^2) into panels per m^2 and plumbing per kW. Both are
 * dropped and the case takes the defaults.
 *
 * v0.46 gives each site its own soil. A case that names no soil and holds
 * oxides, melting heat, or viscosity of its own (or any at all at the Moon
 * Base, which used to melt whatever the inputs said) keeps them as hand-set
 * soil; one that only holds the old mare defaults drops them and takes the
 * site's soil. `cpRegMelt` scaled a heat capacity the soils now carry, so it
 * has no equivalent.
 *
 * v0.47 warms icy soil on the heat capacity measured on Apollo soils, which
 * changes with temperature, so `cpRegCold` (one value for all of them) has no
 * equivalent. It is dropped, and with it the old defaults of the two inputs
 * recalibrated beside it (`etaSubHeater`, `Tsurface`).
 *
 * v0.49 sets the crater's dry cover and mined layer as depths. The old
 * `overburdenRatio` was the cover over NASA's 30 cm layer, so a hand-set one
 * becomes that cover; the old default is dropped for the same geometry's.
 *
 * v0.52 brings a crater plant's solar power down a cable by default. A polar
 * case that sets any input of the laser beams and names no supply was saved on
 * beams, so it becomes "beam".
 *
 * v0.53 splits the fuel cell store into machinery per kW and tanks per kWh, so
 * `SEstorage` (both at once, per kWh) has no equivalent. It is dropped and the
 * case takes the defaults, fitted to NASA's designs.
 */
const RENAMED: Readonly<Record<string, string>> = {
  eIlmMining: "eMining"
};
const RETIRED: readonly string[] = ["kExcFleet", "fIlmConversion", "kIlmReactorMass", "kMiningMass", "kIlmMiningMass", "alphaSpecific", "etaMech", "rpBrayton", "fParasitic", "dTGasCoolerK", "kRadiatorKgPerM2", "cpRegMelt", "cpRegCold", "overburdenRatio", "SEstorage"];

/** The soil inputs' defaults before v0.46, and the efficiency that went with them. */
const OLD_SOIL: Readonly<Record<string, number>> = {
  oxideSiO2: 0.45, oxideTiO2: 0.04, oxideAl2O3: 0.13, oxideFeO: 0.18, oxideMgO: 0.09, oxideCaO: 0.11,
  dHfus: DEFAULTS.dHfus, Amu: DEFAULTS.Amu, Bmu: DEFAULTS.Bmu, T0vft: DEFAULTS.T0vft
};
const OLD_ETA_CURRENT = 0.72;

/** Whether a record sets any input that describes the soil. */
export function setsSoil(raw: object): boolean {
  return Object.keys(OLD_SOIL).some((key) => key in raw);
}

function upgradeSoil(next: Record<string, unknown>): void {
  const own = Object.entries(OLD_SOIL).some(([key, value]) => key in next && Number(next[key]) !== value);
  if (own || next.site === "ridge") {
    for (const [key, value] of Object.entries(OLD_SOIL)) next[key] ??= value;
    next.etaCurrent ??= OLD_ETA_CURRENT;
    next.soilType = "custom";
    return;
  }
  for (const key of Object.keys(OLD_SOIL)) delete next[key];
  if (Number(next.etaCurrent) === OLD_ETA_CURRENT) delete next.etaCurrent;
}

/** The laser beams' inputs, which only a beamed plant reads. */
const BEAM_KEYS = ["zCraterDrop", "thetaDivBeam", "rReceiver", "etaEmitter", "etaPvReceiver", "etaCellPacking", "w0Beam", "kLaserKgPerKw", "kBeamReceiverKgPerM2", "IbeamReceiver"];

/** Whether a polar record sets any input of the laser beams. */
export function setsBeams(raw: object): boolean {
  return "site" in raw && raw.site === "polar" && BEAM_KEYS.some((key) => key in raw);
}

/** Whether a record sets the polar sunlight inputs. */
export function setsPolarLight(raw: object): boolean {
  return "polarIlluminationFraction" in raw || "polarLongestShadowHours" in raw;
}

export function upgradeLegacyParams<T extends object>(raw: T): T {
  const renamed = Object.keys(RENAMED).filter((key) => key in raw);
  const retired = RETIRED.filter((key) => key in raw);
  const unplaced = "site" in raw && raw.site === "ridge" && !("ridgeLocation" in raw) && setsPolarLight(raw);
  const beamed = !("craterSupply" in raw) && setsBeams(raw);
  const unsoiled = !("soilType" in raw) && setsSoil(raw);
  if (renamed.length === 0 && retired.length === 0 && !unplaced && !unsoiled && !beamed) return raw;
  const next = { ...raw } as Record<string, unknown>;
  const ilmenite = next.equatorialProcess === "ilmenite" && next.site !== "polar" && next.site !== "ridge";
  for (const key of renamed) {
    if (ilmenite) next[RENAMED[key]!] = next[key];
    delete next[key];
  }
  for (const key of retired) delete next[key];
  if ("cpRegCold" in raw) {
    if (Number(next.etaSubHeater) === 0.4) delete next.etaSubHeater;
    if (Number(next.Tsurface) === 400) delete next.Tsurface;
  }
  if ("overburdenRatio" in raw && Number(raw.overburdenRatio) !== 0.667) {
    next.zIceMined ??= 0.3;
    next.zIceCover ??= Number(raw.overburdenRatio) * Number(next.zIceMined);
  }
  if (unplaced) next.ridgeLocation = "manual";
  if (beamed) next.craterSupply = "beam";
  if (unsoiled) upgradeSoil(next);
  return next as T;
}

/** A saved Custom Site design with its inputs upgraded; anything else passes through for the parser to judge. */
export function upgradeLegacyDesign(design: unknown): unknown {
  if (typeof design !== "object" || design === null || !("params" in design)) return design;
  const { params } = design;
  return typeof params === "object" && params !== null ? { ...design, params: upgradeLegacyParams(params) } : design;
}
