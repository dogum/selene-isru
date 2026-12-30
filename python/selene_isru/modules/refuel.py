from __future__ import annotations

import math
from typing import Any

from ..constants import c
from .trains import day_at_output, output_days_by

DAYS_PER_YEAR = 365
# Sorties drawn on the stores; enough to show the pattern settle.
MIN_HORIZON_DAYS = 2 * DAYS_PER_YEAR
HORIZON_SORTIES = 3


def lander_engine(params: dict[str, Any]) -> tuple[float, float]:
    """The reusable lander's specific impulse [s] and oxygen over fuel [kg/kg]."""
    if params["landerFuel"] == "methane":
        return params["IspMethalox"], params["mixtureRatioMethalox"]
    return params["IspReusable"], params["mixtureRatio"]


def makes_lander_fuel(params: dict[str, Any]) -> bool:
    """Hydrogen in polar propellant mode, methane from the Sabatier loop; mirrors `makesLanderFuel`."""
    if params["site"] != "polar":
        return False
    if params["landerFuel"] == "methane":
        return params["enableSabatier"]
    return not params["enableSabatier"] and params["polarProduct"] == "propellant"


def fuels_lander(params: dict[str, Any]) -> bool:
    """Whether the plant can supply the lander at all; mirrors `fuelsLander`."""
    splits_water = not params["enableSabatier"] and params["polarProduct"] == "propellant"
    return params["site"] != "polar" or makes_lander_fuel(params) or splits_water


def sortie_propellant_kg(params: dict[str, Any]) -> dict[str, float]:
    """Ideal rocket equation, two legs, all propellant loaded on the surface."""
    isp, mixture_ratio = lander_engine(params)
    exhaust_velocity = isp * c("g0")
    descent_kg = (params["MdryReusable"] + params["McargoDown"]) * (math.exp(params["dvDescent"] / exhaust_velocity) - 1)
    ascent_kg = (params["MdryReusable"] + params["McargoUp"] + descent_kg) * (
        math.exp(params["dvAscent"] / exhaust_velocity) - 1
    )
    total_kg = descent_kg + ascent_kg
    return {
        "descentKg": descent_kg,
        "ascentKg": ascent_kg,
        "totalKg": total_kg,
        "oxidizerKg": total_kg * mixture_ratio / (1 + mixture_ratio),
        "fuelKg": total_kg / (1 + mixture_ratio),
    }


def simulate_refuel(
    params: dict[str, Any], sortie: dict[str, float], supply: dict[str, float]
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    demand_o2 = sortie["oxidizerKg"] * params["sortiesPerYear"] / DAYS_PER_YEAR
    demand_fuel = sortie["fuelKg"] * params["sortiesPerYear"] / DAYS_PER_YEAR
    available_o2 = supply["o2KgPerDay"] * params["plantAvailability"]
    available_fuel = supply["fuelKgPerDay"] * params["plantAvailability"]
    # Each component is used up to its own demand; Earth makes up either shortfall.
    isru_o2 = min(available_o2, demand_o2)
    isru_fuel = min(available_fuel, demand_fuel)
    used = isru_o2 + isru_fuel
    demand = demand_o2 + demand_fuel

    warnings: list[dict[str, Any]] = []
    if sortie["totalKg"] > params["MtankReusable"]:
        warnings.append(
            {
                "id": "refuel-tank-exceeded",
                "severity": "caution",
                "module": "refuel",
                "message": "A sortie needs more propellant than the reusable lander's tanks hold; the demand assumes the load fits.",
                "value": sortie["totalKg"],
                "limit": params["MtankReusable"],
            }
        )

    refuel = {
        "descentPropellantKg": sortie["descentKg"],
        "ascentPropellantKg": sortie["ascentKg"],
        "propellantPerSortieKg": sortie["totalKg"],
        "oxidizerPerSortieKg": sortie["oxidizerKg"],
        "fuelPerSortieKg": sortie["fuelKg"],
        "demandO2KgPerDay": demand_o2,
        "demandFuelKgPerDay": demand_fuel,
        "supplyO2KgPerDay": available_o2,
        "supplyFuelKgPerDay": available_fuel,
        "isruO2KgPerDay": isru_o2,
        "isruFuelKgPerDay": isru_fuel,
        "isruShare": used / demand if demand > 0 else 0,
        "earthPropellantKgPerYear": (demand - used) * DAYS_PER_YEAR,
        "surplusKgPerDay": available_o2 + available_fuel - used + supply["otherKgPerDay"] * params["plantAvailability"],
        "oxidizerSortiesPerYear": available_o2 * DAYS_PER_YEAR / sortie["oxidizerKg"] if sortie["oxidizerKg"] > 0 else 0,
        "fuelSortiesPerYear": available_fuel * DAYS_PER_YEAR / sortie["fuelKg"] if sortie["fuelKg"] > 0 else 0,
        "usedKgPerDay": used,
        "sortieIntervalDays": DAYS_PER_YEAR / params["sortiesPerYear"],
    }
    return refuel, warnings


def refuel_timeline(params: dict[str, Any], result: dict[str, Any]) -> list[dict[str, Any]]:
    """Tank drawdown from production start; mirrors `refuelTimeline`."""
    refuel = result["refuel"]
    if refuel is None:
        return []
    campaign = result["campaign"]

    loads = [refuel["oxidizerPerSortieKg"], refuel["fuelPerSortieKg"]]
    rates = [refuel["supplyO2KgPerDay"], refuel["supplyFuelKgPerDay"]]
    capacities = _store_capacities_kg(params, result, loads, rates)
    interval = refuel["sortieIntervalDays"]
    operating_days = campaign["campaignEndDay"] - campaign["firstProductDay"]
    horizon = min(operating_days, max(MIN_HORIZON_DAYS, HORIZON_SORTIES * interval))
    sorties = math.floor(horizon / interval + 1e-9)
    stores = [
        {"rate": rate, "load": load, "capacity": capacity, "level": 0.0}
        for rate, load, capacity in zip(rates, loads, capacities, strict=True)
    ]
    points: list[dict[str, Any]] = []

    def add(t: float, levels: list[float], event: str) -> None:
        points.append({"tDays": campaign["firstProductDay"] + t, "o2Kg": levels[0], "fuelKg": levels[1], "event": event})

    add(0, [0, 0], "production start")
    first = campaign["firstProductDay"]
    starts = campaign["trainStartDays"]
    ramp = starts[-1] - first

    def made_days(start: float, to: float) -> float:
        """Days of full output between two times; past the ramp, the days themselves."""
        if ramp <= 0 or start >= ramp:
            return to - start
        return output_days_by(starts, first + to) - output_days_by(starts, first + start)

    def fill_day(start: float, days: float) -> float:
        if ramp <= 0 or start >= ramp:
            return start + days
        return day_at_output(starts, output_days_by(starts, first + start) + days) - first

    for k in range(sorties + 1):
        start = k * interval
        end = min((k + 1) * interval, horizon)
        if end <= start:
            break
        # A store that fills before the next sortie levels off there.
        fills = sorted(
            t
            for t in (
                fill_day(start, (store["capacity"] - store["level"]) / store["rate"])
                if store["rate"] > 0 and store["level"] < store["capacity"]
                else math.inf
                for store in stores
            )
            if t < end - 1e-9
        )
        # Filling speeds up as each later train starts.
        joins = [
            (day - first, f"train {index + 1} starts")
            for index, day in enumerate(starts)
            if ramp > 0 and index > 0 and day != starts[index - 1] and start <= day - first < end - 1e-9
        ]
        for t, event in sorted([*((t, "store full") for t in fills), *joins], key=lambda mark: mark[0]):
            add(t, [min(s["capacity"], s["level"] + s["rate"] * made_days(start, t)) for s in stores], event)
        for store in stores:
            store["level"] = min(store["capacity"], store["level"] + store["rate"] * made_days(start, end))
        if end < (k + 1) * interval:
            add(end, [s["level"] for s in stores], "")
            break
        add(end, [s["level"] for s in stores], f"before sortie {k + 1}")
        for store in stores:
            store["level"] -= min(store["level"], store["load"])
        add(end, [s["level"] for s in stores], f"sortie {k + 1}")
    return points


def _store_capacities_kg(
    params: dict[str, Any], result: dict[str, Any], loads: list[float], rates: list[float]
) -> list[float]:
    """Oxygen and fuel store capacity; mirrors `storeCapacitiesKg`."""
    inventories = result["cryo"]["inventories"]
    if params["storageStream"] == "auto":
        capacities = []
        for stream, load in zip(("lox", "lch4" if params["landerFuel"] == "methane" else "lh2"), loads, strict=True):
            store = next((i for i in inventories if i["role"] == "product" and i["stream"] == stream), None)
            capacities.append(max(load, 0 if store is None else store["reserveInventoryKg"]))
        return capacities
    shared_kg = sum(i["reserveInventoryKg"] for i in inventories if i["role"] in ("product", "custom"))
    made_load_kg = sum(load for load, rate in zip(loads, rates, strict=True) if rate > 0)
    return [
        max(load, shared_kg * load / made_load_kg) if rate > 0 and made_load_kg > 0 else load
        for load, rate in zip(loads, rates, strict=True)
    ]
