from __future__ import annotations

import math
from typing import Any

from ..constants import c
from .fleet import excavator_fleet, mining_energy, wheel_dust_reach_m
from .ilmenite import ilmenite_overburden_per_kg_o2, ilmenite_soil_per_kg_o2, reduces_ilmenite


def regolith_per_kg_product(params: dict[str, Any], x_o2_effective: float | None = None) -> float:
    if reduces_ilmenite(params):
        return ilmenite_soil_per_kg_o2(params)
    if params["site"] != "polar":
        return 1 / (x_o2_effective if x_o2_effective is not None else params["xO2"] * params["fExtract"])
    # Only the captured share of the mobilized ice becomes product water.
    return 1 / (params["chiIce"] * params["etaIceCapture"])


def simulate_excavation(params: dict[str, Any], x_o2_effective: float | None = None) -> dict[str, float | None]:
    g_l = c("gL")
    q = params["rhoReg"] * g_l * params["zDepth"]
    cutting_force_n = (
        params["c"] * params["Nc"]
        + q * params["Nq"]
        + 0.5 * params["rhoReg"] * g_l * params["wBlade"] * params["dBlade"] * params["Ngamma"]
    ) * params["wBlade"] * params["dBlade"]
    mech_power_w = cutting_force_n * params["vCut"] / params["etaDrive"]
    regolith_per_kg = regolith_per_kg_product(params, x_o2_effective)
    # Every plant's mining energy and fleet scale with the soil it moves. The
    # polar pit mine strips dry overburden to reach the icy regolith, and a
    # basalt mine the soil over the bedrock.
    if params["site"] == "polar":
        overburden_per_kg = (params["zIceCover"] / params["zIceMined"]) * regolith_per_kg
    elif reduces_ilmenite(params):
        overburden_per_kg = ilmenite_overburden_per_kg_o2(params)
    else:
        overburden_per_kg = 0
    soil_moved_per_kg = regolith_per_kg + overburden_per_kg
    soil_moved_kg_per_day = params["targetKgPerDay"] * soil_moved_per_kg
    fleet = excavator_fleet(params, soil_moved_kg_per_day)
    overburden_kg_per_day = params["targetKgPerDay"] * overburden_per_kg

    mining = mining_energy(params)
    groundwork_kg_per_day = (fleet["count"] + math.floor(params["nPrepExcavators"])) * fleet["kgPerDayEach"]
    return {
        "cuttingForceN": cutting_force_n,
        "mechPowerW": mech_power_w,
        "fleetMassKg": fleet["massKg"],
        "secExcavation_JPerKg": mining["totalJPerKg"] * soil_moved_per_kg,
        "regolithPerKgProduct": regolith_per_kg,
        "soilMovedPerKgProduct": soil_moved_per_kg,
        "soilMovedKgPerDay": soil_moved_kg_per_day,
        "overburdenKgPerDay": overburden_kg_per_day,
        "excavatorCount": fleet["count"],
        "excavatorTripsPerDay": fleet["tripsPerDay"],
        "excavatorKgPerDay": fleet["kgPerDayEach"],
        "miningJPerKg": mining["totalJPerKg"],
        "driveJPerKg": mining["driveJPerKg"],
        "surfaceDriveW": (mining["surfaceJPerKg"] * soil_moved_kg_per_day) / 86_400,
        "wheelDustReachM": wheel_dust_reach_m(params["excavatorSpeedMps"]),
        # Before the first ore, the whole fleet strips the cover over the first
        # stripAheadDays of mining (Kleinhenz & Paz 2020 strip the whole pit).
        "groundworkKgPerDay": groundwork_kg_per_day,
        # The same digging, if the ice is one standard error under LCROSS's.
        "leanIceOutputFraction": min(1, (c("chiIceLcross") - c("chiIceLcrossSigma")) / params["chiIce"]) if params["site"] == "polar" else None,
        "initialStripDays": (params["stripAheadDays"] * overburden_kg_per_day) / groundwork_kg_per_day,
    }
