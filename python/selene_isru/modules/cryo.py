from __future__ import annotations

import math
from typing import Any

from ..constants import c


def _properties(stream: str, params: dict[str, Any]) -> dict[str, Any]:
    # Fluid properties are physical constants; conditioning energy per stream
    # is a design input (constants.json is the single source of both).
    values = {
        "lox": (c("rhoStore_LOX"), c("Tstore_LOX"), c("dHvap_LOX"), params["secCondLox"], True),
        "water-ice": (c("rhoStore_waterIce"), c("Tstore_waterIce"), c("dHsub_ice"), params["secCondWaterIce"], True),
        "liquid-water": (c("rhoStore_liquidWater"), c("Tstore_liquidWater"), 0, params["secCondLiquidWater"], False),
        "lh2": (c("rhoStore_LH2"), c("Tstore_LH2"), c("dHvap_LH2"), params["secCondLh2"], True),
        "lch4": (c("rhoStore_LCH4"), c("Tstore_LCH4"), c("dHvap_LCH4"), params["secCondLch4"], True),
        "co2-feed": (c("rhoStore_CO2"), c("Tstore_CO2"), c("dHsub_CO2"), params["secCondCo2"], True),
        "custom": (params["rhoCryo"], params["Ttank"], params["customLatentHeatJPerKg"], params["secLiquefaction"], True),
    }
    density, temperature, latent, conditioning, phase_loss = values[stream]
    return {"densityKgPerM3": density, "storageTemperatureK": temperature, "latentHeatJPerKg": latent, "conditioningSecKWhPerKg": conditioning, "phaseLossEnabled": phase_loss}


def _pending_inventory(params: dict[str, Any], demand: dict[str, Any], profile: dict[str, Any]) -> dict[str, Any]:
    properties = _properties(demand["stream"], params)
    base_inventory = params["reserveDays"] * demand["rateKgPerDay"]
    reserve_inventory = max(base_inventory, demand.get("minInventoryKg", 0))
    # kCryoMass sizes a store of reserveDays of output; a larger store scales with its inventory.
    storage_mass = (
        params["kCryoMass"] * reserve_inventory / params["reserveDays"]
        if reserve_inventory > base_inventory
        else params["kCryoMass"] * demand["rateKgPerDay"]
    )
    volume = reserve_inventory / properties["densityKgPerM3"]
    radius = (3 * volume / (4 * math.pi)) ** (1 / 3)
    area = 4 * math.pi * radius**2
    projected_area = math.pi * radius**2
    # A crater plant keeps its tanks beside its mine, in permanent shadow.
    shadowed = params["site"] == "polar" and params["polarLayout"] == "crater"
    illumination = 0 if shadowed else profile["averageIllumination"] if params["site"] != "equatorial" else 1
    surface_temperature = params["Tpsr"] if shadowed else profile["maximumSurfaceTemperatureK"]
    q_solar = params["alphaTank"] * c("ISOLAR") * projected_area * illumination
    q_albedo = params["alphaTank"] * c("ISOLAR") * c("albedoLunar") * params["Fview"] * area * illumination
    q_ir = params["epsTank"] * c("sigma") * surface_temperature**4 * params["Fview"] * area
    cold = properties["storageTemperatureK"]
    q_space = params["epsTank"] * c("sigma") * (cold**4 - c("Tspace") ** 4) * area * (1 - params["Fview"])
    q_environment = q_solar + q_albedo + q_ir - q_space
    equilibrium = (q_environment / (params["epsTank"] * c("sigma") * area)) ** 0.25 if q_environment > 0 else cold
    hot = max(equilibrium, cold)
    mean = (hot + cold) / 2
    calibrated_layer_density = params["Nlaydens"] / 10
    mli_flux = (
        params["C1mli"] * calibrated_layer_density ** params["rExp"] * mean * (hot - cold) / params["Nmli"]
        + params["C2mli"] * params["epsLayer"] * (hot**4.67 - cold**4.67) / params["Nmli"]
    )
    q_leak = max(0, mli_flux * area) + params["qStrutW"]
    conditioning_power = demand["rateKgPerDay"] / 86400 * properties["conditioningSecKWhPerKg"] * 3_600_000
    # Liquefaction hardware scales with the liquefied product rate; storage
    # buffers and feeds are not liquefied here.
    if demand["role"] != "product":
        liquefier_kg_per_kg_day = 0
    elif demand["stream"] == "lox":
        liquefier_kg_per_kg_day = params["kLiquefierLox"]
    elif demand["stream"] == "lh2":
        liquefier_kg_per_kg_day = params["kLiquefierLh2"]
    elif demand["stream"] == "lch4":
        liquefier_kg_per_kg_day = params["kLiquefierCh4"]
    else:
        liquefier_kg_per_kg_day = 0
    return {
        "id": demand["id"], "stream": demand["stream"], "role": demand["role"], "rateKgPerDay": demand["rateKgPerDay"],
        "reserveInventoryKg": reserve_inventory, "volumeM3": volume, "storageMassKg": storage_mass,
        "liquefierMassKg": liquefier_kg_per_kg_day * demand["rateKgPerDay"],
        "densityKgPerM3": properties["densityKgPerM3"], "storageTemperatureK": cold,
        "conditioningSecKWhPerKg": properties["conditioningSecKWhPerKg"], "conditioningPowerW": conditioning_power,
        "qLeakW": q_leak, "qRemovedW": 0, "qResidualW": q_leak, "unmitigatedLossKgPerDay": 0, "actualLossKgPerDay": 0,
        "latentHeatJPerKg": properties["latentHeatJPerKg"], "phaseLossEnabled": properties["phaseLossEnabled"], "areaM2": area,
        "mliFluxWPerM2": mli_flux, "hotSideTemperatureK": hot,
    }


def simulate_cryo(params: dict[str, Any], demands: list[dict[str, Any]], profile: dict[str, Any]) -> dict[str, Any]:
    active = [demand for demand in demands if demand["rateKgPerDay"] > 1e-12]
    fallback = {"id": "primary-product", "stream": "lox" if params["site"] != "polar" else "water-ice", "role": "product", "rateKgPerDay": params["targetKgPerDay"]}
    pending = [_pending_inventory(params, demand, profile) for demand in (active or [fallback])]
    total_leak = sum(item["qLeakW"] for item in pending)
    if params["cryoControlMode"] == "passive":
        removal_budget = 0
    elif params["cryoControlMode"] == "capacity-limited":
        removal_budget = min(total_leak, params["coolerCapacityW"])
    else:
        removal_budget = total_leak
    cryocooler_power = 0.0
    for item in pending:
        # A budget that covers the whole leak removes each store's leak exactly,
        # so no roundoff residual is left to boil off.
        if removal_budget >= total_leak:
            item["qRemovedW"] = item["qLeakW"]
        else:
            item["qRemovedW"] = removal_budget * item["qLeakW"] / total_leak if total_leak > 0 else 0
        item["qResidualW"] = max(0, item["qLeakW"] - item["qRemovedW"])
        loss_factor = 86400 / item["latentHeatJPerKg"] if item["phaseLossEnabled"] else 0
        item["unmitigatedLossKgPerDay"] = item["qLeakW"] * loss_factor
        item["actualLossKgPerDay"] = item["qResidualW"] * loss_factor
        if item["qRemovedW"] > 0 and item["hotSideTemperatureK"] > item["storageTemperatureK"]:
            cryocooler_power += item["qRemovedW"] * (item["hotSideTemperatureK"] - item["storageTemperatureK"]) / (params["eta2ndLaw"] * item["storageTemperatureK"])
    public_keys = ("id", "stream", "role", "rateKgPerDay", "reserveInventoryKg", "volumeM3", "storageMassKg", "liquefierMassKg", "densityKgPerM3", "storageTemperatureK", "conditioningSecKWhPerKg", "conditioningPowerW", "qLeakW", "qRemovedW", "qResidualW", "unmitigatedLossKgPerDay", "actualLossKgPerDay")
    inventories = [{key: item[key] for key in public_keys} for item in pending]
    primary = pending[0]
    q_removed = sum(item["qRemovedW"] for item in pending)
    q_residual = sum(item["qResidualW"] for item in pending)
    unmitigated_loss = sum(item["unmitigatedLossKgPerDay"] for item in pending)
    actual_loss = sum(item["actualLossKgPerDay"] for item in pending)
    cryo_mass = sum(item["storageMassKg"] + item["liquefierMassKg"] for item in pending)
    total_volume = sum(item["volumeM3"] for item in pending)
    total_conditioning_power = sum(item["conditioningPowerW"] for item in pending)
    total_area = sum(item["areaM2"] for item in pending)
    warnings: list[dict[str, Any]] = []
    if params["cryoControlMode"] == "capacity-limited" and q_residual > 1e-9:
        warnings.append({"id": "cryo-capacity-shortfall", "severity": "caution", "module": "storage", "message": "Shared cryocooler capacity is below the multi-inventory heat leak; residual phase loss remains.", "value": q_removed, "limit": total_leak})
    return {
        "stream": primary["stream"], "controlMode": params["cryoControlMode"], "densityKgPerM3": primary["densityKgPerM3"],
        "storageTemperatureK": primary["storageTemperatureK"], "latentHeatJPerKg": primary["latentHeatJPerKg"],
        "conditioningSecKWhPerKg": total_conditioning_power * 86400 / (params["targetKgPerDay"] * 3_600_000), "phaseLossEnabled": primary["phaseLossEnabled"],
        "qLeakW": total_leak, "qRemovedW": q_removed, "qResidualW": q_residual, "unmitigatedBoiloffKgPerDay": unmitigated_loss,
        "boiloffKgPerDay": actual_loss, "cryocoolerPowerW": cryocooler_power,
        "mliFlux_WPerM2": sum(item["mliFluxWPerM2"] * item["areaM2"] for item in pending) / total_area if total_area > 0 else 0,
        "cryoMassKg": cryo_mass, "totalReserveVolumeM3": total_volume, "totalConditioningPowerW": total_conditioning_power,
        "inventories": inventories, "warnings": warnings,
    }
