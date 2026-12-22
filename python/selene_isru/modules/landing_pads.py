from __future__ import annotations

import math
from typing import Any

from ..constants import c


def landing_pad_design(params: dict[str, Any]) -> dict[str, float]:
    """Reusable landing pads by method (Metzger & Autry 2022).

    Each is graded and compacted, its inner disc sintered with microwaves, and
    its outer ring sintered, bound with polymer, or laid in gravel. One set of
    equipment builds every pad; polymer is landed for each.
    """
    pads = math.floor(params["nLandingPads"])
    method = params["padMethod"]
    inner_m2 = math.pi * params["rPadInnerM"] ** 2
    outer_m2 = math.pi * max(0.0, params["rPadOuterM"] ** 2 - params["rPadInnerM"] ** 2)
    energy_each_kwh = inner_m2 * params["ePadInnerKwhPerM2"]
    ring_days = 0.0
    ring_equipment_kg = 0.0
    polymer_kg = 0.0
    if method == "sintered":
        energy_each_kwh += outer_m2 * params["ePadOuterKwhPerM2"]
    elif method == "polymer":
        ring_days = outer_m2 / c("padPolymerM2PerDay")
        ring_equipment_kg = c("mPadPolymerKg")
        polymer_kg = pads * outer_m2 * c("kPadPolymerKgPerM2")
    else:
        ring_days = outer_m2 / c("padGravelM2PerDay")
        ring_equipment_kg = c("mPadGravelKg")
    grade_days = (inner_m2 + outer_m2) / c("padGradeM2PerDay")
    return {
        "pads": pads,
        "innerM2": inner_m2,
        "outerM2": outer_m2,
        "days": pads * (grade_days + energy_each_kwh / (params["padPowerKw"] * 24) + ring_days),
        "energyKWh": pads * energy_each_kwh,
        "massKg": (
            c("mPadGradeKg") + params["kPadSinterKgPerKw"] * params["padPowerKw"] + ring_equipment_kg + polymer_kg
            if pads > 0
            else 0.0
        ),
    }


def landing_pad_warnings(params: dict[str, Any], pad: dict[str, float], grid_power_w: float) -> list[dict[str, Any]]:
    """Sintering cannot draw more than the plant's own supply."""
    grid_kw = grid_power_w / 1000
    if pad["pads"] == 0 or params["padPowerKw"] <= grid_kw:
        return []
    return [
        {
            "id": "pad-power",
            "severity": "caution",
            "module": "sitePrep",
            "message": "Sintering the landing pad is given more power than the plant's supply carries.",
            "value": params["padPowerKw"],
            "limit": grid_kw,
        }
    ]
