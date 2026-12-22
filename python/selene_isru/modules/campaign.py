from __future__ import annotations

import math
from typing import Any

from .logistics import launch_mass_per_mission_kg

DAYS_PER_YEAR = 365
# Landings marked one by one; beyond this the grid samples show the staircase.
MAX_LANDING_EVENTS = 100
# Regular samples per timeline, whatever step was asked for.
MAX_SAMPLES = 2000


def _capacity_kg(params: dict[str, Any], basis: dict[str, Any]) -> float:
    return params["etaPack"] * basis["payloadPerMissionKg"]


def _sorties_by(operating_days: float, interval_days: float) -> int:
    """Sorties flown in `operating_days`; tolerance so a sortie at its own time counts."""
    return math.floor(operating_days / interval_days + 1e-9)


def _landing_interval_days(params: dict[str, Any]) -> float:
    return DAYS_PER_YEAR / params["landingsPerYear"]


def simulate_campaign(params: dict[str, Any], basis: dict[str, Any], flows: dict[str, Any]) -> dict[str, Any]:
    capacity = _capacity_kg(params, basis)
    # A lander that lands nothing deploys no plant: the ledger stays empty.
    deployable = capacity > 0
    leo_mass_per_landed_kg = launch_mass_per_mission_kg(params) / capacity if deployable else 0
    deployment_days = max(0, basis["nMissions"] - 1) * _landing_interval_days(params)
    # The fleet digs a buried reactor's hole and strips the first overburden while the plant is
    # commissioned; production waits for whichever finishes last.
    first_product_day = deployment_days + max(
        params["commissioningDays"], flows["initialStripDays"] + flows.get("reactorEarthworkDays", 0.0) + flows.get("sitePrepDays", 0.0)
    )
    operating_days = params["missionYears"] * DAYS_PER_YEAR
    campaign_end_day = first_product_day + operating_days
    delivered_kg_per_day = flows["productKgPerDay"] * params["plantAvailability"] if deployable else 0
    # Only product something uses saves launch mass.
    if not deployable:
        used_kg_per_day = 0
    elif flows["usedKgPerDay"] is None:
        used_kg_per_day = delivered_kg_per_day
    else:
        used_kg_per_day = flows["usedKgPerDay"]
    sortie_interval_days = None if flows["usedKgPerDay"] is None else flows["sortieIntervalDays"]
    resupply_kg_per_year = params["sparesFracPerYear"] * basis["totalInfraMassKg"] if deployable else 0
    # Feed is consumed with production, so downtime reduces it too.
    feed_kg_per_year = flows["importedFeedKgPerDay"] * params["plantAvailability"] * DAYS_PER_YEAR if deployable else 0

    if params["deploymentManifest"] == "shared":
        infra_leo_kg = leo_mass_per_landed_kg * basis["totalInfraMassKg"]
    else:
        infra_leo_kg = basis["nMissions"] * launch_mass_per_mission_kg(params)
    saved_per_day = params["gearRatio"] * used_kg_per_day
    resupply_leo_per_day = leo_mass_per_landed_kg * (resupply_kg_per_year + feed_kg_per_year) / DAYS_PER_YEAR

    cumulative_product_kg = delivered_kg_per_day * operating_days
    landed_mass_kg = basis["totalInfraMassKg"] + (resupply_kg_per_year + feed_kg_per_year) * params["missionYears"] if deployable else 0
    leo_mass_spent_kg = infra_leo_kg + resupply_leo_per_day * operating_days
    if sortie_interval_days is None:
        cumulative_used_kg = used_kg_per_day * operating_days
        leo_mass_saved_kg = saved_per_day * operating_days
        payback_days = (
            first_product_day + infra_leo_kg / (saved_per_day - resupply_leo_per_day) if saved_per_day > resupply_leo_per_day else None
        )
    else:
        # Saved launch mass arrives a sortie at a time, while spares accrue
        # daily, so payback falls on the first sortie that clears the spend.
        used_per_sortie_kg = used_kg_per_day * sortie_interval_days
        cumulative_used_kg = _sorties_by(operating_days, sortie_interval_days) * used_per_sortie_kg
        leo_mass_saved_kg = params["gearRatio"] * cumulative_used_kg
        net_per_sortie_kg = params["gearRatio"] * used_per_sortie_kg - resupply_leo_per_day * sortie_interval_days
        payback_days = (
            first_product_day + max(1, math.ceil(infra_leo_kg / net_per_sortie_kg - 1e-9)) * sortie_interval_days
            if net_per_sortie_kg > 0
            else None
        )

    warnings: list[dict[str, Any]] = []
    if not deployable:
        warnings.append(
            {
                "id": "lander-no-payload",
                "severity": "alarm",
                "module": "logistics",
                "message": "The lander delivers no payload at these inputs, so the plant cannot be landed and the campaign ledger is empty.",
                "value": basis["payloadPerMissionKg"],
                "limit": 0,
            }
        )

    return {
        "leoMassPerLandedKg": leo_mass_per_landed_kg,
        "deploymentDays": deployment_days,
        "firstProductDay": first_product_day,
        "campaignEndDay": campaign_end_day,
        "deliveredKgPerDay": delivered_kg_per_day,
        "usedKgPerDay": used_kg_per_day,
        "sortieIntervalDays": sortie_interval_days,
        "resupplyKgPerYear": resupply_kg_per_year,
        "feedKgPerYear": feed_kg_per_year,
        "cumulativeProductKg": cumulative_product_kg,
        "cumulativeUsedKg": cumulative_used_kg,
        "landedMassKg": landed_mass_kg,
        "leoMassSpentKg": leo_mass_spent_kg,
        "leoMassSavedKg": leo_mass_saved_kg,
        "netLeoMassKg": leo_mass_saved_kg - leo_mass_spent_kg,
        "returnRatio": leo_mass_saved_kg / leo_mass_spent_kg if leo_mass_spent_kg > 0 else 0,
        "paybackDays": payback_days,
        "paysBackInCampaign": payback_days is not None and payback_days <= campaign_end_day,
        "warnings": warnings,
    }


def _landers_by(params: dict[str, Any], basis: dict[str, Any], t_days: float) -> int:
    if t_days < 0 or basis["nMissions"] == 0:
        return 0
    return min(basis["nMissions"], math.floor(t_days / _landing_interval_days(params) + 1e-9) + 1)


def _ledger_at(
    params: dict[str, Any], result: dict[str, Any], t_days: float, landers: int, sortie_offset: int = 0
) -> dict[str, Any]:
    basis = result["logistics"]
    campaign = result["campaign"]
    capacity = _capacity_kg(params, basis)
    plant_landed_kg = min(basis["totalInfraMassKg"], landers * capacity) if capacity > 0 else 0
    operating_days = min(
        max(0, t_days - campaign["firstProductDay"]),
        campaign["campaignEndDay"] - campaign["firstProductDay"],
    )
    supplies_kg = (campaign["resupplyKgPerYear"] + campaign["feedKgPerYear"]) * operating_days / DAYS_PER_YEAR
    product_kg = campaign["deliveredKgPerDay"] * operating_days
    if campaign["sortieIntervalDays"] is None:
        used_kg = campaign["usedKgPerDay"] * operating_days
    else:
        used_kg = (_sorties_by(operating_days, campaign["sortieIntervalDays"]) + sortie_offset) * (
            campaign["usedKgPerDay"] * campaign["sortieIntervalDays"]
        )
    if params["deploymentManifest"] == "shared":
        plant_leo_kg = campaign["leoMassPerLandedKg"] * plant_landed_kg
    else:
        plant_leo_kg = landers * launch_mass_per_mission_kg(params)
    return {
        "tDays": t_days,
        "landers": landers,
        "landedMassKg": plant_landed_kg + supplies_kg,
        "productKg": product_kg,
        "usedKg": used_kg,
        # Grouped as simulate_campaign groups it, so the end point equals its total exactly.
        "leoMassSpentKg": plant_leo_kg
        + campaign["leoMassPerLandedKg"] * (campaign["resupplyKgPerYear"] + campaign["feedKgPerYear"]) / DAYS_PER_YEAR * operating_days,
        "leoMassSavedKg": params["gearRatio"] * used_kg,
    }


def campaign_at(params: dict[str, Any], result: dict[str, Any], t_days: float) -> dict[str, Any]:
    return _ledger_at(params, result, t_days, _landers_by(params, result["logistics"], t_days))


def campaign_timeline(params: dict[str, Any], result: dict[str, Any], step_days: float = 30) -> list[dict[str, Any]]:
    basis = result["logistics"]
    campaign = result["campaign"]
    points: list[dict[str, Any]] = []

    def add(t_days: float, event: str, landers: int | None = None) -> None:
        count = _landers_by(params, basis, t_days) if landers is None else landers
        points.append({**_ledger_at(params, result, t_days, count), "event": event})

    interval = _landing_interval_days(params)
    # A near-empty lander can need millions of landings: mark each one only
    # when there are few enough to draw, otherwise the first and the last.
    marked = range(basis["nMissions"]) if basis["nMissions"] <= MAX_LANDING_EVENTS else [0, basis["nMissions"] - 1]
    for i in marked:
        if i > 0:
            add(i * interval, f"before landing {i + 1}", i)
        add(i * interval, f"landing {i + 1}", i + 1)
    add(campaign["firstProductDay"], "production start")
    if campaign["sortieIntervalDays"] is not None:
        sortie_interval = campaign["sortieIntervalDays"]
        sorties = _sorties_by(campaign["campaignEndDay"] - campaign["firstProductDay"], sortie_interval)
        # Every sortie is marked, so the ledger draws its credit as a staircase.
        # Unlike landings the count is bounded: at most 52 a year for 20 years.
        for k in range(1, sorties + 1):
            t = campaign["firstProductDay"] + k * sortie_interval
            landers = _landers_by(params, basis, t)
            points.append({**_ledger_at(params, result, t, landers, -1), "event": f"before sortie {k}"})
            add(t, f"sortie {k}")
    if campaign["paysBackInCampaign"] and campaign["paybackDays"] is not None:
        add(campaign["paybackDays"], "payback")
    add(campaign["campaignEndDay"], "campaign end")

    event_days = [point["tDays"] for point in points]
    step = max(1, step_days, campaign["campaignEndDay"] / MAX_SAMPLES)
    k = 0
    while k * step < campaign["campaignEndDay"]:
        t = float(k * step)
        if not any(abs(day - t) < 1e-9 for day in event_days):
            add(t, "")
        k += 1
    return sorted(points, key=lambda point: point["tDays"])
