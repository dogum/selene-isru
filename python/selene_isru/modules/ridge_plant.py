from __future__ import annotations

import math
from typing import Any

from ..constants import c
from .power import (
    beam_efficiency,
    beam_hardware,
    cable_efficiency,
    cable_mass_kg,
    converter_efficiencies,
    converter_radiator_flux,
    nuclear_mass_at_kwe,
    reactor_earthwork_at_kwe,
)


def plant_on_ridge(params: dict[str, Any]) -> bool:
    """NASA's polar layout: ice mined in the shadowed crater, hauled as water to a plant on the sunlit ridge."""
    return params["site"] == "polar" and params["polarLayout"] == "ridge"


def tanker_design(params: dict[str, Any]) -> dict[str, float]:
    """One tanker by Kleinhenz & Paz 2020's sizing rules, empty [kg], with the energy of each leg [Wh].

    A spherical aluminium tank with ullage, a battery for one loaded climb, and a platform of payload / payload
    ratio, with growth and structure margin on all of it. The battery carries its own mass, solved in closed form."""
    water = params["tankerWaterKg"]
    volume = water / c("rhoStore_waterIce") / (1 - c("fTankerUllage"))
    radius = math.cbrt(3 * volume / (4 * math.pi))
    tank_kg = 4 * math.pi * radius**2 * c("tTankerWallM") * c("densityAluminumKgPerM3")
    # Rolling and drive losses with distance, plus the climb through the drive train.
    rolling = params["eTankerWhPerKgKm"] * params["dTankerRouteKm"]
    leg_wh_per_kg = rolling + c("gL") * params["hTankerClimbM"] / params["etaDrive"] / 3600
    battery_kg_per_kg = leg_wh_per_kg / (c("DoDTankerBattery") * c("SETankerBatteryWhPerKg"))
    margin = 1 + c("fTankerMargin")
    without_battery = water + margin * (tank_kg + (water + tank_kg) / params["tankerPayloadRatio"])
    loaded_kg = without_battery / (1 - margin * (1 + 1 / params["tankerPayloadRatio"]) * battery_kg_per_kg)
    return {
        "massKg": loaded_kg - water,
        "tankKg": tank_kg,
        "batteryKg": battery_kg_per_kg * loaded_kg,
        "climbWh": leg_wh_per_kg * loaded_kg,
        # Empty, downhill: no credit for the descent.
        "descentWh": rolling * (loaded_kg - water),
    }


def mine_power_supply(params: dict[str, Any], mine_power_w: float) -> dict[str, float]:
    """The mine's power: a cable or laser beams from the ridge, or a fission plant of its own."""
    if params["minePower"] == "reactor":
        return {"sentW": 0, "massKg": nuclear_mass_at_kwe(params, mine_power_w / 1000), "beamLinks": 0}
    if params["minePower"] == "beam":
        reach = {**params, "zCraterDrop": params["dMineLinkKm"] * 1000}
        sent = mine_power_w / beam_efficiency(reach)
        beam = beam_hardware(reach, sent)
        return {"sentW": sent, "massKg": beam["massKg"], "beamLinks": beam["links"]}
    # The ridge's bus is DC, so the sending end is one switching stage whichever form the line takes.
    line = {**params, "dSeparationKm": params["dMineLinkKm"]}
    received = mine_power_w / converter_efficiencies(line)[1]
    cable = received / cable_efficiency(line)
    sent = cable / params["etaDcDcConverter"]
    heat = sent - cable + (received - mine_power_w)
    mass = (
        cable_mass_kg(line, cable / 1000)
        + params["kPmadKgPerKw"] * (cable + received) / 1000
        + params["kConverterRadiatorKgPerM2"] * heat / converter_radiator_flux(params)
    )
    return {"sentW": sent, "massKg": mass, "beamLinks": 0}


def tanker_fleet(params: dict[str, Any], water_kg_per_day: float) -> dict[str, Any]:
    """Whole tankers for the water the mine makes: one always filling, the rest covering the drives and the ridge stop."""
    tanker = tanker_design(params)
    trips_per_day = water_kg_per_day / params["tankerWaterKg"]
    fill_hours = 24 / trips_per_day
    drive_hours = params["dTankerRouteKm"] * 1000 / params["vTankerMps"] / 3600
    cycle_hours = max(fill_hours, params["tTankerRechargeH"]) + 2 * drive_hours + params["tTankerRechargeH"]
    count = max(2, math.ceil(cycle_hours / fill_hours - 1e-9))
    thaw_j_per_kg = c("dHfusIce") + c("cIceMean") * (c("TiceMelt") - params["Tpsr"])
    return {
        "tanker": tanker,
        "count": count,
        "tripsPerDay": trips_per_day,
        "driveHours": drive_hours,
        "cycleHours": cycle_hours,
        "driveW": trips_per_day * (tanker["climbWh"] + tanker["descentWh"]) / 24,
        "thawW": water_kg_per_day * thaw_j_per_kg / 86_400,
        "ridgeStandingW": (count - 1) * params["PTankerW"],
        "mineStandingW": params["PTankerW"],
    }


def tanker_power_w(fleet: dict[str, Any]) -> float:
    return fleet["driveW"] + fleet["thawW"] + fleet["ridgeStandingW"] + fleet["mineStandingW"]


def simulate_ridge_plant(
    params: dict[str, Any], fleet: dict[str, Any], grid_power_w: float, mining_power_w: float
) -> tuple[dict[str, float], list[dict[str, Any]]]:
    """The haul and the power split between mine and ridge; the ridge's bus carries what it sends the mine."""
    mine_power_w = mining_power_w + fleet["mineStandingW"]
    link = mine_power_supply(params, mine_power_w)
    warnings: list[dict[str, Any]] = []
    if link["beamLinks"] > 1:
        warnings.append({"id": "beam-links", "severity": "info", "module": "transport", "message": "NASA's beaming station design sends one 3 kW beam to a 1 kW user; the mine needs many such beams at once, at no economy of scale.", "value": link["beamLinks"], "limit": 1})
    tanker = fleet["tanker"]
    result = {
        "tankerCount": fleet["count"],
        "tankerMassKg": tanker["massKg"],
        "tankerBatteryKg": tanker["batteryKg"],
        "tankerFleetKg": fleet["count"] * tanker["massKg"],
        "tripsPerDay": fleet["tripsPerDay"],
        "driveHours": fleet["driveHours"],
        "cycleHours": fleet["cycleHours"],
        "roundTripWh": tanker["climbWh"] + tanker["descentWh"],
        "haulPowerW": tanker_power_w(fleet),
        "thawPowerW": fleet["thawW"],
        "minePowerW": mine_power_w,
        "ridgePowerW": grid_power_w - mine_power_w,
        "linkSentW": link["sentW"],
        "linkLossW": max(0, link["sentW"] - mine_power_w),
        "linkMassKg": link["massKg"],
        "linkBeams": link["beamLinks"],
        "mineReactorEarthworkKg": reactor_earthwork_at_kwe(params, mine_power_w / 1000) if params["minePower"] == "reactor" else 0,
        "busPowerW": grid_power_w - mine_power_w + link["sentW"],
    }
    return result, warnings
