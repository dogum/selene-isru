import { simulate } from "@selene-isru/engine";
import type { SimParams, SimResult } from "@selene-isru/engine";
import { formatQtyText } from "../lib/format";
import { energyStages } from "./energyStages";
import { powerPlantLoadW } from "./summary";
import { minesSoil, SITE_NAMES } from "../lib/sites";

export type GoalSite = "either" | SimParams["site"];
export type GoalObjective = "landed-mass" | "energy" | "missions" | "mass-throughput" | "crossover";

export interface MissionConstraints {
  site: GoalSite;
  objective: GoalObjective;
  targetKgPerDay: number;
  missionYears: number;
  maxMissions: number;
  maxPowerMw: number;
  maxInfraT: number;
  allowSabatier: boolean;
}

export interface BriefGoal {
  id: string;
  title: string;
  prompt: string;
  constraints: MissionConstraints;
  caveats: string[];
}

export interface Candidate {
  params: SimParams;
  result: SimResult;
  feasible: boolean;
  score: number;
  violations: string[];
}

export interface OptimizationResult {
  /** distinct shortlist, best first */
  candidates: Candidate[];
  /** every evaluated grid point in ranked order, for export */
  all: Candidate[];
  evaluated: number;
  feasible: number;
}

export const GOALS: BriefGoal[] = [
  {
    id: "oxygen",
    title: "1 t/day oxygen",
    prompt: "Find a low-mass equatorial oxygen-production case.",
    constraints: { site: "equatorial", objective: "landed-mass", targetKgPerDay: 1000, missionYears: 5, maxMissions: 30, maxPowerMw: 20, maxInfraT: 250, allowSabatier: false },
    caveats: ["Aggregate oxygen recovery stands in for a reactor-scale kinetics model.", "Crew is outside the manifest; spares and deployment timing appear in the Campaign view, not in this landed-mass ranking."]
  },
  {
    id: "polar-water",
    title: "Polar water camp",
    prompt: "Find a polar chain with no implemented constraint violations under the active caps.",
    constraints: { site: "polar", objective: "landed-mass", targetKgPerDay: 1000, missionYears: 5, maxMissions: 30, maxPowerMw: 20, maxInfraT: 250, allowSabatier: false },
    caveats: ["Ice stays at your case's grade, spread evenly: the ground sets it, not the design.", "Thermal transport uses a representative pore scale and steady-state bed model."]
  },
  {
    id: "landed-mass",
    title: "Minimize landed mass",
    prompt: "Search both sites under explicit mission and power caps.",
    constraints: { site: "either", objective: "landed-mass", targetKgPerDay: 1000, missionYears: 8, maxMissions: 24, maxPowerMw: 20, maxInfraT: 200, allowSabatier: false },
    caveats: ["The optimizer searches a bounded engineering grid, not a continuous global solution.", "Reliability and schedule-risk mass are not represented."]
  },
  {
    id: "energy",
    title: "Minimize energy",
    prompt: "Rank designs inside the active caps by total product-specific energy.",
    constraints: { site: "either", objective: "energy", targetKgPerDay: 1000, missionYears: 8, maxMissions: 30, maxPowerMw: 20, maxInfraT: 250, allowSabatier: false },
    caveats: ["High-efficiency input values are engineering targets, not guaranteed hardware states.", "Energy minimization may trade against mass, maturity, and operating margin."]
  },
  {
    id: "crossover",
    title: "Solar / nuclear crossover",
    prompt: "Find an operating point nearest the modeled architecture crossover.",
    constraints: { site: "either", objective: "crossover", targetKgPerDay: 5000, missionYears: 8, maxMissions: 60, maxPowerMw: 100, maxInfraT: 500, allowSabatier: false },
    caveats: ["Break-even is a system-mass correlation, not a reliability or cost crossover.", "Launch packaging, redundancy, and operational risk are not monetized."]
  }
];

export const OBJECTIVES: Array<{ id: GoalObjective; label: string }> = [
  { id: "landed-mass", label: "Minimum landed mass" },
  { id: "energy", label: "Minimum energy" },
  { id: "missions", label: "Minimum missions" },
  { id: "mass-throughput", label: "Lowest plant-mass throughput equivalent" },
  { id: "crossover", label: "Solar/nuclear crossover" }
];

export interface Driver { label: string; value: number }

/** The three stages that spend the most energy per kg. */
export function energyDrivers(result: SimResult): Driver[] {
  return energyStages(result)
    .slice(0, 3)
    .map((stage) => ({ label: stage.label, value: stage.kWhPerKg }));
}

export function score(result: SimResult, objective: GoalObjective): number {
  switch (objective) {
    case "energy": return result.energy.secTotal_kWhPerKg;
    case "missions": return result.logistics.nMissions;
    case "mass-throughput": return result.logistics.plantMassThroughputDays;
    case "crossover": return Math.abs(powerPlantLoadW(result) - result.power.pCritDynamicW) / Math.max(1, result.power.pCritDynamicW);
    default: return result.logistics.totalInfraMassKg;
  }
}

export function violations(result: SimResult, constraints: MissionConstraints): string[] {
  const list: string[] = [];
  if (result.logistics.nMissions > constraints.maxMissions) list.push(`missions ${result.logistics.nMissions} > ${constraints.maxMissions}`);
  if (result.energy.gridPowerW > constraints.maxPowerMw * 1_000_000) list.push(`grid ${formatQtyText(result.energy.gridPowerW, "W")} > ${constraints.maxPowerMw} MW`);
  if (result.logistics.totalInfraMassKg > constraints.maxInfraT * 1000) list.push(`infrastructure ${formatQtyText(result.logistics.totalInfraMassKg, "kg")} > ${constraints.maxInfraT} t`);
  if (result.warnings.some((warning) => warning.severity === "alarm")) list.push("active engine alarm");
  return list;
}

export interface BriefGrid {
  reserves: number[];
  pvEfficiencies: number[];
  /** fission conversion and power management (kg/kW): the nuclear option's lever */
  conversionSpecificMass: number[];
  /** Vcell (V) for the soil plants, chiIce (kg/kg) for the polar ice plant: the case's own, since the ground sets it. */
  processA: number[];
  /** etaCurrent for the soil plants, etaSubHeater for the polar ice plant. */
  processB: number[];
}

/**
 * Search levels per site. Every level must sit inside the engine bounds: a
 * level the engine clamps is simulated at a different value than the brief
 * labels and later applies (asserted in analysis-tools.test.ts).
 */
export function briefGrid(site: SimParams["site"], chiIce: number): BriefGrid {
  return {
    reserves: [5, 14, 30],
    pvEfficiencies: [0.2, 0.29, 0.38],
    conversionSpecificMass: [4, 12, 30],
    processA: minesSoil(site) ? [3.6, 5, 6.5] : [chiIce],
    processB: minesSoil(site) ? [0.55, 0.72, 0.88] : [0.2, 0.29, 0.45]
  };
}

export function optimize(base: SimParams, constraints: MissionConstraints): OptimizationResult {
  const sites: SimParams["site"][] = constraints.site === "either" ? ["equatorial", "polar"] : [constraints.site];
  const candidates: Candidate[] = [];
  for (const site of sites) {
    const { reserves, pvEfficiencies, conversionSpecificMass, processA, processB } = briefGrid(site, base.chiIce);
    const sabatierStates = site === "polar" && constraints.allowSabatier ? [false, true] : [false];
    for (const reserveDays of reserves) {
      for (const etaCell of pvEfficiencies) {
        for (const conversionKgPerKwe of conversionSpecificMass) {
          for (const a of processA) {
            for (const b of processB) {
              for (const enableSabatier of sabatierStates) {
                const params: SimParams = {
                  ...base,
                  site,
                  targetKgPerDay: constraints.targetKgPerDay,
                  missionYears: constraints.missionYears,
                  reserveDays,
                  etaCell,
                  // The lever is the conversion mass the case's converter reads.
                  ...(base.fissionConverter === "stirling"
                    ? { kConversionStirlingKgPerKwe: conversionKgPerKwe }
                    : base.fissionConverter === "thermoelectric"
                      ? { kConversionThermoelectricKgPerKwe: conversionKgPerKwe }
                      : { kConversionKgPerKwe: conversionKgPerKwe }),
                  enableSabatier,
                  // The soil plants' levers are MRE's, so its candidates run MRE.
                  ...(minesSoil(site) ? { equatorialProcess: "mre" as const, Vcell: a, etaCurrent: b } : { chiIce: a, etaSubHeater: b })
                };
                const result = simulate(params);
                const failed = violations(result, constraints);
                candidates.push({ params, result, feasible: failed.length === 0, score: score(result, constraints.objective), violations: failed });
              }
            }
          }
        }
      }
    }
  }
  const penalty = (candidate: Candidate): number => candidate.violations.length * 1e15 + candidate.score;
  candidates.sort((a, b) => (a.feasible && !b.feasible ? -1 : !a.feasible && b.feasible ? 1 : penalty(a) - penalty(b)));
  // A sweep can contain equivalent designs when a parameter is irrelevant to
  // the architecture selected by the engine (for example PV efficiency in a
  // nuclear case). Keep the shortlist materially distinct and deterministic.
  const seen = new Set<string>();
  const distinct = candidates.filter((candidate) => {
    const result = candidate.result;
    const signature = [
      candidate.params.site,
      result.power.architecture,
      Math.round(result.logistics.totalInfraMassKg / 50),
      result.energy.secTotal_kWhPerKg.toFixed(2),
      Math.round(result.energy.gridPowerW / 5_000),
      result.logistics.nMissions,
      candidate.params.reserveDays,
      minesSoil(candidate.params.site) ? candidate.params.Vcell.toFixed(1) : candidate.params.chiIce.toFixed(3)
    ].join("|");
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
  return {
    candidates: distinct.slice(0, 5),
    all: candidates,
    evaluated: candidates.length,
    feasible: candidates.filter((candidate) => candidate.feasible).length
  };
}

export function candidateDetail(candidate: Candidate): string {
  const process = minesSoil(candidate.params.site)
    ? `${candidate.params.Vcell.toFixed(1)} V · η ${Math.round(candidate.result.electrolysis.currentEfficiency * 100)}%`
    : `${(candidate.params.chiIce * 100).toFixed(1)}% ice · heater η ${Math.round(candidate.params.etaSubHeater * 100)}%`;
  const power = candidate.result.power.architecture === "solar"
    ? `PV η ${Math.round(candidate.params.etaCell * 100)}%`
    : `${candidate.result.power.nuclearSpecificKgPerKw.toFixed(0)} kg/kW nuclear`;
  return `${candidate.params.reserveDays} d reserve · ${process} · ${power}`;
}

export function recommendationTitle(candidate: Candidate): string {
  return `${candidate.params.site === "polar" ? "Polar ice" : `${SITE_NAMES[candidate.params.site]} MRE`} · ${candidate.result.power.architecture} power · ${formatQtyText(candidate.result.production.targetKgPerDay, "kg/day")}`;
}

/** Library name for a Brief pick: the goal, its rank, and what it is. */
export function candidateCaseName(goalTitle: string, rank: number, candidate: Candidate): string {
  return `${goalTitle} #${rank} · ${candidate.params.site === "ridge" ? "Moon Base" : candidate.params.site} ${candidate.result.power.architecture}`.slice(0, 80);
}

/**
 * Notes saved with a Brief pick, so the library records where the case came
 * from: the question, the constraints it was searched under, its rank, and
 * why it is or is not feasible.
 */
export function candidateNotes(
  goalTitle: string,
  constraints: MissionConstraints,
  candidate: Candidate,
  rank: number,
  optimization: Pick<OptimizationResult, "evaluated" | "feasible">
): string {
  const objective = OBJECTIVES.find((item) => item.id === constraints.objective)?.label ?? constraints.objective;
  return [
    `Mission Brief pick #${rank} for "${goalTitle}" (${objective}).`,
    `Searched ${optimization.evaluated} cases; ${optimization.feasible} met the caps.`,
    `Constraints: ${constraints.site === "either" ? "either site" : `${constraints.site} site`}, ` +
      `${constraints.targetKgPerDay} kg/day for ${constraints.missionYears} yr, ` +
      `at most ${constraints.maxMissions} missions, ${constraints.maxPowerMw} MW, ${constraints.maxInfraT} t landed; ` +
      `Sabatier ${constraints.allowSabatier ? "allowed" : "not allowed"}.`,
    `Design: ${candidateDetail(candidate)}.`,
    candidate.feasible ? "Meets every implemented constraint." : `Violates: ${candidate.violations.join("; ")}.`
  ].join("\n");
}
