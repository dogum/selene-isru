import { useRef } from "react";
import { useDialog } from "../lib/a11y";
import { formatQtyText } from "../lib/format";
import { useStore, type KpiKey } from "../state/store";

interface KpiExplanation {
  title: string;
  equation: string;
  substitution: string;
  maturity: string;
  caveat: string;
}

export function KpiInspector(): React.JSX.Element | null {
  const selected = useStore((state) => state.ui.selectedKpi);
  const params = useStore((state) => state.params);
  const result = useStore((state) => state.result);
  const setUi = useStore((state) => state.setUi);
  const dialog = useRef<HTMLElement | null>(null);
  useDialog(dialog, { open: selected !== null, onClose: () => setUi({ selectedKpi: null }) });

  if (selected === null) {
    return null;
  }

  const explanation = explainKpi(selected, params, result);
  const alarmCount = result.warnings.filter((warning) => warning.severity === "alarm").length;

  return (
    <aside ref={dialog} tabIndex={-1} className="kpi-inspector" role="dialog" aria-label={`Why this number: ${explanation.title}`}>
      <div className="kpi-inspector-head">
        <div>
          <span className="reactor-eyebrow">WHY THIS NUMBER</span>
          <h2>{explanation.title}</h2>
        </div>
        <button type="button" aria-label="Close metric explanation" onClick={() => setUi({ selectedKpi: null })}>✕</button>
      </div>
      <div className="kpi-equation mono">{explanation.equation}</div>
      <p className="kpi-substitution mono">{explanation.substitution}</p>
      <dl>
        <div><dt>Model maturity</dt><dd>{explanation.maturity}</dd></div>
        <div><dt>Interpretation limit</dt><dd>{explanation.caveat}</dd></div>
        <div>
          <dt>Constraint status</dt>
          <dd>{alarmCount === 0 ? "NO IMPLEMENTED CONSTRAINT VIOLATIONS" : `${alarmCount} IMPLEMENTED CONSTRAINT VIOLATION${alarmCount === 1 ? "" : "S"}`}</dd>
        </div>
      </dl>
      <small>Independent TypeScript/Python implementations are parity-tested; this is not a claim of physical validation.</small>
    </aside>
  );
}

function explainKpi(key: KpiKey, params: ReturnType<typeof useStore.getState>["params"], result: ReturnType<typeof useStore.getState>["result"]): KpiExplanation {
  switch (key) {
    case "sec":
      return {
        title: "Total specific energy",
        equation: "SEC = Σ process energy / primary product mass",
        substitution: result.energy.flows.map((flow) => `${flow.from}→${flow.to} ${formatQtyText(flow.kWhPerKg, "kWh/kg", 4)}`).join(" + "),
        maturity: "System-level analytical estimate",
        caveat: `Steady-state only. ${result.energy.balances.length} declared process-energy nodes close to ${formatQtyText(result.energy.maxAbsResidualW, "W", 4)} residual; polar sublimation remains a thermodynamic lower-bound chain.`
      };
    case "power":
      return {
        title: "Continuous grid power",
        equation: `P = target × SEC × 3.6 MJ/kWh ÷ 86,400 s/day${result.energy.outpostPowerW > 0 ? " + camp load" : ""}`,
        substitution: `${formatQtyText(params.targetKgPerDay, "kg/day")} × ${formatQtyText(result.energy.secTotal_kWhPerKg, "kWh/kg", 4)}${result.energy.outpostPowerW > 0 ? ` + ${formatQtyText(result.energy.outpostPowerW, "W")} camp` : ""} = ${formatQtyText(result.energy.gridPowerW, "W")}`,
        maturity: "Derived from active process SEC",
        caveat: "Excludes startup, transient duty cycles, redundancy, and availability margins."
      };
    case "missions":
      return {
        title: "Landed mission count",
        equation: "missions = ceil(plant mass / (packing factor × payload per mission))",
        substitution: `ceil(${formatQtyText(result.logistics.totalInfraMassKg, "kg")} / (${params.etaPack.toFixed(2)} × ${formatQtyText(result.logistics.payloadPerMissionKg, "kg")})) = ${result.logistics.nMissions}`,
        maturity: "Ideal rocket-equation logistics proxy",
        caveat: "Counts whole landers for the plant alone. Landing cadence and spares are in the Campaign panel; volume, center of gravity, and partial-flight constraints are not modelled."
      };
    case "mass-throughput":
      return {
        title: "Plant-mass throughput equivalent",
        equation: "equivalent days = landed plant mass / daily product throughput",
        substitution: `${formatQtyText(result.logistics.totalInfraMassKg, "kg")} / ${formatQtyText(result.logistics.productKgPerDay, "kg/day")} = ${formatQtyText(result.logistics.plantMassThroughputDays, "days")}`,
        maturity: "Derived sizing proxy",
        caveat: "This is not financial, energy, schedule, or lifecycle payback. Launch-mass payback, with deployment and spares, is in the Campaign panel."
      };
    case "leverage":
      return {
        title: "Mass leverage",
        equation: "L = annual product × mission years × gear ratio / landed plant mass",
        substitution: `${formatQtyText(result.logistics.productKgPerDay * 365, "kg/yr")} × ${params.missionYears.toFixed(1)} yr × ${params.gearRatio.toFixed(2)} / ${formatQtyText(result.logistics.totalInfraMassKg, "kg")}`,
        maturity: "Derived campaign proxy",
        caveat: `Divides launch mass saved by mass landed, so it ignores what landing costs, and assumes full output from day one with no spares or downtime. The Campaign panel counts both sides in LEO mass: ${result.campaign.returnRatio.toFixed(2)}× here.`
      };
    case "output":
      return {
        title: "Primary product target",
        equation: "output = user-defined mission target",
        substitution: formatQtyText(result.production.targetKgPerDay, "kg/day"),
        maturity: "Causal mission input",
        caveat: `${result.cryo.inventories.length} independently sized storage ${result.cryo.inventories.length === 1 ? "inventory is" : "inventories are"} active: ${result.cryo.inventories.map((item) => item.stream).join(", ")}.`
      };
  }
}
