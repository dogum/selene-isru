from __future__ import annotations

from typing import Any


def simulate_metal(params: dict[str, Any], made: list[dict[str, Any]]) -> dict[str, Any]:
    """Metal the plant makes and the site has a use for; mirrors `simulateMetal`.

    Only the yearly need is worked: it takes a casting shop sized to its rate, and each kilogram saves landing
    `fMetalSubstitution` kilograms of parts from Earth."""
    by_metal = [flow for flow in made if flow["kgPerDay"] > 0]
    made_kg_per_day = 0.0
    for flow in by_metal:
        made_kg_per_day += flow["kgPerDay"]
    used_kg_per_year = min(params["metalUsedKgPerYear"], made_kg_per_day * params["plantAvailability"] * 365)
    # The shop runs when the plant does.
    shop_kg_per_day = used_kg_per_year / 365 / params["plantAvailability"] if used_kg_per_year > 0 else 0
    return {
        "byMetal": by_metal,
        "madeKgPerDay": made_kg_per_day,
        "usedKgPerYear": used_kg_per_year,
        "landedSavedKgPerYear": used_kg_per_year * params["fMetalSubstitution"],
        "shopMassKg": params["kMetalShopMass"] * shop_kg_per_day,
    }
