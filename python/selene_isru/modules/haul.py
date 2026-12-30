from __future__ import annotations

import math
from collections.abc import Callable
from typing import Any

from ..constants import c
from .logistics import launch_mass_per_mission_kg, payload_per_mission_kg
from .refuel import makes_lander_fuel, sortie_propellant_kg
from .trains import output_days_by

# Landings hauled one by one; a near-empty lander can need millions.
MAX_HAULED_LANDINGS = 1000


def orbit_leo_per_kg(params: dict[str, Any]) -> float | None:
    """Launch mass per kg delivered to the staging orbit; None when nothing arrives."""
    payload = (
        params["M0leo"] * math.exp(-(params["dvTotal"] - params["dvDescent"]) / (params["IspLander"] * c("g0")))
        - params["MdryLander"]
        - params["MresidProp"]
    )
    return params["M0leo"] / (params["etaPack"] * payload) if payload > 0 and params["etaPack"] > 0 else None


def haul_terms(params: dict[str, Any]) -> dict[str, float] | None:
    """Delivery by a lander refuelled at the plant: launch mass and product per kg of cargo it lands.

    Launch vehicles stop in the staging orbit (dvTotal less the landing); the lander climbs empty and lands a load on
    propellant loaded on the surface. Fuel the plant does not make lands as part of the cargo. None when a flight
    lands nothing net, or costs as much launch mass as an expendable landing."""
    landing = launch_mass_per_mission_kg(params) / (params["etaPack"] * payload_per_mission_kg(params))
    if not landing > 0:
        return None
    flight = sortie_propellant_kg({**params, "McargoUp": 0})
    earth_fuel = 0 if makes_lander_fuel(params) else flight["fuelKg"]
    net_cargo = params["McargoDown"] - earth_fuel
    if net_cargo <= 0:
        return None
    orbit = orbit_leo_per_kg(params)
    if orbit is None:
        return None
    leo_per_landed_kg = orbit * params["McargoDown"] / net_cargo
    if leo_per_landed_kg >= landing:
        return None
    return {
        "orbitLeoPerKg": orbit,
        "netCargoKg": net_cargo,
        "propellantPerFlightKg": flight["totalKg"],
        "earthFuelPerFlightKg": earth_fuel,
        "leoPerLandedKg": leo_per_landed_kg,
        "o2PerKg": flight["oxidizerKg"] / net_cargo,
        "fuelPerKg": flight["fuelKg"] / net_cargo if makes_lander_fuel(params) else 0,
        "landerLeoKg": orbit * (params["MdryReusable"] + sortie_propellant_kg({**params, "McargoDown": 0})["descentKg"]),
    }


def plan_haul(
    streams: list[tuple[float, float, float]],
    sortie_interval_days: float | None,
    start_days: list[float],
    n_missions: int,
    interval_days: float,
    load_kg: Callable[[int], float],
    supply_kg_per_day: float,
) -> dict[str, Any]:
    """What the refuelled lander hauls. `streams` are (supply, a demand's need, burned per kg of cargo) by component.

    Spares and feed come first, then each plant landing after the first product takes what was made since the last
    one. A demand's sorties are served before either, and spares then wait for the first one after full output."""
    first = start_days[0]
    ramp_days = start_days[-1] - first
    supply_from = 0.0
    if sortie_interval_days is not None and ramp_days > 0:
        supply_from = output_days_by(start_days, first + math.ceil(ramp_days / sortie_interval_days) * sortie_interval_days)
    supply_share = 0.0
    if supply_kg_per_day > 0:
        supply_share = max(0, min(1, *((supply - need) / (supply_kg_per_day * per_kg) for supply, need, per_kg in streams)))
    supplies_take_all = supply_kg_per_day > 0 and supply_share < 1
    landing_kg: list[float] = []
    hauled = 0.0
    before = first
    first_landing = math.floor(first / interval_days) + 1
    for i in range(first_landing, min(n_missions, first_landing + MAX_HAULED_LANDINGS)):
        day = i * interval_days
        made = output_days_by(start_days, day)
        since_last = made - output_days_by(start_days, before)
        cargo = load_kg(i)
        for supply, need, per_kg in streams:
            # Without a demand, spares come first; when they outrun the product they leave nothing.
            if sortie_interval_days is not None:
                free = supply
            else:
                free = 0 if supplies_take_all else supply - supply_share * (supply_kg_per_day * per_kg)
            spare = min(free * since_last, free * made - need * (day - first) - hauled * per_kg)
            cargo = min(cargo, max(0, spare) / per_kg)
        landing_kg.append(cargo)
        hauled += cargo
        before = day
    return {
        "supplyShare": supply_share,
        "supplyFromOutputDays": supply_from,
        "firstLanding": first_landing,
        "landingKg": landing_kg,
    }


def hauled_by(plan: dict[str, Any], landers: int) -> float:
    """Plant cargo the refuelled lander has landed once `landers` landings are down [kg]."""
    total = 0.0
    for k in range(max(0, min(len(plan["landingKg"]), landers - plan["firstLanding"]))):
        total += plan["landingKg"][k]
    return total
