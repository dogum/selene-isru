from __future__ import annotations

import math
from typing import Any

from ..constants import c
from .haul import orbit_leo_per_kg
from .refuel import lander_engine, makes_lander_fuel


def depot_flight(params: dict[str, Any]) -> dict[str, float] | None:
    """One tanker flight to a depot in the staging orbit, and what it is worth; mirrors `depotFlight`.

    A plant that makes no fuel sells oxygen, and the tanker carries fuel for its next flight down from the depot.
    None when a flight leaves nothing net in orbit."""
    isp, mixture_ratio = lander_engine(params)
    exhaust_velocity = isp * c("g0")
    descent = math.exp(params["dvDescent"] / exhaust_velocity) - 1
    ascent_ratio = math.exp(params["dvAscent"] / exhaust_velocity)
    load = params["depotLoadKg"]
    dry = params["MdryReusable"] + params["fDepotTank"] * load
    # Fuel for the next flight is a share of the total, so the total is the root of one linear equation.
    landed_fuel_share = 0 if makes_lander_fuel(params) else 1 / (1 + mixture_ratio)
    slack = 1 - descent * landed_fuel_share * ascent_ratio
    orbit = orbit_leo_per_kg(params)
    if slack <= 0 or orbit is None:
        return None
    propellant = (descent * dry * ascent_ratio + (dry + load) * (ascent_ratio - 1)) / slack
    earth_fuel = propellant * landed_fuel_share
    delivered = load * (1 - params["fDepotLoss"])
    net_orbit = delivered - earth_fuel
    if net_orbit <= 0:
        return None
    product = load + propellant - earth_fuel
    return {
        "deliveredPerFlightKg": delivered,
        "propellantPerFlightKg": propellant,
        "earthFuelPerFlightKg": earth_fuel,
        "productPerFlightKg": product,
        "orbitLeoPerKg": orbit,
        "leoSavedPerProductKg": orbit * net_orbit / product,
        "tankerDryKg": dry,
        "tankerLeoKg": orbit * dry * (1 + descent),
    }


def depot_load(params: dict[str, Any]) -> dict[str, float] | None:
    """What one flight takes from the plant's stores, cargo and propellant together; None when it sells nothing."""
    flight = depot_flight(params)
    if flight is None:
        return None
    fuel = flight["productPerFlightKg"] / (1 + lander_engine(params)[1]) if makes_lander_fuel(params) else 0
    return {"oxidizerKg": flight["productPerFlightKg"] - fuel, "fuelKg": fuel}
