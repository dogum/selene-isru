import { describe, expect, test } from "vitest";
import {
  DEFAULTS,
  SEEDED_SITE_DESIGN_FIXTURES,
  createBlankSiteDesign,
  createSeededSiteDesign,
  evaluateSiteDesign,
  parseSiteDesign,
  serializeSiteDesign,
  simulate,
  simulateSiteDesignTimeseries,
  siteSoilProcess
} from "../src/index";
import type { SiteDesignDocument } from "../src/index";

function clone(document: SiteDesignDocument): SiteDesignDocument {
  return structuredClone(document);
}

describe("custom site topology-backed evaluation", () => {
  test("opens the topology gate for both complete reference chains", () => {
    const equatorial = evaluateSiteDesign(
      SEEDED_SITE_DESIGN_FIXTURES.equatorial
    );
    const polar = evaluateSiteDesign(SEEDED_SITE_DESIGN_FIXTURES.polar);

    expect(equatorial).toMatchObject({
      topologyValid: true,
      powerStrategy: "auto",
      achievableOutputKgPerDay: equatorial.plannedTargetKgPerDay
    });
    expect(polar).toMatchObject({
      topologyValid: true,
      powerStrategy: "solar",
      achievableOutputKgPerDay: polar.plannedTargetKgPerDay
    });
    expect(polar.baseResult.power.architecture).toBe("solar");
    expect(equatorial.findings).toContainEqual(expect.objectContaining({
      id: "spatial.power-cable-model",
      severity: "info"
    }));
  });

  test("lets the equipment placed decide the process, not the inputs", () => {
    const reference = evaluateSiteDesign(SEEDED_SITE_DESIGN_FIXTURES.equatorial);
    const asked = clone(SEEDED_SITE_DESIGN_FIXTURES.equatorial);
    asked.params = { ...asked.params, equatorialProcess: "ilmenite" };
    const evaluated = evaluateSiteDesign(asked);
    expect(evaluated.normalizedDesign.params.equatorialProcess).toBe("mre");
    expect(evaluated.baseResult.ilmenite).toBeNull();
    expect(evaluated.baseResult.energy).toEqual(reference.baseResult.energy);
    expect(evaluated.findings).toContainEqual(expect.objectContaining({ id: "params.equatorial-process", severity: "info" }));
    expect(reference.findings.some((finding) => finding.id === "params.equatorial-process")).toBe(false);
  });

  test("keeps the continuously sized requirement but gates achieved output", () => {
    const broken = clone(SEEDED_SITE_DESIGN_FIXTURES.equatorial);
    broken.connections = broken.connections.filter((connection) =>
      connection.id !== "eq-reactor-feed"
    );

    const evaluation = evaluateSiteDesign(broken);
    expect(evaluation.topologyValid).toBe(false);
    expect(evaluation.achievableOutputKgPerDay).toBe(0);
    expect(evaluation.baseResult.production.targetKgPerDay).toBe(
      evaluation.plannedTargetKgPerDay
    );
    expect(evaluation.bottleneck?.label).toContain("Required process step");
    expect(evaluation.baseResult.warnings).toContainEqual(expect.objectContaining({
      id: "site-design:topology.required.equatorial-haul-process",
      severity: "alarm"
    }));

    const timeseries = simulateSiteDesignTimeseries(broken, {
      cycles: 1,
      samplesPerCycle: 12
    });
    expect(timeseries.points.every((point) =>
      point.loadW === 0 &&
      point.netProductionKgPerDay === 0 &&
      point.tankFillKg === 0
    )).toBe(true);
    expect(timeseries.summary).toMatchObject({
      dutyCycle: 0,
      tankPeakKg: 0,
      curtailedFraction: 1
    });
  });

  test("selects an explicitly connected polar nuclear source", () => {
    const design = clone(SEEDED_SITE_DESIGN_FIXTURES.polar);
    const power = design.connections.find((connection) =>
      connection.id === "polar-power-feed"
    )!;
    power.from.assetId = "polar-station-1";

    const evaluation = evaluateSiteDesign(design);
    expect(evaluation.topologyValid).toBe(true);
    expect(evaluation.powerStrategy).toBe("nuclear");
    expect(evaluation.baseResult.power.architecture).toBe("nuclear");
    expect(simulateSiteDesignTimeseries(design).points.every((point) =>
      point.solarOutputW === 0
    )).toBe(true);
  });

  test("leaves authored auto simulation behavior unchanged", () => {
    const params = SEEDED_SITE_DESIGN_FIXTURES.polar.params;
    expect(simulate(params)).toEqual(simulate(params, {
      powerStrategy: "auto"
    }));
  });

  const ilmenite = (): SiteDesignDocument => createSeededSiteDesign("equatorial", { process: "ilmenite" });

  test("evaluates placed ilmenite equipment as an ilmenite plant", () => {
    const evaluation = evaluateSiteDesign(ilmenite());
    expect(evaluation.findings.filter((finding) => finding.severity !== "info")).toEqual([]);
    expect(evaluation).toMatchObject({ topologyValid: true, achievableOutputKgPerDay: evaluation.plannedTargetKgPerDay });
    expect(evaluation.effectiveParams.equatorialProcess).toBe("ilmenite");
    expect(evaluation.capacityGroups.map((group) => group.id)).toEqual([
      "equatorial-excavation",
      "equatorial-haul",
      "equatorial-ilmenite-reduction",
      "equatorial-ilmenite-separation",
      "equatorial-power",
      "equatorial-storage"
    ]);
    // The same plant the authored site sizes, before the plan's own cables and routes.
    const authored = simulate({ ...evaluation.effectiveParams }, { powerStrategy: "auto" });
    expect(evaluation.baseResult.energy).toEqual(authored.energy);
    expect(evaluation.baseResult.ilmenite).toEqual(authored.ilmenite);
    expect(evaluation.findings).toContainEqual(expect.objectContaining({
      id: "capacity.excavator-fleet",
      message: expect.stringContaining(`${authored.excavation.excavatorCount} excavators`)
    }));
  });

  test("shares the power hub between separation and reduction by what each draws", () => {
    const { baseResult, connectionEvaluations, installedPowerW } = evaluateSiteDesign(ilmenite());
    const route = (id: string) => connectionEvaluations.find((item) => item.connectionId === id)!;
    const separation = baseResult.ilmenite!.secBeneficiation_JPerKg / 3_600_000 / baseResult.energy.secTotal_kWhPerKg;
    expect(separation).toBeGreaterThan(0.3);
    expect(separation).toBeLessThan(0.5);
    // Both cables run at the same share of their rating, so neither limits the other.
    expect(route("il-separator-power").utilization!).toBeCloseTo(route("il-reactor-power").utilization!, 1);
    expect(route("il-separator-power").utilization!).toBeCloseTo(baseResult.energy.gridPowerW / installedPowerW, 1);
    expect(route("il-separator-feed")).toMatchObject({ modelStatus: "granular-haul" });
    expect(route("il-concentrate")).toMatchObject({ modelStatus: "measured-only", transportPowerW: 0 });
  });

  test("limits output by the separator's own cable, not by spare power on the other one", () => {
    const design = ilmenite();
    design.params = { ...design.params, eIlmBeneficiation: 175_000 };
    design.connections.find(({ id }) => id === "il-separator-power")!.route = [{ xM: 85, zM: 85 }];
    const { achievableOutputKgPerDay, bottleneck, connectionEvaluations, capacityGroups, findings } = evaluateSiteDesign(design);
    expect(achievableOutputKgPerDay).toBeGreaterThan(900);
    expect(achievableOutputKgPerDay).toBeLessThan(1000);
    expect(bottleneck?.entityIds).toEqual(capacityGroups.find(({ metric }) => metric === "electrical-output")!.assetIds);
    expect(findings.some(({ id }) => id.startsWith("capacity.shortfall."))).toBe(true);
    // The separator's cable is full and carries exactly its part of the reduced plant's load.
    const cable = connectionEvaluations.find(({ connectionId }) => connectionId === "il-separator-power")!;
    expect(cable.utilization).toBeCloseTo(1, 6);
    expect(connectionEvaluations.find(({ connectionId }) => connectionId === "il-reactor-power")!.utilization).toBeLessThan(1);
  });

  test("evaluates the Moon Base reference as the authored Moon Base", () => {
    const design = createSeededSiteDesign("ridge");
    design.params = { ...design.params, equatorialProcess: "ilmenite", ridgeLocation: "shackleton-rim" };
    const { effectiveParams, baseResult, achievableOutputKgPerDay, findings } = evaluateSiteDesign(design);
    expect(findings.filter(({ severity }) => severity === "error")).toEqual([]);
    expect(achievableOutputKgPerDay).toBe(1000);
    expect(effectiveParams).toMatchObject({ site: "ridge", equatorialProcess: "mre", ridgeLocation: "shackleton-rim" });
    const { warnings: _planner, ...planned } = baseResult;
    const { warnings: _authored, ...authored } = simulate({ ...DEFAULTS, site: "ridge", ridgeLocation: "shackleton-rim" });
    expect(planned).toEqual(authored);
    expect(baseResult.energy.outpostPowerW).toBeGreaterThan(0);

    const ilmenite = createSeededSiteDesign("equatorial", { process: "ilmenite" });
    ilmenite.environment = "ridge";
    expect(evaluateSiteDesign(ilmenite).findings).toContainEqual(expect.objectContaining({ id: "asset.environment.il-separator-1", severity: "error" }));
  });

  test("plans on a named mare's soil and night", () => {
    const design = createSeededSiteDesign("equatorial");
    design.params = { ...design.params, mareLocation: "apollo-17" };
    const { baseResult } = evaluateSiteDesign(parseSiteDesign(JSON.parse(serializeSiteDesign(design))).document!);
    expect(baseResult.electrolysis.soil).toBe("highTiMare");
  });

  test("refuses two processes at one site and names the open ilmenite steps", () => {
    const both = ilmenite();
    const reactor = SEEDED_SITE_DESIGN_FIXTURES.equatorial.assets.find((asset) => asset.kind === "equatorial.mre-reactor")!;
    both.assets.push({ ...structuredClone(reactor), transform: { xM: 60, zM: 40, headingDeg: 0 } });
    const conflict = evaluateSiteDesign(both);
    expect(conflict).toMatchObject({ topologyValid: false, achievableOutputKgPerDay: 0 });
    expect(conflict.findings).toContainEqual(expect.objectContaining({ id: "topology.process-conflict", severity: "error" }));

    const open = ilmenite();
    open.connections = open.connections.filter((connection) => connection.id !== "il-concentrate");
    const evaluated = evaluateSiteDesign(open);
    expect(evaluated.achievableOutputKgPerDay).toBe(0);
    expect(evaluated.findings).toContainEqual(expect.objectContaining({ id: "topology.required.ilmenite-separate-reduce" }));
    expect(evaluated.findings.some((finding) => finding.id === "topology.required.equatorial-haul-process")).toBe(false);
  });

  test("keeps every design without ilmenite equipment a molten regolith plant", () => {
    expect(siteSoilProcess(createBlankSiteDesign("equatorial"))).toBe("mre");
    expect(siteSoilProcess(SEEDED_SITE_DESIGN_FIXTURES.equatorial)).toBe("mre");
    const idle = ilmenite();
    for (const asset of idle.assets) if (asset.kind.includes("ilmenite")) asset.enabled = false;
    expect(siteSoilProcess(idle)).toBe("mre");
    const saved = parseSiteDesign(JSON.parse(serializeSiteDesign(ilmenite()))).document!;
    expect(saved.params.equatorialProcess).toBe("ilmenite");
    expect(serializeSiteDesign(saved)).toBe(serializeSiteDesign(ilmenite()));
  });
});
