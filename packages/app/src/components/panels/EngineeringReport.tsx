import { campaignStatus } from "../../analysis/campaign";
import { simulate } from "@selene-isru/engine";
import { useMemo } from "react";
import { caseExport, fileStem } from "../../analysis/caseExport";
import {
  changedInputRows,
  downloadText,
  reportScenarios,
  reportSnapshot,
  scenariosCsv,
  studyScenarioResult
} from "../../analysis/studyExport";
import { BUILD_INFO, buildStamp, MODEL_BOUNDARY } from "../../lib/build";
import { ICE_RANGE, icePercent } from "../../lib/ice";
import { formatQtyText } from "../../lib/format";
import { paramsToUrl } from "../../lib/url";
import { useStore } from "../../state/store";
import { energyStages } from "../../analysis/energyStages";
import { minesSoil } from "../../lib/sites";

function energyRows(result: ReturnType<typeof simulate>): Array<{ label: string; value: number }> {
  return energyStages(result).map((stage) => ({ label: stage.label, value: stage.kWhPerKg }));
}

export function EngineeringReport(): React.JSX.Element {
  const params = useStore((s) => s.params);
  const result = useStore((s) => s.result);
  const currentName = useStore((s) => s.ui.currentScenarioName);
  const scenarios = useStore((s) => s.scenarioLibrary);
  // The landed manifest's cryo block, which the inventory rows add up to.
  const cryoBlockKg = result.logistics.manifest.find((row) => row.subsystem === "cryo block")?.massKg ?? 0;
  const pinned = scenarios.filter((scenario) => scenario.pinned);
  const snapshot = useMemo(() => reportSnapshot(params), [params]);
  const changedInputs = useMemo(() => changedInputRows(params), [params]);
  const flows = energyRows(result);
  const generatedAt = new Date().toLocaleString();
  const alarmCount = result.warnings.filter((warning) => warning.severity === "alarm").length;
  const reportFileStem = `selene-report-${fileStem(currentName)}`;

  return (
    <section className="engineering-report" aria-label="Engineering study report">
      <div className="report-toolbar no-print">
        <span>REVIEW-READY STUDY SNAPSHOT</span>
        <button type="button" className="topbar-btn" onClick={() => window.print()}>
          PRINT / SAVE PDF
        </button>
        <button
          type="button"
          className="topbar-btn"
          title="Every input with units, the full engine result, the day/night timeseries, and build provenance. Importable into the library."
          onClick={() => downloadText(
            `selene-case-${fileStem(currentName)}-${BUILD_INFO.commit}.json`,
            JSON.stringify(caseExport({ name: currentName, kind: "authored", params }), null, 2),
            "application/json"
          )}
        >
          CASE JSON
        </button>
        <button
          type="button"
          className="topbar-btn"
          title="This report's case and its pinned comparison cases, one row each"
          onClick={() => downloadText(
            `${reportFileStem}.csv`,
            scenariosCsv(reportScenarios(currentName, params, scenarios)),
            "text/csv"
          )}
        >
          CSV
        </button>
      </div>

      <header className="report-head">
        <div>
          <span className="reactor-eyebrow">SELENE-ISRU · ENGINEERING STUDY</span>
          <h2>{currentName || "Untitled lunar ISRU case"}</h2>
          <p>{result.site.toUpperCase()} SITE · {result.power.architecture.toUpperCase()} POWER · GENERATED {generatedAt}</p>
          <p className="report-build">{buildStamp().toUpperCase()}</p>
        </div>
        <div className={alarmCount > 0 ? "report-status caution" : "report-status"}>
          {alarmCount > 0 ? `${alarmCount} IMPLEMENTED CONSTRAINT VIOLATION${alarmCount === 1 ? "" : "S"}` : "NO IMPLEMENTED CONSTRAINT VIOLATIONS"}
        </div>
      </header>

      <div className="report-kpis">
        <div><span>PRODUCT TARGET</span><strong>{formatQtyText(result.production.targetKgPerDay, "kg/day")}</strong></div>
        <div><span>TOTAL SEC</span><strong>{formatQtyText(result.energy.secTotal_kWhPerKg, "kWh/kg", 4)}</strong></div>
        <div><span>GRID POWER</span><strong>{formatQtyText(result.energy.gridPowerW, "W")}</strong></div>
        <div><span>INFRASTRUCTURE</span><strong>{formatQtyText(result.logistics.totalInfraMassKg, "kg")}</strong></div>
        <div><span>MISSIONS</span><strong>{formatQtyText(result.logistics.nMissions, "msn", 0)}</strong></div>
        <div><span>PLANT-MASS THROUGHPUT EQUIV.</span><strong>{formatQtyText(result.logistics.plantMassThroughputDays, "days")}</strong></div>
        <div><span>LAUNCH-MASS PAYBACK</span><strong>{campaignStatus(result.campaign).payback}</strong></div>
        <div><span>CAMPAIGN RETURN (LEO MASS)</span><strong>{result.campaign.returnRatio.toFixed(2)}×</strong></div>
        {result.sitePrep.habitatCoverKg > 0 && (
          <div><span>CREW COSMIC RAY DOSE</span><strong>{formatQtyText(result.dose.crewMSvPerYear, "mSv/yr")}</strong></div>
        )}
        {result.metal.usedKgPerYear > 0 && (
          <div><span>METAL USED ON SITE</span><strong>{formatQtyText(result.metal.usedKgPerYear, "kg/yr")}</strong></div>
        )}
        {result.depot !== null && (
          <div><span>DELIVERED TO THE DEPOT</span><strong>{formatQtyText(result.depot.deliveredKgPerYear, "kg/yr")}</strong></div>
        )}
        {result.refuel !== null && (
          <div><span>LANDER PROPELLANT FROM THE PLANT</span><strong>{Math.round(result.refuel.isruShare * 100)}%</strong></div>
        )}
      </div>

      <section className="report-section">
        <h3>Inputs changed from defaults</h3>
        {changedInputs.length === 0 ? (
          <p className="report-note">Every input is at its default; the reproducibility link below rebuilds this case.</p>
        ) : (
          <table>
            <thead><tr><th>Input</th><th>Code name</th><th>Value</th><th>Default</th><th>Unit</th><th>Maturity</th></tr></thead>
            <tbody>{changedInputs.map((row) => (
              <tr key={String(row.key)}>
                <th>{row.label}</th><td className="mono">{String(row.key)}</td><td>{row.value}</td>
                <td>{row.defaultValue}</td><td>{row.unit}</td><td>{row.maturity}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>

      <div className="report-grid">
        <section>
          <h3>Mission definition</h3>
          <dl>
            <div><dt>Site</dt><dd>{params.site}</dd></div>
            <div><dt>Output</dt><dd>{formatQtyText(params.targetKgPerDay, "kg/day")}</dd></div>
            <div><dt>Lifetime</dt><dd>{formatQtyText(params.missionYears, "yr")}</dd></div>
            <div><dt>Power</dt><dd>{result.power.architecture}</dd></div>
            <div><dt>Reserve</dt><dd>{formatQtyText(params.reserveDays, "days")}</dd></div>
            <div><dt>Stored stream</dt><dd>{result.cryo.stream}</dd></div>
            <div><dt>Heat control</dt><dd>{result.cryo.controlMode}</dd></div>
            <div><dt>Storage inventories</dt><dd>{result.cryo.inventories.length}</dd></div>
            <div><dt>Site profile</dt><dd>{result.power.siteProfile.name}</dd></div>
            <div><dt>Sabatier</dt><dd>{params.site === "polar" ? (params.enableSabatier ? "enabled" : "disabled") : "not applicable"}</dd></div>
          </dl>
        </section>
        <section>
          <h3>Illustrative sensitivity · P10 / P50 / P90</h3>
          <dl>
            <div>
              <dt>Mass-throughput equivalent</dt>
              <dd>{formatQtyText(snapshot.uncertainty.bands.plantMassThroughputDays.p10, "days")} / {formatQtyText(snapshot.uncertainty.bands.plantMassThroughputDays.p50, "days")} / {formatQtyText(snapshot.uncertainty.bands.plantMassThroughputDays.p90, "days")}</dd>
            </div>
            <div>
              <dt>SEC</dt>
              <dd>{formatQtyText(snapshot.uncertainty.bands.secTotal.p10, "kWh/kg", 4)} / {formatQtyText(snapshot.uncertainty.bands.secTotal.p50, "kWh/kg", 4)} / {formatQtyText(snapshot.uncertainty.bands.secTotal.p90, "kWh/kg", 4)}</dd>
            </div>
            <div>
              <dt>Missions</dt>
              <dd>{snapshot.uncertainty.bands.nMissions.p10.toFixed(0)} / {snapshot.uncertainty.bands.nMissions.p50.toFixed(0)} / {snapshot.uncertainty.bands.nMissions.p90.toFixed(0)}</dd>
            </div>
          </dl>
          <p className="report-note">
            {snapshot.uncertainty.samples} deterministic samples (seed {snapshot.uncertainty.seed}), independent Gaussian 1σ on{" "}
            {snapshot.uncertainty.spec.map((item) => `${String(item.key)} ±${Math.round(item.rel * 100)}%`).join(", ")}:
            illustrative parameter variation, not a calibrated probabilistic forecast. The Sensitivity tab samples its own selected inputs.
          </p>
        </section>
      </div>

      <section className="report-section">
        <h3>Material conservation audit</h3>
        <table>
          <thead><tr><th>Process node</th><th>Mass in</th><th>Mass out</th><th>Residual</th></tr></thead>
          <tbody>
            {result.materials.balances.map((row) => (
              <tr key={row.id}>
                <th>{row.label}</th>
                <td>{formatQtyText(row.massInKgPerDay, "kg/day")}</td>
                <td>{formatQtyText(row.massOutKgPerDay, "kg/day")}</td>
                <td>{formatQtyText(row.residualKgPerDay, "kg/day", 4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="report-note">Maximum absolute process-node residual: {formatQtyText(result.materials.maxAbsResidualKgPerDay, "kg/day", 4)}.</p>
      </section>

      <section className="report-section">
        <h3>Independent storage inventories</h3>
        <table>
          <thead><tr><th>Stream</th><th>Role</th><th>Rate</th><th>Reserve</th><th>Volume</th><th>Storage mass</th><th>Liquefier mass</th><th>Conditioning</th><th>Actual loss</th></tr></thead>
          <tbody>{result.cryo.inventories.map((item) => (
            <tr key={item.id}>
              <th>{item.stream}</th><td>{item.role}</td><td>{formatQtyText(item.rateKgPerDay, "kg/day")}</td>
              <td>{formatQtyText(item.reserveInventoryKg, "kg")}</td><td>{formatQtyText(item.volumeM3, "m³", 4)}</td>
              <td>{formatQtyText(item.storageMassKg, "kg")}</td><td>{formatQtyText(item.liquefierMassKg, "kg")}</td>
              <td>{formatQtyText(item.conditioningPowerW, "W")}</td>
              <td>{formatQtyText(item.actualLossKgPerDay, "kg/day", 4)}</td>
            </tr>
          ))}</tbody>
          <tfoot>
            <tr>
              <th colSpan={5}>Cryo block landed (storage + liquefiers)</th>
              <td colSpan={2}>{formatQtyText(cryoBlockKg, "kg")}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </section>

      <section className="report-section">
        <h3>Process-node energy conservation</h3>
        <table>
          <thead><tr><th>Process node</th><th>Electrical</th><th>Coupled input</th><th>Useful</th><th>Rejected</th><th>Accumulation</th><th>Residual</th></tr></thead>
          <tbody>{result.energy.balances.map((row) => (
            <tr key={row.id}>
              <th>{row.label}</th><td>{formatQtyText(row.electricalInputW, "W")}</td><td>{formatQtyText(row.coupledInputW, "W")}</td>
              <td>{formatQtyText(row.usefulOutputW, "W")}</td><td>{formatQtyText(row.rejectedHeatW, "W")}</td>
              <td>{formatQtyText(row.accumulationW, "W")}</td><td>{formatQtyText(row.residualW, "W", 4)}</td>
            </tr>
          ))}</tbody>
        </table>
        <p className="report-note">Maximum modeled energy residual: {formatQtyText(result.energy.maxAbsResidualW, "W", 4)} · grid allocation residual: {formatQtyText(result.energy.gridAllocationResidualW, "W", 4)}.</p>
      </section>

      {result.ilmenite !== null && (
        <section className="report-section">
          <h3>Ilmenite hydrogen reduction</h3>
          <table><tbody>
            <tr><th>{result.ilmenite.basaltFedKgPerDay > 0 ? "Basalt layer mined" : "Soil mined"} / per kg O₂</th><td>{formatQtyText(result.ilmenite.soilKgPerDay, "kg/day")} · {formatQtyText(result.ilmenite.soilPerKgO2, "kg/kg")}</td></tr>
            {result.ilmenite.basaltFedKgPerDay > 0 && <tr><th>Overburden stripped / basalt ground</th><td>{formatQtyText(result.excavation.overburdenKgPerDay, "kg/day")} · {formatQtyText(result.ilmenite.basaltFedKgPerDay, "kg/day")}</td></tr>}
            <tr><th>Sized feed / concentrate fed</th><td>{formatQtyText(result.ilmenite.sizedSoilKgPerDay, "kg/day")} · {formatQtyText(result.ilmenite.concentrateKgPerDay, "kg/day")}</td></tr>
            <tr><th>Concentrate grade</th><td>{(result.ilmenite.concentrateGrade * 100).toFixed(1)}% ilmenite</td></tr>
            <tr><th>Ilmenite reduced / water split</th><td>{formatQtyText(result.ilmenite.ilmeniteReducedKgPerDay, "kg/day")} · {formatQtyText(result.ilmenite.waterKgPerDay, "kg/day")}</td></tr>
            <tr><th>Tailings / spent solids</th><td>{formatQtyText(result.ilmenite.tailingsKgPerDay, "kg/day")} · {formatQtyText(result.ilmenite.spentSolidsKgPerDay, "kg/day")}</td></tr>
            <tr><th>Iron in spent solids</th><td>{formatQtyText(result.ilmenite.ironKgPerDay, "kg/day")}</td></tr>
            <tr><th>Mining / beneficiation</th><td>{formatQtyText(result.ilmenite.secMining_JPerKg / 3.6e6, "kWh/kg")} · {formatQtyText(result.ilmenite.secBeneficiation_JPerKg / 3.6e6, "kWh/kg")}</td></tr>
            <tr><th>Feed heat / reduction heat / reactor loss</th><td>{formatQtyText(result.ilmenite.secSensible_JPerKg / 3.6e6, "kWh/kg")} · {formatQtyText(result.ilmenite.secReaction_JPerKg / 3.6e6, "kWh/kg")} · {formatQtyText(result.ilmenite.secReactorLoss_JPerKg / 3.6e6, "kWh/kg")}</td></tr>
            <tr><th>Water electrolysis</th><td>{formatQtyText(result.ilmenite.secWaterElectrolysis_JPerKg / 3.6e6, "kWh/kg")}</td></tr>
            <tr><th>Fleet / beneficiation / reactor / electrolyzer</th><td>{formatQtyText(result.ilmenite.miningMassKg, "kg")} · {formatQtyText(result.ilmenite.beneficiationMassKg, "kg")} · {formatQtyText(result.ilmenite.reactorMassKg, "kg")} · {formatQtyText(result.ilmenite.electrolyzerMassKg, "kg")}</td></tr>
          </tbody></table>
          <p className="report-note">Energies are per kg of oxygen. The soil chain, beneficiation, and reactor are calibrated to Eagle Engineering's 1988 lunar oxygen pilot-plant design and the mining to RASSOR (Guerrero-Gonzalez &amp; Zabel 2023). Conversion follows from reactor temperature and residence time, with the rate pinned to Eagle's design. A basalt feed adds Eagle's crushing and grinding circuit.</p>
        </section>
      )}

      {minesSoil(result.site) && result.ilmenite === null && (
        <section className="report-section">
          <h3>MRE voltage and electrode operating point</h3>
          <table><tbody>
            <tr><th>Reactors</th><td>{result.electrolysis.reactorCount} × {formatQtyText(result.electrolysis.reactorKgPerDay, "kg/day")}</td></tr>
            <tr><th>Cell voltage / voltage that keeps the melt hot</th><td>{formatQtyText(result.electrolysis.cellVoltageV, "V", 4)} / {formatQtyText(result.electrolysis.heatBalanceVoltageV, "V", 4)}</td></tr>
            <tr><th>Reactor shell heat loss</th><td>{formatQtyText(result.electrolysis.shellLossW, "W")}</td></tr>
            <tr><th>Reversible decomposition</th><td>{formatQtyText(result.electrolysis.reversibleVoltageV, "V", 4)}</td></tr>
            <tr><th>Activation overpotential</th><td>{formatQtyText(result.electrolysis.activationOverpotentialV, "V", 4)}</td></tr>
            <tr><th>Ohmic overpotential</th><td>{formatQtyText(result.electrolysis.ohmicOverpotentialV, "V", 4)}</td></tr>
            <tr><th>Concentration overpotential</th><td>{formatQtyText(result.electrolysis.concentrationOverpotentialV, "V", 4)}</td></tr>
            <tr><th>Unallocated voltage</th><td>{formatQtyText(result.electrolysis.unallocatedVoltageV, "V", 4)}</td></tr>
            <tr><th>Voltage margin</th><td>{formatQtyText(result.electrolysis.voltageMarginV, "V", 4)}</td></tr>
            <tr><th>Electrode area / current utilization</th><td>{formatQtyText(result.electrolysis.electrodeAreaM2, "m²", 4)} · {(result.electrolysis.currentUtilization * 100).toFixed(1)}%</td></tr>
          </tbody></table>
          <p className="report-note">This is a transparent lumped voltage-loss decomposition, not a validated geometry-, material-, bubble-, or lifetime-resolved MRE reactor solve.</p>
        </section>
      )}

      {result.site === "polar" && (
        <section className="report-section">
          <h3>Polar site-profile summary</h3>
          <table><tbody>
            <tr><th>Ice in the soil / cover stripped</th><td>{icePercent(params.chiIce)} · {formatQtyText(params.zIceCover, "m")} over {formatQtyText(params.zIceMined, "m")}</td></tr>
            {result.excavation.leanIceOutputFraction !== null && <tr><th>Output if the ice is {icePercent(ICE_RANGE[0])} (LCROSS low)</th><td>{Math.round(result.excavation.leanIceOutputFraction * 100)}% of target</td></tr>}
            <tr><th>Mode / name</th><td>{result.power.siteProfile.mode} · {result.power.siteProfile.name}</td></tr>
            <tr><th>Cycle / average illumination</th><td>{formatQtyText(result.power.siteProfile.cycleHours, "h")} · {(result.power.siteProfile.averageIllumination * 100).toFixed(1)}%</td></tr>
            <tr><th>Receiver visibility / longest outage</th><td>{(result.power.siteProfile.averageReceiverVisibility * 100).toFixed(1)}% · {formatQtyText(result.power.siteProfile.longestReceiverOutageHours, "h")}</td></tr>
            <tr><th>Average delivered fraction</th><td>{(result.power.siteProfile.averageDeliveredFraction * 100).toFixed(1)}%</td></tr>
            <tr><th>Solar array / storage</th><td>{result.power.solarArrayRatio.toFixed(2)}× the load · {formatQtyText(result.power.solarStorageHours, "h")}</td></tr>
            <tr><th>Surface-temperature range</th><td>{result.power.siteProfile.minimumSurfaceTemperatureK.toFixed(0)}–{result.power.siteProfile.maximumSurfaceTemperatureK.toFixed(0)} K</td></tr>
          </tbody></table>
        </section>
      )}

      <div className="report-grid">
        <section>
          <h3>Specific-energy breakdown</h3>
          <table>
            <tbody>
              {flows.map((row) => (
                <tr key={row.label}><th>{row.label}</th><td>{formatQtyText(row.value, "kWh/kg", 4)}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h3>Landed mass manifest</h3>
          <table>
            <tbody>
              {result.logistics.manifest.map((row) => (
                <tr key={row.subsystem}><th>{row.subsystem}</th><td>{formatQtyText(row.massKg, "kg")}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <section className="report-section">
        <h3>Constraints and caveats</h3>
        {result.warnings.length > 0 ? (
          <ul>{result.warnings.map((warning) => <li key={`${warning.id}-${warning.module}`}>{warning.message}</li>)}</ul>
        ) : (
          <p>No engine warning is active at the current operating point.</p>
        )}
        <ul>
          <li>Plant sizing is steady-state and analytical. The campaign ledger adds landing cadence, commissioning, average availability, spares, imported feed, and an optional refuelling demand as mass flows; reliability, launch or landing failure, crew, and schedule risk are outside the present boundary.</li>
          <li>Input evidence and validity limits are available from each control's information disclosure.</li>
          <li>{MODEL_BOUNDARY}</li>
        </ul>
      </section>

      {pinned.length > 0 && (
        <section className="report-section report-comparison">
          <h3>Pinned scenario comparison</h3>
          <table>
            <thead><tr><th>Case</th><th>Site</th><th>SEC</th><th>Power</th><th>Infra mass</th><th>Missions</th></tr></thead>
            <tbody>
              {pinned.map((scenario) => {
                const compared = studyScenarioResult(scenario);
                return (
                  <tr key={scenario.id}>
                    <th>{scenario.name}</th>
                    <td>{scenario.params.site}</td>
                    <td>{formatQtyText(compared.energy.secTotal_kWhPerKg, "kWh/kg", 4)}</td>
                    <td>{formatQtyText(compared.energy.gridPowerW, "W")}</td>
                    <td>{formatQtyText(compared.logistics.totalInfraMassKg, "kg")}</td>
                    <td>{compared.logistics.nMissions}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      <footer className="report-footer">
        <span>REPRODUCIBILITY LINK</span>
        <a href={paramsToUrl(params)}>{paramsToUrl(params)}</a>
      </footer>
    </section>
  );
}
