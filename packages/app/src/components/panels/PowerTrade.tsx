import { useMemo, useState } from "react";
import { craterCabled, fissionCrossoverKw, nearTermFission, nuclearMassAtKwe, PHYSICAL_CONSTANTS, solarMassAtKwe } from "@selene-isru/engine";
import type { SimParams } from "@selene-isru/engine";
import { scaleLog } from "d3-scale";
import { line as d3line } from "d3-shape";
import { useSize } from "../../lib/hooks";
import { formatQty, formatQtyText } from "../../lib/format";
import { timeseriesCsv } from "../../analysis/panelExports";
import { powerPlantLoadW } from "../../analysis/summary";
import { useStore } from "../../state/store";
import { ExportButton } from "./ExportButton";

const STRING_LABELS: Record<SimParams["powerStrings"], string> = {
  "4x25": "4 × 25%",
  "2x50": "2 × 50%",
  "4x50": "4 × 50%",
  "2x100": "2 × 100%",
  "3x50": "3 × 50%",
  "1x100": "1 × 100%"
};

/**
 * §4.3 — solar vs nuclear mass trade on log-log axes, driven only by
 * SimResult + input params and the engine's public fission mass and crossover helpers.
 */
export function PowerTrade(): React.JSX.Element {
  const result = useStore((s) => s.result);
  const compareResult = useStore((s) => s.compareResult);
  const params = useStore((s) => s.params);
  const nearTerm = nearTermFission(params);
  const timeseries = useStore((s) => s.timeseries);
  const [ref, size] = useSize<HTMLDivElement>();
  const [tYears, setTYears] = useState(0);

  const width = Math.max(280, size.width);
  const height = 380;
  const margin = { top: 16, right: 20, bottom: 38, left: 78 };

  // A ridge plant's power system also carries the mine link's loss, or drops the mine's load.
  const pGridKw = powerPlantLoadW(result) / 1000;
  const comparePGridKw = powerPlantLoadW(compareResult) / 1000;
  // β from the engine's own solar sizing at the operating point (no re-derivation)
  const beta = result.power.solarSlopeKgPerKw;

  // degradation-adjusted solar and fission mass curves at scrubber time t,
  // from the same engine helpers fissionCrossoverKw uses, so the curves and the
  // crossover agree. The solar curve carries a crater cable; the fission curve
  // the shield's growth and the reactor's economy of scale.
  const pCritT = fissionCrossoverKw(params, beta, tYears);

  const chart = useMemo(() => {
    const compareMassKg =
      compareResult.power.architecture === "solar" ? compareResult.power.solarMassKg : compareResult.power.nuclearMassKg;
    const anchors = [pGridKw, comparePGridKw, result.power.pCritW / 1000, pCritT ?? 0].filter((v) => v > 0);
    const lo = Math.max(0.1, Math.min(...anchors) / 12);
    const hi = Math.max(...anchors) * 12;
    const x = scaleLog().domain([lo, hi]).range([margin.left, width - margin.right]);

    const samples = 60;
    const pts: number[] = [];
    for (let i = 0; i <= samples; i++) {
      pts.push(lo * Math.pow(hi / lo, i / samples));
    }
    const solarPts = pts.map((p) => [p, Math.max(1, solarMassAtKwe(params, beta, p, tYears))] as const);
    const nukePts = pts.map((p) => [p, Math.max(1, nuclearMassAtKwe(params, p, tYears))] as const);
    const allMass = [...solarPts, ...nukePts].map((d) => d[1]);
    allMass.push(Math.max(1, compareMassKg));
    const y = scaleLog()
      .domain([Math.max(1, Math.min(...allMass) / 2), Math.max(...allMass) * 2])
      .range([height - margin.bottom, margin.top]);

    const gen = d3line<readonly [number, number]>()
      .x((d) => x(d[0]))
      .y((d) => y(d[1]));

    return {
      x,
      y,
      solarPath: gen(solarPts) ?? "",
      nukePath: gen(nukePts) ?? "",
      xTicks: x.ticks(4),
      yTicks: y.ticks(4)
    };
  }, [pGridKw, comparePGridKw, compareResult.power.architecture, compareResult.power.solarMassKg, compareResult.power.nuclearMassKg, result.power.pCritW, pCritT, beta, params, tYears, width, margin.left, margin.right, margin.top, margin.bottom]);

  const opMassKg =
    result.power.architecture === "solar" ? result.power.solarMassKg : result.power.nuclearMassKg;
  const compareOpMassKg =
    compareResult.power.architecture === "solar" ? compareResult.power.solarMassKg : compareResult.power.nuclearMassKg;

  return (
    <div className="panel-section" ref={ref}>
      <div className="panel-header">
        SOLAR ↔ NUCLEAR TRADE
        <span className="num">{pCritT === null ? "NO CROSSOVER" : pCritT === 0 ? "FISSION LIGHTER AT EVERY SIZE" : `P_CRIT ${formatQtyText(pCritT * 1000, "W")}`}</span>
      </div>

      <div className="chart-well power-well">
        <svg width={width} height={height} role="img" aria-label="Power architecture mass trade">
          {/* gridlines */}
          {chart.xTicks.map((t) => (
            <line
              key={`x${t}`}
              x1={chart.x(t)}
              x2={chart.x(t)}
              y1={margin.top}
              y2={height - margin.bottom}
              stroke="var(--earthshine)"
              strokeOpacity="0.22"
            />
          ))}
          {chart.yTicks.map((t) => (
            <line
              key={`y${t}`}
              x1={margin.left}
              x2={width - margin.right}
              y1={chart.y(t)}
              y2={chart.y(t)}
              stroke="var(--earthshine)"
              strokeOpacity="0.22"
            />
          ))}
          {chart.xTicks.map((t) => (
            <text key={`xl${t}`} className="axis-label" x={chart.x(t)} y={height - margin.bottom + 16} textAnchor="middle">
              {formatQty(t * 1000, "W").value} {formatQty(t * 1000, "W").unit}
            </text>
          ))}
          {chart.yTicks.filter((t) => /^[125]/.test(String(t))).map((t) => (
            <text key={`yl${t}`} className="axis-label" x={margin.left - 8} y={chart.y(t) + 3} textAnchor="end">
              {formatQty(t, "kg").value} {formatQty(t, "kg").unit}
            </text>
          ))}

          {/* P_crit hairline */}
          {pCritT !== null && pCritT > 0 && (
            <g>
              <line
                x1={chart.x(pCritT)}
                x2={chart.x(pCritT)}
                y1={margin.top}
                y2={height - margin.bottom}
                stroke="var(--text-mid)"
                strokeDasharray="3 3"
              />
              <text className="axis-label" x={chart.x(pCritT) + 5} y={margin.top + 10}>
                P_CRIT
              </text>
            </g>
          )}

          <path d={chart.solarPath} fill="none" stroke="var(--solar)" strokeWidth="1.8" />
          <path d={chart.nukePath} fill="none" stroke="var(--fission)" strokeWidth="1.8" />

          {/* operating point */}
          {pGridKw > 0 && (
            <circle
              cx={chart.x(pGridKw)}
              cy={chart.y(Math.max(1, opMassKg))}
              r="6"
              fill="none"
              stroke="var(--melt)"
              strokeWidth="2"
            />
          )}
          {comparePGridKw > 0 && (
            <g>
              <circle
                cx={chart.x(comparePGridKw)}
                cy={chart.y(Math.max(1, compareOpMassKg))}
                r="5"
                fill="none"
                stroke="var(--cryo)"
                strokeWidth="1.8"
                strokeDasharray="3 2"
              />
              <text className="axis-label" x={chart.x(comparePGridKw) + 8} y={chart.y(Math.max(1, compareOpMassKg)) - 6}>
                B
              </text>
            </g>
          )}
        </svg>
      </div>

      <div className="power-scrub">
        <label className="mono" htmlFor="power-t">
          T+<span className="num">{tYears.toFixed(1)}</span> YR
        </label>
        <input
          id="power-t"
          type="range"
          min={0}
          max={params.missionYears}
          step={params.missionYears / 100}
          value={tYears}
          aria-label="Mission elapsed time"
          onChange={(e) => setTYears(Number(e.target.value))}
          style={{
            background: `linear-gradient(to right, var(--melt) ${(tYears / params.missionYears) * 100}%, var(--line) ${(tYears / params.missionYears) * 100}%)`
          }}
        />
      </div>
      <p className="panel-caption">
        Scrub mission time: solar array degradation compounds and rotates the yellow line upward,
        drifting the break-even point P_crit to the right.
      </p>

      <div className="power-stats mono">
        <div>
          ARCHITECTURE <b className="num">{result.power.architecture.toUpperCase()}</b>
        </div>
        <div>
          SOLAR SYS <b className="num">{formatQtyText(result.power.solarMassKg, "kg")}</b>
        </div>
        <div>
          NUCLEAR SYS <b className="num">{formatQtyText(result.power.nuclearMassKg, "kg")}</b>
        </div>
        <div>
          ARRAY <b className="num">{formatQtyText(result.power.solarArrayM2, "m^2")}</b>
        </div>
        <div>
          ARRAY DUST <b className="num">{(100 * (1 - result.power.arrayDustTransmittance)).toFixed(1)}% light lost</b>
        </div>
        <div>
          RADIATOR <b className="num">{formatQtyText(result.power.radiatorM2, "m^2")} · {nearTerm ? "" : `${formatQtyText(result.power.radiatorMassKg, "kg")} · `}{formatQtyText(result.power.radiatorEffectiveK, "K")}</b>
        </div>
        <div>
          SHIELD <b className="num">{formatQtyText(result.power.shieldMassKg, "kg")}</b>
        </div>
        <div>
          CABLE <b className="num">{formatQtyText(params.dSeparationKm, "km")} · {formatQtyText(result.power.cableVoltageV, "V")} {params.cableForm === "ac" ? "AC" : "DC"} · {formatQtyText(result.power.cableMassKg, "kg")} · {formatQtyText(result.power.cableLossW, "W")} lost</b>
        </div>
        <div>
          STRINGS <b className="num">{nearTerm ? `${STRING_LABELS["4x25"]} · in NASA's unit mass` : `${STRING_LABELS[params.powerStrings]} · ${formatQtyText(result.power.stringFixedKg, "kg")} fixed`}{result.power.stirlingUnits > 0 && ` · ${result.power.stirlingUnits} converters of up to ${PHYSICAL_CONSTANTS.PStirlingUnitMaxKwe.value} kW`}</b>
        </div>
        <div>
          REACTORS <b className="num">{result.power.reactorsInstalled} landed · {formatQtyText(result.power.reactorUnitKwe * 1000, "W")} each · {result.power.outputWithReactorDown === 0 ? "no power" : `${Math.round(100 * result.power.outputWithReactorDown)}% of the load`} with one down</b>
        </div>
        <div>
          CONVERTERS <b className="num">{formatQtyText(result.power.converterLossW, "W")} lost at the two ends{nearTerm ? "" : ` · ${formatQtyText(result.power.converterRadiatorM2, "m^2")} · ${formatQtyText(result.power.converterRadiatorKg, "kg")} to cool them`}</b>
        </div>
        {params.fissionConverter === "brayton" && params.dTBraytonDerateK > 0 && (
          <div>
            BRAYTON <b className="num">{formatQtyText(params.dTBraytonDerateK, "K")} below its design · each converter makes {Math.round(100 * result.power.converterOutputFraction)}% of its power</b>
          </div>
        )}
        {(params.fissionSiting === "berm" || params.fissionSiting === "buried") && (
          <div>
            {params.fissionSiting === "berm" ? "REACTOR BERM" : "REACTOR HOLE"} <b className="num">
              {formatQtyText(result.power.reactorEarthworkKg, "kg")}
              {(result.ridgePlant?.mineReactorEarthworkKg ?? 0) > 0 && ` and ${formatQtyText(result.ridgePlant!.mineReactorEarthworkKg, "kg")} at the mine`} · {formatQtyText(result.excavation.reactorEarthworkDays, "days")} digging
            </b>
          </div>
        )}
        {params.fissionSiting === "terrain" && (
          <div>
            TERRAIN <b className="num">hides the reactor · crew needs no shield past {formatQtyText(result.power.terrainClearKm, "km")}</b>
          </div>
        )}
        {result.power.architecture === "nuclear" && params.fissionSiting !== "terrain" && (
          <div>
            HORIZON <b className="num">{formatQtyText(result.power.horizonKm, "km")} · outpost {result.warnings.some((w) => w.id === "outpost-beyond-horizon") ? "beyond, shield not credited" : "in view"}</b>
          </div>
        )}
        {result.power.beamedFloorPowerW !== null && (
          <div>
            BEAMED FLOOR <b className="num">{formatQtyText(result.power.beamedFloorPowerW, "W")}</b>
          </div>
        )}
        {result.ridgePlant !== null && (
          <div>
            MINE POWER <b className="num">{formatQtyText(result.ridgePlant.minePowerW, "W")} {params.minePower === "reactor"
              ? "from its own reactor"
              : `for ${formatQtyText(result.ridgePlant.linkSentW, "W")} sent${params.minePower === "beam" ? ` on ${result.ridgePlant.linkBeams.toLocaleString("en-US")} laser beams` : " by cable"}`} · {formatQtyText(result.ridgePlant.linkMassKg, "kg")}</b>
          </div>
        )}
        <div>
          SOLAR SIZING <b className="num">{result.power.solarArrayRatio.toFixed(1)}× the load in arrays · {formatQtyText(result.power.solarStorageHours, "h")} stored in {formatQtyText(result.power.solarStorageKg, "kg")} of {params.storageType === "battery" ? "batteries" : "fuel cells and tanks"}</b>
        </div>
        {craterCabled(params) && (
          <>
            <div>
              CRATER CABLE <b className="num">{formatQtyText(params.dCraterCableKm, "km")} · {formatQtyText(result.power.craterCableV, "V")} {params.cableForm === "ac" ? "AC" : "DC"} · {formatQtyText(result.power.craterCableKg, "kg")} · {formatQtyText(result.power.craterCableLossW, "W")} lost{result.power.architecture === "nuclear" ? " if solar" : ""}</b>
            </div>
            <div>PROFILE <b className="num">{result.power.siteProfile.mode.toUpperCase()}</b></div>
          </>
        )}
        {result.site === "polar" && result.ridgePlant === null && !craterCabled(params) && (
          <>
            <div>
              LASER BEAMS <b className="num">{result.power.beamLinks.toLocaleString("en-US")} of {formatQtyText((params.IbeamReceiver * Math.PI * params.rReceiver ** 2) / 1000, "kW")} · {formatQtyText(result.power.beamHardwareKg, "kg")} · {formatQtyText(result.power.beamReceiverM2, "m^2")} receivers{result.power.architecture === "nuclear" ? " if solar" : ""}</b>
            </div>
            <div>PROFILE <b className="num">{result.power.siteProfile.mode.toUpperCase()}</b></div>
            <div>AVG DELIVERED <b className="num">{(result.power.siteProfile.averageDeliveredFraction * 100).toFixed(1)}%</b></div>
            <div>RX OUTAGE <b className="num">{formatQtyText(result.power.siteProfile.longestReceiverOutageHours, "h")}</b></div>
          </>
        )}
      </div>
      <div className="panel-exports">
        <ExportButton
          label="TIMESERIES CSV"
          what="timeseries"
          title="One lunar day/night cycle at 96 samples: solar output, load, storage state, tank fill, boil-off, and production"
          build={() => timeseriesCsv(timeseries)}
        />
      </div>
    </div>
  );
}
