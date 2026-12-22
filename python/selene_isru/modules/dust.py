from __future__ import annotations

import math
from typing import Any

from ..constants import c

RAD = math.pi / 180
ANGLES = 100


def _thrown(x: float) -> float:
    """Dust reaching distance x [m], summed over ejection angles up to 1 degree; relative units."""
    total = 0.0
    for i in range(1, ANGLES + 1):
        speed = math.sqrt(x * c("gL") / math.sin(2 * i * RAD / ANGLES))
        total += math.exp(-0.5 * ((speed - c("vDustMeanMS")) / c("sigmaDustMS")) ** 2)
    return total


def landing_dust_mg_cm2(distance_km: float) -> float:
    """Dust one landing or launch from bare ground leaves at a distance [mg/cm^2] (NASA CR-4404, model 2)."""
    return c("mDustRefMgCm2") * _thrown(distance_km * 1000) / _thrown(c("dDustRefM"))


def array_dust(params: dict[str, Any]) -> dict[str, float]:
    """Dust on the arrays at the mission's end or just before a cleaning; a landing pad stops the landings' share."""
    years = min(params["missionYears"], params["dustCleanYears"])
    landings = 0 if params["nLandingPads"] >= 1 else params["nDustLandingsPerYear"]
    from_landings = landings * landing_dust_mg_cm2(params["dArrayLandingKm"]) if landings > 0 else 0.0
    dust = years * (params["dustNaturalMgCm2Yr"] + from_landings)
    return {"dustMgCm2": dust, "transmittance": math.exp(-params["kDustCm2PerMg"] * dust)}
