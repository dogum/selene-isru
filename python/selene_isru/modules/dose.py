from __future__ import annotations

import math
from typing import Any

from ..constants import DOSE_CURVES, c

DAYS_PER_YEAR = 365
HOURS_PER_WEEK = 168


def _between(curve: dict[str, Any], g_per_cm2: float) -> float | None:
    """Straight line between the curve's points; None past its last one."""
    x = curve["coverGPerCm2"]
    y = curve["dose"]
    i = next((k for k, edge in enumerate(x) if edge > g_per_cm2), None)
    if i is None:
        return y[-1] if g_per_cm2 == x[-1] else None
    share = (g_per_cm2 - x[i - 1]) / (x[i] - x[i - 1])
    return y[i - 1] + share * (y[i] - y[i - 1])


def cover_g_per_cm2(thickness_m: float) -> float:
    """Areal density of a regolith layer at the density it heaps to [g/cm^2]."""
    return (c("rhoBerm") * thickness_m) / 10


def galactic_dose_msv_per_day(g_per_cm2: float) -> float:
    """Galactic cosmic ray dose equivalent at solar minimum inside a regolith dome on the Moon [mSv/day].

    Deeper than the curve it keeps falling at the rate of the last two points."""
    inside = _between(DOSE_CURVES["galactic"], g_per_cm2)
    if inside is not None:
        return inside
    x = DOSE_CURVES["galactic"]["coverGPerCm2"]
    y = DOSE_CURVES["galactic"]["dose"]
    fall_per_g_per_cm2 = math.log(y[-2] / y[-1]) / (x[-1] - x[-2])
    return y[-1] * math.exp(-fall_per_g_per_cm2 * (g_per_cm2 - x[-1]))


def storm_dose_mgy_eq(g_per_cm2: float) -> float:
    """Bone marrow dose from the October 1989 solar storms behind regolith [mGy-Eq], held past the curve's end."""
    inside = _between(DOSE_CURVES["solarStorm"], g_per_cm2)
    return DOSE_CURVES["solarStorm"]["dose"][-1] if inside is None else inside


def simulate_dose(params: dict[str, Any]) -> dict[str, float]:
    """What a year at the outpost gives a crew member who works outside part of each week; mirrors `simulateDose`."""
    cover = cover_g_per_cm2(params["tHabitatCoverM"])
    outside = params["hoursOutsidePerWeek"] / HOURS_PER_WEEK
    bare = galactic_dose_msv_per_day(0)
    behind = galactic_dose_msv_per_day(cover)
    crew_msv_per_day = outside * bare + (1 - outside) * behind
    return {
        "coverGPerCm2": cover,
        "bareMSvPerYear": bare * DAYS_PER_YEAR,
        "coverMSvPerYear": behind * DAYS_PER_YEAR,
        "crewMSvPerYear": crew_msv_per_day * DAYS_PER_YEAR,
        "careerLimitDays": c("HCareerMSv") / crew_msv_per_day,
        "stormMGyEq": storm_dose_mgy_eq(cover),
    }
