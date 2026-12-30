import { coverGPerCm2, galacticDoseMSvPerDay, PARAM_META, PHYSICAL_CONSTANTS } from "@selene-isru/engine";
import { formatQtyProse } from "../lib/format";
import { useStore } from "../state/store";

const W = 260;
const H = 104;
const LEFT = 30;
const RIGHT = 8;
const TOP = 10;
const BOTTOM = 22;
const TOP_MSV = 350;
const MAX_M = PARAM_META.tHabitatCoverM.max;

const x = (coverM: number): number => LEFT + (coverM / MAX_M) * (W - LEFT - RIGHT);
const y = (mSvPerYear: number): number => H - BOTTOM - (mSvPerYear / TOP_MSV) * (H - TOP - BOTTOM);

/** The curve every cover sits on, from the engine: it depends on no input. */
const CURVE = Array.from({ length: 101 }, (_, i) => {
  const coverM = (i / 100) * MAX_M;
  return `${i === 0 ? "M" : "L"}${x(coverM).toFixed(1)},${y(galacticDoseMSvPerDay(coverGPerCm2(coverM)) * 365).toFixed(1)}`;
}).join("");

/** What the habitat's regolith cover does for the crew's radiation dose. */
export function CoverDose(): React.JSX.Element | null {
  const coverM = useStore((s) => s.params.tHabitatCoverM);
  const hours = useStore((s) => s.params.hoursOutsidePerWeek);
  const dose = useStore((s) => s.result.dose);
  if (coverM === 0) return null;
  const limit = PHYSICAL_CONSTANTS.HMarrow30DayMGyEq.value;
  const measuredEnd = 20;
  const inside = formatQtyProse(dose.coverMSvPerYear, "mSv/yr");
  const bare = formatQtyProse(dose.bareMSvPerYear, "mSv/yr");

  return (
    <div className="cover-dose">
      <span className="cover-dose-title">COSMIC RAY DOSE BY COVER, mSv/yr</span>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Cosmic ray dose by cover thickness. ${inside} behind ${formatQtyProse(coverM, "m")}, ${bare} with none.`}>
        {[0, 100, 200, 300].map((dose) => (
          <g key={dose}>
            <line x1={LEFT} x2={W - RIGHT} y1={y(dose)} y2={y(dose)} className="cover-dose-grid" />
            <text x={LEFT - 5} y={y(dose) + 3.5} textAnchor="end">{dose}</text>
          </g>
        ))}
        {[0, 1, 2, 3, 4, 5].map((m) => (
          <text key={m} x={x(m)} y={H - 7} textAnchor={m === MAX_M ? "end" : "middle"}>{m === MAX_M ? `${m} m` : m}</text>
        ))}
        <path d={CURVE} className="cover-dose-curve" />
        <circle cx={x(coverM)} cy={y(dose.coverMSvPerYear)} r={4.5} className="cover-dose-point" />
      </svg>
      <p className="rail-mode-note">
        Behind the cover, cosmic rays give {inside}; on the open surface, {bare}. A crew member outside {formatQtyProse(hours, "h")} a
        week takes {formatQtyProse(dose.crewMSvPerYear, "mSv/yr")}, and reaches NASA&apos;s {PHYSICAL_CONSTANTS.HCareerMSv.value} mSv
        career limit in {(dose.careerLimitDays / 365).toFixed(1)} years.
      </p>
      <p className="rail-mode-note">
        The solar storms of October 1989 would give {dose.coverGPerCm2 > measuredEnd ? "at most " : ""}
        {formatQtyProse(dose.stormMGyEq, "mGy-Eq")} to the marrow inside, against a 30-day limit of {limit}.
      </p>
    </div>
  );
}
