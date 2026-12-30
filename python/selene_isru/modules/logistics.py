from __future__ import annotations

import math
from typing import Any

from ..constants import c


def _full_lander_payload_kg(params: dict[str, Any]) -> float:
    return params["M0leo"] * math.exp(-params["dvTotal"] / (params["IspLander"] * c("g0"))) - params["MdryLander"] - params["MresidProp"]


def payload_per_mission_kg(params: dict[str, Any]) -> float:
    """Payload one landing delivers [kg]: a smaller cargo lander's when one is set, else the full lander's."""
    full = _full_lander_payload_kg(params)
    return params["landerPayloadKg"] if full > 0 and params["landerPayloadKg"] > 0 else full


def launch_mass_per_mission_kg(params: dict[str, Any]) -> float:
    """Launch mass one landing takes [kg in LEO]. A smaller lander lands the same share of it."""
    full = _full_lander_payload_kg(params)
    return params["M0leo"] * params["landerPayloadKg"] / full if full > 0 and params["landerPayloadKg"] > 0 else params["M0leo"]


def simulate_logistics(
    params: dict[str, Any],
    fleet_mass_kg: float,
    reactor_mass_kg: float,
    power_mass_kg: float,
    cryo_mass_kg: float,
    beneficiation_mass_kg: float,
    product_kg_per_day: float,
    pad_mass_kg: float = 0,
    ridge_plant: dict[str, float] | None = None,
    metal_shop_mass_kg: float = 0,
    road_mass_kg: float = 0,
) -> dict[str, Any]:
    payload = payload_per_mission_kg(params)
    total_infra_mass_kg = fleet_mass_kg + reactor_mass_kg + beneficiation_mass_kg + power_mass_kg + cryo_mass_kg + pad_mass_kg + road_mass_kg + metal_shop_mass_kg
    haul = [] if ridge_plant is None else [
        {"subsystem": "water tankers", "massKg": ridge_plant["tankerFleetKg"]},
        {"subsystem": "mine power supply", "massKg": ridge_plant["linkMassKg"]},
    ]
    total_infra_mass_kg += sum(row["massKg"] for row in haul)
    capacity = params["etaPack"] * payload
    n_missions = max(0, math.ceil(total_infra_mass_kg / capacity)) if capacity > 0 else 0
    # Measured against the product, not the target: in propellant mode and the
    # Sabatier loop the target is water processed.
    plant_mass_throughput_days = total_infra_mass_kg / product_kg_per_day if product_kg_per_day > 0 else 0
    annual_product_kg = product_kg_per_day * 365
    leverage_l = annual_product_kg * params["missionYears"] * params["gearRatio"] / total_infra_mass_kg if total_infra_mass_kg != 0 else 0
    manifest = [
        {"subsystem": "excavation fleet", "massKg": fleet_mass_kg},
        {"subsystem": "reactor/plant", "massKg": reactor_mass_kg},
        # Only an ilmenite plant sizes and concentrates its feed.
        *([{"subsystem": "beneficiation plant", "massKg": beneficiation_mass_kg}] if beneficiation_mass_kg > 0 else []),
        {"subsystem": "power system", "massKg": power_mass_kg},
        {"subsystem": "cryo block", "massKg": cryo_mass_kg},
        *([{"subsystem": "landing pad construction", "massKg": pad_mass_kg}] if pad_mass_kg > 0 else []),
        *([{"subsystem": "haul road machinery", "massKg": road_mass_kg}] if road_mass_kg > 0 else []),
        *([{"subsystem": "metal casting shop", "massKg": metal_shop_mass_kg}] if metal_shop_mass_kg > 0 else []),
        *haul,
    ]

    return {
        "payloadPerMissionKg": payload,
        "launchMassPerMissionKg": launch_mass_per_mission_kg(params),
        "productKgPerDay": product_kg_per_day,
        "totalInfraMassKg": total_infra_mass_kg,
        "nMissions": n_missions,
        "leverageL": leverage_l,
        "plantMassThroughputDays": plant_mass_throughput_days,
        "manifest": manifest,
    }
