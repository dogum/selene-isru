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
 */
const RENAMED: Readonly<Record<string, string>> = {
  eIlmMining: "eMining"
};
const RETIRED: readonly string[] = ["kExcFleet", "fIlmConversion", "kIlmReactorMass", "kMiningMass", "kIlmMiningMass", "alphaSpecific", "etaMech", "rpBrayton", "fParasitic", "dTGasCoolerK", "kRadiatorKgPerM2"];

/** Whether a record sets the polar sunlight inputs. */
export function setsPolarLight(raw: object): boolean {
  return "polarIlluminationFraction" in raw || "polarLongestShadowHours" in raw;
}

export function upgradeLegacyParams<T extends object>(raw: T): T {
  const renamed = Object.keys(RENAMED).filter((key) => key in raw);
  const retired = RETIRED.filter((key) => key in raw);
  const unplaced = "site" in raw && raw.site === "ridge" && !("ridgeLocation" in raw) && setsPolarLight(raw);
  if (renamed.length === 0 && retired.length === 0 && !unplaced) return raw;
  const next = { ...raw } as Record<string, unknown>;
  const ilmenite = next.equatorialProcess === "ilmenite" && next.site !== "polar" && next.site !== "ridge";
  for (const key of renamed) {
    if (ilmenite) next[RENAMED[key]!] = next[key];
    delete next[key];
  }
  for (const key of retired) delete next[key];
  if (unplaced) next.ridgeLocation = "manual";
  return next as T;
}
