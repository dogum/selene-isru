from __future__ import annotations

import math
from typing import Any

from ..constants import c


def excavator_fleet(params: dict[str, Any], soil_moved_kg_per_day: float) -> dict[str, float]:
    """Whole RASSOR-class excavators for the soil moved; mirrors `excavatorFleet`."""
    trip_seconds = (3 * params["haulDistanceM"]) / params["excavatorSpeedMps"] + params["excavatorLoadingMin"] * 60
    trips_per_day = max(1, math.floor((params["excavatorHoursPerDay"] * 3600) / trip_seconds))
    kg_per_day_each = trips_per_day * params["excavatorPayloadKg"]
    count = max(1, math.ceil(soil_moved_kg_per_day / kg_per_day_each))
    return {
        "tripsPerDay": trips_per_day,
        "kgPerDayEach": kg_per_day_each,
        "count": count,
        "massKg": count * params["excavatorMassKg"],
    }


def _drive_j_per_kg(speed_mps: float, distance_m: float, payload_kg: float) -> float:
    """Driving energy per kilogram of soil hauled round the three-leg loop on bare ground [J/kg]."""
    return ((c("PDriveW") / speed_mps + c("FDriveN")) * 3 * distance_m) / payload_kg


def mining_energy(params: dict[str, Any]) -> dict[str, float]:
    """Digging and driving per kilogram of soil moved [J/kg]; mirrors `miningEnergy`.

    `eMining` is a fleet's energy on 100 m hauls. RASSOR 2.0's measured wheel power (Zhang et al. 2024) over
    its own loop comes out, and the same power over this plant's loop goes in."""
    bare = _drive_j_per_kg(params["excavatorSpeedMps"], params["haulDistanceM"], params["excavatorPayloadKg"])
    surface = c("fSurfaceDrive") * bare
    drive = bare - surface if params["haulRoad"] == "graded" else bare
    return {
        "totalJPerKg": params["eMining"] + (drive - _drive_j_per_kg(c("vDriveRefMS"), c("dDriveRefM"), c("mDriveRefKg"))),
        "driveJPerKg": drive,
        "surfaceJPerKg": surface,
    }


def wheel_dust_reach_m(speed_mps: float) -> float:
    """How far a fenderless, non-slipping wheel throws dust on the level (NASA CR-4404) [m]."""
    return (1.5 * math.sqrt(3) * speed_mps**2) / c("gL")
