from __future__ import annotations

import math
import sys
from collections.abc import Callable
from typing import Any

from .constants import PARAM_META, RIDGE_LIGHT
from .modules.campaign import simulate_campaign
from .modules.construction import simulate_construction
from .modules.cryo import simulate_cryo
from .modules.energy_ledger import energy_ledger
from .modules.depot import depot_load
from .modules.dose import simulate_dose
from .modules.electrolysis import metal_yield, simulate_electrolysis
from .modules.excavation import simulate_excavation
from .modules.ilmenite import reduces_ilmenite, simulate_ilmenite
from .modules.light import HOURS_IN_LUNAR_DAY, RIDGE_SPANS, mean_light, profile_spans, ridge_sun_from_earth_deg, walk_store
from .modules.logistics import simulate_logistics
from .modules.materials import material_ledger
from .modules.metal import simulate_metal
from .modules.power import night_store, simulate_power
from .modules.refuel import fuels_lander, lander_engine, makes_lander_fuel, simulate_refuel, sortie_propellant_kg
from .modules.sabatier import simulate_sabatier, simulate_water_electrolysis
from .modules.landing_pads import landing_pad_design, landing_pad_warnings
from .modules.ridge_plant import plant_on_ridge, simulate_ridge_plant, tanker_fleet, tanker_power_w
from .modules.site_prep import haul_road, simulate_site_prep
from .modules.site_profile import ground_temperatures, measured_ridge, resolve_polar_profile, sample_polar_profile
from .modules.soil import OXIDE_KEYS, feed_soil
from .modules.thermal import simulate_thermal
from .normalize import normalize_params

J_PER_KWH = 3_600_000
SECONDS_PER_DAY = 86_400
U64_MASK = (1 << 64) - 1
DOUBLE_UNIT = 9_007_199_254_740_992


def simulate(input_params: dict[str, Any] | None = None) -> dict[str, Any]:
    params, param_warnings = normalize_params(input_params)
    electrolysis = simulate_electrolysis(params)
    excavation = simulate_excavation(params, electrolysis["xO2Effective"])
    thermal = simulate_thermal(params)
    site_profile = resolve_polar_profile(params)
    # The equatorial plant runs MRE unless it reduces ilmenite with hydrogen.
    ilmenite = simulate_ilmenite(params, params["targetKgPerDay"]) if reduces_ilmenite(params) else None
    mre = params["site"] != "polar" and ilmenite is None
    sabatier = simulate_sabatier(params, params["targetKgPerDay"]) if params["site"] == "polar" and params["enableSabatier"] else None
    # Propellant mode splits all the water into O2 and H2 without the Sabatier
    # loop; with the loop on, its own electrolysis step does that job.
    propellant = (
        simulate_water_electrolysis(params, params["targetKgPerDay"])
        if params["site"] == "polar" and not params["enableSabatier"] and params["polarProduct"] == "propellant"
        else None
    )
    water_electrolysis = sabatier if sabatier is not None else propellant
    # A refuelling demand applies to plants that make propellant for its lander.
    makes_lander_propellant = fuels_lander(params)
    refuel_sortie = (
        sortie_propellant_kg(params)
        if params["refuelDemand"] == "lander" and makes_lander_propellant
        else None
    )

    production = _production_state(params, excavation["regolithPerKgProduct"], sabatier, propellant, ilmenite is not None)
    sells_to_depot = params["refuelDemand"] == "depot" and makes_lander_propellant
    load = depot_load(params) if sells_to_depot else refuel_sortie
    cryo = simulate_cryo(params, _storage_demands(params, production, load), site_profile["profile"])
    tankers = tanker_fleet(params, production["waterKgPerDay"]) if plant_on_ridge(params) else None
    energy_lines = _energy_line_items(
        params,
        excavation["secExcavation_JPerKg"],
        electrolysis,
        thermal["secSub_JPerKg"],
        thermal["heaterLoss_JPerKg"],
        cryo["conditioningSecKWhPerKg"],
        cryo["cryocoolerPowerW"],
        water_electrolysis,
        ilmenite,
        0 if tankers is None else tanker_power_w(tankers),
    )
    flows = [{"from": line["from"], "to": line["to"], "kWhPerKg": line["jPerKg"] / J_PER_KWH} for line in energy_lines]
    sec_total_j_per_kg = sum(line["jPerKg"] for line in energy_lines)
    sec_total_kwh_per_kg = sec_total_j_per_kg / J_PER_KWH
    # At the ridge the plant's power system also carries the outpost, which SEC leaves out.
    outpost_power_w = params["outpostLoadKw"] * 1000 if params["site"] == "ridge" else 0
    grid_power_w = params["targetKgPerDay"] / SECONDS_PER_DAY * sec_total_j_per_kg + outpost_power_w
    energy_accounting = energy_ledger(
        params, grid_power_w, energy_lines, excavation["mechPowerW"], electrolysis, cryo, water_electrolysis, ilmenite, outpost_power_w,
        None if tankers is None else tankers["thawW"],
    )
    # The mine's share: digging and heating the ice. The rest runs on the ridge.
    ridge_plant: dict[str, float] | None = None
    ridge_warnings: list[dict[str, Any]] = []
    if tankers is not None:
        mining = sum(line["jPerKg"] for line in energy_lines if line["from"] in ("mine", "sublimation"))
        ridge_plant, ridge_warnings = simulate_ridge_plant(
            params, tankers, grid_power_w, params["targetKgPerDay"] / SECONDS_PER_DAY * mining
        )
    power = simulate_power(
        params, grid_power_w, site_profile["profile"], None if ridge_plant is None else ridge_plant["busPowerW"]
    )
    # Before the first product, the fleet digs a buried reactor's hole or raises its berm, then strips the first
    # overburden. A mine with a reactor of its own needs that work whatever powers the ridge.
    reactor_earthwork_days = (
        (power["reactorEarthworkKg"] if power["architecture"] == "nuclear" else 0)
        + (0 if ridge_plant is None else ridge_plant["mineReactorEarthworkKg"])
    ) / excavation["groundworkKgPerDay"]
    # Propellant mode and the Sabatier loop add the water electrolyzer, and the
    # loop its reactor and gas handling, sized on the methane it makes.
    # Equatorial plants are the MRE reactor, or the ilmenite reactor and its
    # electrolyzer, whose beneficiation plant is listed apart.
    reactor_mass_kg = (
        (electrolysis["reactorMassKg"] if mre else 0)
        + (params["kElectrolyzerMass"] * params["targetKgPerDay"] if propellant is not None or sabatier is not None else 0)
        + (params["kSabatierMass"] * sabatier["ch4KgPerDay"] if sabatier is not None else 0)
        + (ilmenite["reactorMassKg"] + ilmenite["electrolyzerMassKg"] if ilmenite is not None else 0)
        + thermal["extractorMassKg"]
    )
    # The product each landed kilogram is measured against, before storage
    # losses and downtime: O2 at the equator, water at the pole, propellant
    # usable at the vehicle mixture ratio, or the Sabatier products.
    if propellant is not None:
        product_kg_per_day = production["propellantKgPerDay"]
    elif params["site"] != "polar":
        product_kg_per_day = production["o2KgPerDay"]
    elif params["enableSabatier"]:
        product_kg_per_day = production["o2KgPerDay"] + production["ch4KgPerDay"] + production["h2KgPerDay"]
    else:
        product_kg_per_day = production["waterKgPerDay"]
    made: list[dict[str, Any]] = []
    if ilmenite is not None:
        made = [{"metal": "Fe", "kgPerDay": ilmenite["ironKgPerDay"]}]
    elif mre:
        made = [
            {"metal": row["metal"], "kgPerDay": row["kgPerKg"] * production["regolithKgPerDay"]}
            for row in metal_yield(electrolysis["oxideYield"])
        ]
    metal = simulate_metal(params, made)
    shop_kg_per_day = metal["usedKgPerYear"] / 365 / params["plantAvailability"]
    pad = landing_pad_design(params)
    road = haul_road(params)
    logistics = simulate_logistics(
        params,
        excavation["fleetMassKg"] + math.floor(params["nPrepExcavators"]) * params["excavatorMassKg"],
        reactor_mass_kg,
        power["selectedPowerMassKg"],
        cryo["cryoMassKg"],
        0 if ilmenite is None else ilmenite["beneficiationMassKg"],
        product_kg_per_day,
        pad["massKg"],
        ridge_plant,
        metal["shopMassKg"],
        road["massKg"],
    )
    # What the plant delivers: O2 at the equator, water at the pole, propellant
    # usable at the vehicle mixture ratio, or the Sabatier products, whose
    # imported CO2 feed must be landed. Storage losses (passive or
    # capacity-limited control) are product never delivered, and feed lost in
    # storage must be landed again.
    # While water is being split it is the electrolyser's buffer, and while the
    # Sabatier loop runs CO2 is its process feed, whatever role a one-stream
    # storage what-if gives them; without the loop there is no feed. Water lost
    # from the buffer never reaches electrolysis, so the products and the
    # loop's CO2 draw scale down with it.
    def is_feed(inventory: dict[str, Any]) -> bool:
        return inventory["role"] == "feed" or (sabatier is not None and inventory["stream"] == "co2-feed")

    def is_water_buffer(inventory: dict[str, Any]) -> bool:
        return inventory["role"] == "buffer" or (water_electrolysis is not None and inventory["stream"] == "water-ice")

    def is_product(inventory: dict[str, Any]) -> bool:
        return (
            not is_feed(inventory)
            and not is_water_buffer(inventory)
            and inventory["role"] in ("product", "custom")
        )

    def storage_loss_kg_per_day(matches: Callable[[dict[str, Any]], bool]) -> float:
        total = 0.0
        for inventory in cryo["inventories"]:
            if matches(inventory):
                total += inventory["actualLossKgPerDay"]
        return total

    buffer_loss_kg_per_day = storage_loss_kg_per_day(is_water_buffer)
    loop_throughput = (
        max(0, 1 - buffer_loss_kg_per_day / production["waterKgPerDay"])
        if buffer_loss_kg_per_day > 0 and production["waterKgPerDay"] > 0
        else 1
    )
    # Oxygen, hydrogen, and methane that reach the vehicle. Only auto storage
    # keeps them in stores of their own; a one-stream what-if store holds the
    # whole product whatever its stream is called, so its loss takes each down
    # in proportion.
    def own_store(inventory: dict[str, Any]) -> bool:
        return params["storageStream"] == "auto" and inventory["stream"] in ("lox", "lh2", "lch4")

    other_product_loss_kg_per_day = storage_loss_kg_per_day(
        lambda inventory: is_product(inventory) and not own_store(inventory)
    )

    def own_store_loss_kg_per_day(stream: str) -> float:
        return storage_loss_kg_per_day(
            lambda inventory: is_product(inventory) and own_store(inventory) and inventory["stream"] == stream
        )

    stored_o2_kg_per_day = max(0, production["o2KgPerDay"] * loop_throughput - own_store_loss_kg_per_day("lox"))
    stored_h2_kg_per_day = max(0, production["h2KgPerDay"] * loop_throughput - own_store_loss_kg_per_day("lh2"))
    stored_ch4_kg_per_day = max(0, production["ch4KgPerDay"] * loop_throughput - own_store_loss_kg_per_day("lch4"))
    stored_kg_per_day = stored_o2_kg_per_day + stored_h2_kg_per_day + stored_ch4_kg_per_day
    kept_share = (
        max(0, 1 - other_product_loss_kg_per_day / stored_kg_per_day)
        if other_product_loss_kg_per_day > 0 and stored_kg_per_day > 0
        else 1
    )
    net_o2_kg_per_day = stored_o2_kg_per_day * kept_share
    net_h2_kg_per_day = stored_h2_kg_per_day * kept_share
    net_ch4_kg_per_day = stored_ch4_kg_per_day * kept_share
    net_product_kg_per_day = max(0, product_kg_per_day * loop_throughput - storage_loss_kg_per_day(is_product))
    # What the lander can take, and the product it cannot burn. A soil plant's oxygen is its whole product.
    made_fuel_kg_per_day = (
        0
        if not makes_lander_fuel(params)
        else net_ch4_kg_per_day
        if params["landerFuel"] == "methane"
        else net_h2_kg_per_day
    )
    lander_supply = (
        {"o2KgPerDay": net_product_kg_per_day, "fuelKgPerDay": 0, "otherKgPerDay": 0}
        if water_electrolysis is None
        else {
            "o2KgPerDay": net_o2_kg_per_day,
            "fuelKgPerDay": made_fuel_kg_per_day,
            "otherKgPerDay": net_h2_kg_per_day + net_ch4_kg_per_day - made_fuel_kg_per_day,
        }
    )
    # With a demand, each component is used against its own need and Earth
    # tops up the other, so all the oxygen and fuel made can be useful.
    refuel: dict[str, Any] | None = None
    refuel_warnings: list[dict[str, Any]] = []
    if refuel_sortie is not None:
        refuel, refuel_warnings = simulate_refuel(params, refuel_sortie, lander_supply)
    if sells_to_depot:
        # A depot takes what the tanker burns: both components in its ratio, or oxygen alone.
        campaign_product_kg_per_day = lander_supply["o2KgPerDay"]
        if makes_lander_fuel(params):
            campaign_product_kg_per_day = _usable_propellant_kg_per_day(
                lander_supply["o2KgPerDay"], lander_supply["fuelKgPerDay"], lander_engine(params)[1]
            )
    elif propellant is None:
        campaign_product_kg_per_day = net_product_kg_per_day
    elif refuel is not None:
        campaign_product_kg_per_day = net_o2_kg_per_day + net_h2_kg_per_day
    else:
        campaign_product_kg_per_day = _usable_propellant_kg_per_day(
            net_o2_kg_per_day, net_h2_kg_per_day, params["mixtureRatio"]
        )
    # Landing zones, berms, and habitat cover: before the first product, or on the capacity mining leaves.
    # Molten regolith leaves slag, which is cast; ilmenite reduction and ice extraction leave loose grains.
    # A plant on the ridge leaves its grains down at the mine.
    if ilmenite is not None:
        tailings = ilmenite["tailingsKgPerDay"] + ilmenite["spentSolidsKgPerDay"] - shop_kg_per_day
    else:
        tailings = production["regolithKgPerDay"] * (1 - params["chiIce"]) if params["site"] == "polar" and not plant_on_ridge(params) else 0
    site_prep = simulate_site_prep(
        params,
        excavation["groundworkKgPerDay"],
        excavation["soilMovedKgPerDay"],
        logistics["nMissions"],
        pad,
        road,
        tailings * params["plantAvailability"],
    )
    site_prep_warnings = site_prep.pop("warnings")
    campaign = simulate_campaign(
        params,
        logistics,
        {
            "productKgPerDay": campaign_product_kg_per_day,
            "importedFeedKgPerDay": production["co2ImportedKgPerDay"] * loop_throughput
            + storage_loss_kg_per_day(is_feed),
            "usedKgPerDay": None if refuel is None else refuel["usedKgPerDay"],
            "sortieIntervalDays": None if refuel is None else refuel["sortieIntervalDays"],
            "initialStripDays": excavation["initialStripDays"],
            "reactorEarthworkDays": reactor_earthwork_days,
            "sitePrepDays": (site_prep["days"] or 0.0) + site_prep["padDays"] + site_prep["roadDays"]
            if params["sitePrepTiming"] == "before"
            else 0.0,
            # One reactor feeds the whole plant, and one fleet digs for it; solar arrays and tanks come with their train.
            "sharedMassKg": excavation["fleetMassKg"]
            + math.floor(params["nPrepExcavators"]) * params["excavatorMassKg"]
            + pad["massKg"]
            + road["massKg"]
            + (0 if ridge_plant is None else ridge_plant["linkMassKg"])
            + (power["selectedPowerMassKg"] if power["architecture"] == "nuclear" else 0),
            "refuel": refuel,
            "metalLandedSavedKgPerYear": metal["landedSavedKgPerYear"],
            "landerSupply": lander_supply if makes_lander_propellant else None,
        },
    )
    campaign_warnings = campaign.pop("warnings")
    haul = campaign.pop("haul")
    depot = campaign.pop("depot")
    construction = simulate_construction(params, max(0, production["slagKgPerDay"] - shop_kg_per_day))
    materials = material_ledger(params, production, ilmenite, shop_kg_per_day)
    warnings = [
        *param_warnings,
        *site_profile["warnings"],
        *(electrolysis["warnings"] if mre else []),
        *cryo["warnings"],
        *power["warnings"],
        *ridge_warnings,
        *construction["warnings"],
        *site_prep_warnings,
        *landing_pad_warnings(params, pad, grid_power_w),
        *campaign_warnings,
        *refuel_warnings,
    ]
    if materials["maxAbsResidualKgPerDay"] > 1e-6:
        warnings.append({"id": "material-balance", "severity": "alarm", "module": "materials", "message": "A process-node material balance exceeds the conservation tolerance.", "value": materials["maxAbsResidualKgPerDay"], "limit": 1e-6})
    if energy_accounting["maxAbsResidualW"] > 1e-6:
        warnings.append({"id": "energy-balance", "severity": "alarm", "module": "energy", "message": "A process-node energy balance or grid allocation exceeds the conservation tolerance.", "value": energy_accounting["maxAbsResidualW"], "limit": 1e-6})
    if mre and params["oxideModel"]:
        soil = feed_soil(params)
        oxide_sum = sum(soil[key] for key in OXIDE_KEYS)
        if abs(oxide_sum - 1) > 0.05:
            warnings.append({"id": "oxide-composition-sum", "severity": "caution", "module": "electrolysis", "message": "Oxide fractions differ from unity by more than five percentage points; the model normalizes them.", "value": oxide_sum, "limit": 1})

    return {
        "site": params["site"],
        "production": production,
        "energy": {
            "secTotal_kWhPerKg": sec_total_kwh_per_kg,
            "flows": flows,
            "gridPowerW": grid_power_w,
            "outpostPowerW": outpost_power_w,
            "balances": energy_accounting["balances"],
            "maxAbsResidualW": energy_accounting["maxAbsResidualW"],
            "gridAllocationResidualW": energy_accounting["gridAllocationResidualW"],
        },
        "excavation": {
            "cuttingForceN": excavation["cuttingForceN"],
            "mechPowerW": excavation["mechPowerW"],
            "fleetMassKg": excavation["fleetMassKg"],
            "excavatorCount": excavation["excavatorCount"],
            "excavatorTripsPerDay": excavation["excavatorTripsPerDay"],
            "excavatorKgPerDay": excavation["excavatorKgPerDay"],
            "miningJPerKg": excavation["miningJPerKg"],
            "driveJPerKg": excavation["driveJPerKg"],
            "surfaceDriveW": excavation["surfaceDriveW"],
            "wheelDustReachM": excavation["wheelDustReachM"],
            "initialStripDays": excavation["initialStripDays"],
            "leanIceOutputFraction": excavation["leanIceOutputFraction"],
            "reactorEarthworkDays": reactor_earthwork_days,
            "soilMovedKgPerDay": excavation["soilMovedKgPerDay"],
            "overburdenKgPerDay": excavation["overburdenKgPerDay"],
        },
        "electrolysis": {
            "secElec_JPerKg": electrolysis["secElec_JPerKg"] if mre else 0,
            "secThermal_JPerKg": electrolysis["secThermal_JPerKg"] if mre else 0,
            "currentA": electrolysis["currentA"] if mre else 0,
            "reactorCount": electrolysis["reactorCount"] if mre else 0,
            "reactorKgPerDay": electrolysis["reactorKgPerDay"] if mre else 0,
            "shellLossW": electrolysis["shellLossW"] if mre else 0,
            "heatBalanceVoltageV": electrolysis["heatBalanceVoltageV"] if mre else 0,
            "cellVoltageV": electrolysis["cellVoltageV"] if mre else params["Vcell"],
            "jLimit_APerM2": electrolysis["jLimit_APerM2"],
            "jOperating_APerM2": params["jOperating"],
            "meltViscosityPaS": electrolysis["meltViscosityPaS"],
            "drainVelocityMPerS": electrolysis["drainVelocityMPerS"],
            "xO2Effective": electrolysis["xO2Effective"],
            "soil": electrolysis["soil"],
            "currentEfficiency": electrolysis["currentEfficiency"],
            "oxideYield": electrolysis["oxideYield"],
            "reversibleVoltageV": electrolysis["reversibleVoltageV"],
            "activationOverpotentialV": electrolysis["activationOverpotentialV"],
            "ohmicOverpotentialV": electrolysis["ohmicOverpotentialV"],
            "concentrationOverpotentialV": electrolysis["concentrationOverpotentialV"],
            "unallocatedVoltageV": electrolysis["unallocatedVoltageV"],
            "voltageMarginV": electrolysis["voltageMarginV"],
            "electrodeAreaM2": electrolysis["electrodeAreaM2"],
            "currentUtilization": electrolysis["currentUtilization"],
            "electricalInputW": electrolysis["electricalInputW"],
            "chemicalPowerW": electrolysis["chemicalPowerW"],
            "modeledLossPowerW": electrolysis["modeledLossPowerW"],
        },
        "thermal": thermal,
        "cryo": {
            "stream": cryo["stream"],
            "controlMode": cryo["controlMode"],
            "densityKgPerM3": cryo["densityKgPerM3"],
            "storageTemperatureK": cryo["storageTemperatureK"],
            "conditioningSecKWhPerKg": cryo["conditioningSecKWhPerKg"],
            "qLeakW": cryo["qLeakW"],
            "qRemovedW": cryo["qRemovedW"],
            "qResidualW": cryo["qResidualW"],
            "unmitigatedBoiloffKgPerDay": cryo["unmitigatedBoiloffKgPerDay"],
            "boiloffKgPerDay": cryo["boiloffKgPerDay"],
            "cryocoolerPowerW": cryo["cryocoolerPowerW"],
            "mliFlux_WPerM2": cryo["mliFlux_WPerM2"],
            "inventories": cryo["inventories"],
            "totalStorageMassKg": cryo["cryoMassKg"],
            "totalReserveVolumeM3": cryo["totalReserveVolumeM3"],
            "totalConditioningPowerW": cryo["totalConditioningPowerW"],
        },
        "power": {
            "architecture": power["architecture"],
            "solarMassKg": power["solarMassKg"],
            "nuclearMassKg": power["nuclearMassKg"],
            "solarArrayM2": power["solarArrayM2"],
            "arrayDustMgCm2": power["arrayDustMgCm2"],
            "arrayDustTransmittance": power["arrayDustTransmittance"],
            "radiatorM2": power["radiatorM2"],
            "radiatorMassKg": power["radiatorMassKg"],
            "radiatorEffectiveK": power["radiatorEffectiveK"],
            "shieldMassKg": power["shieldMassKg"],
            "cableMassKg": power["cableMassKg"],
            "cableLossW": power["cableLossW"],
            "converterLossW": power["converterLossW"],
            "converterRadiatorM2": power["converterRadiatorM2"],
            "converterRadiatorKg": power["converterRadiatorKg"],
            "terrainClearKm": power["terrainClearKm"],
            "radiatorHotK": power["radiatorHotK"],
            "converterOutputFraction": power["converterOutputFraction"],
            "cableVoltageV": power["cableVoltageV"],
            "cableRadiusToSkinDepth": power["cableRadiusToSkinDepth"],
            "reactorEarthworkKg": power["reactorEarthworkKg"],
            "stringFixedKg": power["stringFixedKg"],
            "reactorsInstalled": power["reactorsInstalled"],
            "reactorUnitKwe": power["reactorUnitKwe"],
            "outputWithReactorDown": power["outputWithReactorDown"],
            "stirlingUnits": power["stirlingUnits"],
            "horizonKm": power["horizonKm"],
            "fissionThermalW": power["fissionThermalW"],
            "nuclearSpecificKgPerKw": power["nuclearSpecificKgPerKw"],
            "pCritW": power["pCritW"],
            "pCritDynamicW": power["pCritDynamicW"],
            "solarSlopeKgPerKw": power["solarSlopeKgPerKw"],
            "craterCableKg": power["craterCableKg"],
            "craterCableLossW": power["craterCableLossW"],
            "craterCableV": power["craterCableV"],
            "beamHardwareKg": power["beamHardwareKg"],
            "beamReceiverM2": power["beamReceiverM2"],
            "beamLinks": power["beamLinks"],
            "beamedFloorPowerW": power["beamedFloorPowerW"],
            "beamDeliveryMarginW": power["beamDeliveryMarginW"],
            "solarDeliveredCapacityW": power["solarDeliveredCapacityW"],
            "solarArrayRatio": power["solarArrayRatio"],
            "solarStorageHours": power["solarStorageHours"],
            "solarStorageKg": power["solarStorageKg"],
            "siteDayHours": power["siteDayHours"],
            "siteNightHours": power["siteNightHours"],
            "siteProfile": power["siteProfile"],
        },
        "logistics": logistics,
        "campaign": campaign,
        "refuel": refuel,
        "metal": metal,
        "depot": depot,
        "haul": haul,
        "ilmenite": ilmenite,
        "materials": materials,
        "construction": construction,
        "ridgePlant": ridge_plant,
        "sitePrep": site_prep,
        "dose": simulate_dose(params),
        "warnings": warnings,
    }


def _usable_propellant_kg_per_day(o2_kg_per_day: float, fuel_kg_per_day: float, mixture_ratio: float) -> float:
    """Oxygen and fuel burnable at mixture ratio O/F; the scarcer side sets it."""
    return min(o2_kg_per_day, mixture_ratio * fuel_kg_per_day) + min(fuel_kg_per_day, o2_kg_per_day / mixture_ratio)


def _production_state(
    params: dict[str, Any],
    regolith_per_kg_product: float,
    sabatier: dict[str, float] | None,
    propellant: dict[str, float] | None,
    reduces_ilmenite: bool,
) -> dict[str, float]:
    regolith_kg_per_day = params["targetKgPerDay"] * regolith_per_kg_product
    if params["site"] != "polar":
        return {
            "targetKgPerDay": params["targetKgPerDay"],
            "regolithKgPerDay": regolith_kg_per_day,
            # Ilmenite reduction leaves granular tailings and spent solids, not
            # a castable melt.
            "slagKgPerDay": 0 if reduces_ilmenite else regolith_kg_per_day - params["targetKgPerDay"],
            "o2KgPerDay": params["targetKgPerDay"],
            "waterKgPerDay": 0,
            "grossH2KgPerDay": 0,
            "h2KgPerDay": 0,
            "co2ImportedKgPerDay": 0,
            "ch4KgPerDay": 0,
            "waterRecycleKgPerDay": 0,
            "propellantKgPerDay": 0,
            "excessO2KgPerDay": 0,
        }

    if propellant is not None:
        # Electrolysis gives O/F 7.94 by mass, richer than any vehicle mixture
        # ratio in range, so hydrogen sets the usable propellant and the rest of
        # the oxygen is surplus.
        oxidizer = min(propellant["o2KgPerDay"], params["mixtureRatio"] * propellant["grossH2KgPerDay"])
        return {
            "targetKgPerDay": params["targetKgPerDay"],
            "regolithKgPerDay": regolith_kg_per_day,
            "slagKgPerDay": 0,
            "o2KgPerDay": propellant["o2KgPerDay"],
            "waterKgPerDay": params["targetKgPerDay"],
            "grossH2KgPerDay": propellant["grossH2KgPerDay"],
            "h2KgPerDay": propellant["grossH2KgPerDay"],
            "co2ImportedKgPerDay": 0,
            "ch4KgPerDay": 0,
            "waterRecycleKgPerDay": 0,
            "propellantKgPerDay": _usable_propellant_kg_per_day(propellant["o2KgPerDay"], propellant["grossH2KgPerDay"], params["mixtureRatio"]),
            "excessO2KgPerDay": propellant["o2KgPerDay"] - oxidizer,
        }

    return {
        "targetKgPerDay": params["targetKgPerDay"],
        "regolithKgPerDay": regolith_kg_per_day,
        "slagKgPerDay": 0,
        "o2KgPerDay": 0 if sabatier is None else sabatier["o2KgPerDay"],
        "waterKgPerDay": params["targetKgPerDay"],
        "grossH2KgPerDay": 0 if sabatier is None else sabatier["grossH2KgPerDay"],
        "h2KgPerDay": 0 if sabatier is None else sabatier["h2UnreactedKgPerDay"],
        "co2ImportedKgPerDay": 0 if sabatier is None else sabatier["co2ImportedKgPerDay"],
        "ch4KgPerDay": 0 if sabatier is None else sabatier["ch4KgPerDay"],
        "waterRecycleKgPerDay": 0 if sabatier is None else sabatier["waterRecycleKgPerDay"],
        "propellantKgPerDay": 0,
        "excessO2KgPerDay": 0,
    }


def _storage_demands(
    params: dict[str, Any], production: dict[str, float], sortie: dict[str, float] | None
) -> list[dict[str, Any]]:
    """A refuelled lander or a depot tanker loads a whole flight at once, so the LOX and fuel
    stores must hold at least one sortie's oxidizer and fuel. A one-stream
    storage what-if holds the plant's whole product, whatever its stream: the
    sortie's oxygen, and its fuel too where the plant makes it."""
    demands = _base_storage_demands(params, production)
    if sortie is None:
        return demands
    if params["storageStream"] != "auto":
        product_load_kg = (
            sortie["oxidizerKg"] + sortie["fuelKg"] if makes_lander_fuel(params) else sortie["oxidizerKg"]
        )
        return [{**demand, "minInventoryKg": product_load_kg} for demand in demands]
    return [
        {**demand, "minInventoryKg": sortie["oxidizerKg"] if demand["stream"] == "lox" else sortie["fuelKg"]}
        if demand["role"] == "product" and demand["stream"] in ("lox", "lch4" if params["landerFuel"] == "methane" else "lh2")
        else demand
        for demand in demands
    ]


def _base_storage_demands(params: dict[str, Any], production: dict[str, float]) -> list[dict[str, Any]]:
    if params["storageStream"] != "auto":
        return [{"id": "selected-primary", "stream": params["storageStream"], "role": "custom" if params["storageStream"] == "custom" else "product", "rateKgPerDay": params["targetKgPerDay"]}]
    if params["site"] != "polar":
        return [{"id": "oxygen-product", "stream": "lox", "role": "product", "rateKgPerDay": production["o2KgPerDay"]}]
    if not params["enableSabatier"] and params["polarProduct"] == "propellant":
        return [
            {"id": "water-feed-buffer", "stream": "water-ice", "role": "buffer", "rateKgPerDay": production["waterKgPerDay"]},
            {"id": "oxygen-product", "stream": "lox", "role": "product", "rateKgPerDay": production["o2KgPerDay"]},
            {"id": "hydrogen-product", "stream": "lh2", "role": "product", "rateKgPerDay": production["h2KgPerDay"]},
        ]
    if not params["enableSabatier"]:
        return [{"id": "water-product", "stream": "water-ice", "role": "product", "rateKgPerDay": production["waterKgPerDay"]}]
    return [
        {"id": "water-feed-buffer", "stream": "water-ice", "role": "buffer", "rateKgPerDay": production["waterKgPerDay"]},
        {"id": "oxygen-product", "stream": "lox", "role": "product", "rateKgPerDay": production["o2KgPerDay"]},
        {"id": "hydrogen-product", "stream": "lh2", "role": "product", "rateKgPerDay": production["h2KgPerDay"]},
        {"id": "methane-product", "stream": "lch4", "role": "product", "rateKgPerDay": production["ch4KgPerDay"]},
        {"id": "carbon-dioxide-feed", "stream": "co2-feed", "role": "feed", "rateKgPerDay": production["co2ImportedKgPerDay"]},
    ]


def _energy_line_items(
    params: dict[str, Any],
    sec_excavation_j_per_kg: float,
    electrolysis: dict[str, Any],
    sec_sub_j_per_kg_value: float | None,
    heater_loss_j_per_kg: float | None,
    conditioning_sec_kwh_per_kg: float,
    cryocooler_power_w: float,
    water_electrolysis: dict[str, float] | None,
    ilmenite: dict[str, float] | None,
    tanker_w: float,
) -> list[dict[str, float | str]]:
    mdot_product_kg_per_s = params["targetKgPerDay"] / SECONDS_PER_DAY
    cryo_j_per_kg = conditioning_sec_kwh_per_kg * J_PER_KWH + (
        cryocooler_power_w / mdot_product_kg_per_s if mdot_product_kg_per_s > 0 else 0
    )

    if ilmenite is not None:
        return [
            {"from": "mine", "to": "beneficiation", "jPerKg": sec_excavation_j_per_kg},
            {"from": "beneficiation", "to": "reduction", "jPerKg": ilmenite["secBeneficiation_JPerKg"]},
            {"from": "reduction", "to": "electrolysis", "jPerKg": ilmenite["secSensible_JPerKg"] + ilmenite["secReaction_JPerKg"]},
            {"from": "reduction", "to": "parasitic", "jPerKg": ilmenite["secReactorLoss_JPerKg"]},
            {"from": "electrolysis", "to": "product", "jPerKg": ilmenite["secWaterElectrolysis_JPerKg"]},
            {"from": "cryo", "to": "product", "jPerKg": cryo_j_per_kg},
        ]

    if params["site"] != "polar":
        return [
            {"from": "mine", "to": "melt", "jPerKg": sec_excavation_j_per_kg},
            {"from": "melt", "to": "electrolysis", "jPerKg": electrolysis["secThermal_JPerKg"]},
            {"from": "electrolysis", "to": "product", "jPerKg": electrolysis["secElec_JPerKg"]},
            {"from": "electrolysis", "to": "parasitic", "jPerKg": electrolysis["secParasitic_JPerKg"]},
            {"from": "cryo", "to": "product", "jPerKg": cryo_j_per_kg},
        ]

    sublimation_j_per_kg = 0 if sec_sub_j_per_kg_value is None else sec_sub_j_per_kg_value
    lines = [
        {"from": "mine", "to": "sublimation", "jPerKg": sec_excavation_j_per_kg},
        {"from": "sublimation", "to": "product", "jPerKg": sublimation_j_per_kg},
        {
            "from": "sublimation",
            "to": "parasitic",
            "jPerKg": (heater_loss_j_per_kg or 0) + params["fDistill"] * sublimation_j_per_kg,
        },
        {"from": "cryo", "to": "product", "jPerKg": cryo_j_per_kg},
    ]

    if water_electrolysis is not None:
        lines.append(
            {
                "from": "electrolysis",
                "to": "product",
                "jPerKg": water_electrolysis["secWaterElectrolysis_JPerKg"],
            }
        )

    if tanker_w > 0:
        lines.append({"from": "tankers", "to": "product", "jPerKg": tanker_w / mdot_product_kg_per_s})

    return lines


def simulate_timeseries(
    input_params: dict[str, Any] | None = None,
    opts: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Sample lunar day/night cycles. Hours, W, kg, and kg/day match the TS API."""
    params, _ = normalize_params(input_params)
    result = simulate(params)
    options = {} if opts is None else opts
    cycles = max(1, int(options.get("cycles", 1)))
    samples_per_cycle = max(2, int(options.get("samplesPerCycle", 96)))
    t_day = result["power"]["siteDayHours"]
    t_night = result["power"]["siteNightHours"]
    profile = result["power"]["siteProfile"]
    # A named ridge plays the lunar day that holds its year's hardest spell.
    ridge = measured_ridge(params) if profile["mode"] == "record" else None
    spans = profile_spans(profile) if ridge is None else RIDGE_SPANS[ridge]
    month_start = 0 if ridge is None else RIDGE_LIGHT[ridge]["monthStartH"]
    cycle_hours = HOURS_IN_LUNAR_DAY if ridge is not None else profile["cycleHours"] if params["site"] != "equatorial" else t_day + t_night
    steps = cycles * samples_per_cycle
    dt_hours = cycle_hours / samples_per_cycle
    load_nominal_w = result["energy"]["gridPowerW"]
    p_array_w = result["power"]["solarDeliveredCapacityW"]
    reserve_soc = 1 - params["DoD"]
    round_trip = night_store(params)[0]
    net_production_nominal_kg_per_day = max(
        0,
        result["production"]["targetKgPerDay"] - result["cryo"]["boiloffKgPerDay"],
    )
    points: list[dict[str, Any]] = []
    delivered_wh = 0.0
    _, warmest, coldest = ground_temperatures(params)
    tank_fill_kg = 0.0
    storage_capacity_wh = max(1e-9, load_nominal_w * result["power"]["solarStorageHours"] / (params["DoD"] * params["etaDischarge"]))
    # A real record may still be refilling its store when the sampled stretch opens.
    battery_soc = 1.0
    if result["power"]["architecture"] == "solar" and profile["mode"] != "scalar":
        shortfall = walk_store(spans, result["power"]["solarArrayRatio"], round_trip, month_start)[3]
        battery_soc = max(reserve_soc, 1 - load_nominal_w * shortfall / params["etaDischarge"] / storage_capacity_wh)
    requested_wh = load_nominal_w * steps * dt_hours

    for step in range(steps + 1):
        t_hours = step * dt_hours
        in_cycle = t_hours % cycle_hours
        if ridge is not None:
            hour = month_start + in_cycle
            illumination = mean_light(spans, hour, hour + dt_hours)
            profile_point = {"hour": hour, "illumination": illumination, "receiverVisibility": 1, "surfaceTemperatureK": coldest + (warmest - coldest) * illumination}
        elif params["site"] != "equatorial":
            profile_point = sample_polar_profile(result["power"]["siteProfile"], in_cycle)
        else:
            profile_point = {"hour": in_cycle, "illumination": 1 if in_cycle < t_day else 0, "receiverVisibility": 1, "surfaceTemperatureK": warmest if in_cycle < t_day else coldest}
        daylight = profile_point["illumination"] > 0.05
        solar_output_w = 0.0
        load_w = load_nominal_w

        if result["power"]["architecture"] == "solar":
            solar_output_w = p_array_w * profile_point["illumination"] * profile_point["receiverVisibility"]
            if step < steps:
                net_w = solar_output_w - load_nominal_w
                if net_w >= 0:
                    battery_soc = min(1, battery_soc + net_w * dt_hours * round_trip / storage_capacity_wh)
                else:
                    available_wh = max(0, battery_soc - reserve_soc) * storage_capacity_wh
                    required_wh = -net_w * dt_hours / params["etaDischarge"]
                    if available_wh + 1e-9 >= required_wh:
                        battery_soc = max(reserve_soc, battery_soc - required_wh / storage_capacity_wh)
                    else:
                        battery_delivered_w = available_wh * params["etaDischarge"] / dt_hours
                        load_w = max(0, min(load_nominal_w, solar_output_w + battery_delivered_w))
                        battery_soc = reserve_soc
        else:
            solar_output_w = 0
            battery_soc = 1

        if step < steps:
            delivered_wh += load_w * dt_hours

        load_fraction = load_w / load_nominal_w if load_nominal_w > 0 else 1
        net_production_kg_per_day = net_production_nominal_kg_per_day * load_fraction
        points.append(
            {
                "tHours": t_hours,
                "daylight": daylight,
                "solarOutputW": solar_output_w,
                "loadW": load_w,
                "batterySoC": battery_soc,
                "tankFillKg": tank_fill_kg,
                "boiloffKgPerDay": result["cryo"]["boiloffKgPerDay"],
                "netProductionKgPerDay": net_production_kg_per_day,
                "illumination": profile_point["illumination"],
                "receiverVisibility": profile_point["receiverVisibility"],
                "surfaceTemperatureK": profile_point["surfaceTemperatureK"],
                "sunFromEarthDeg": None if ridge is None else ridge_sun_from_earth_deg(ridge, month_start + in_cycle),
            }
        )
        if step < steps:
            tank_fill_kg = max(0, tank_fill_kg + net_production_kg_per_day * dt_hours / 24)

    min_soc = min(point["batterySoC"] for point in points)
    tank_peak_kg = max(point["tankFillKg"] for point in points)
    duty_cycle = delivered_wh / requested_wh if load_nominal_w > 0 else 1
    curtailed_raw = max(0, 1 - duty_cycle)
    curtailed_fraction = 0 if curtailed_raw < 1e-12 else curtailed_raw

    return {
        "points": points,
        "summary": {
            "minSoC": min_soc,
            "dutyCycle": duty_cycle,
            "tankPeakKg": tank_peak_kg,
            "curtailedFraction": curtailed_fraction,
        },
    }


def sample_uncertainty(
    base: dict[str, Any],
    spec: list[dict[str, Any]],
    opts: dict[str, Any],
) -> dict[str, Any]:
    """Return deterministic splitmix64/Box-Muller percentile bands for headline KPIs."""
    n = max(1, int(opts["n"]))
    rng = SplitMix64(int(opts["seed"]))
    base_params, _ = normalize_params(base)
    samples: dict[str, list[float]] = {
        "plantMassThroughputDays": [],
        "secTotal": [],
        "nMissions": [],
        "leverageL": [],
    }

    for _ in range(n):
        params = dict(base_params)
        for item in spec:
            key = item["key"]
            base_value = base_params.get(key)
            if not isinstance(base_value, (int, float)) or isinstance(base_value, bool) or not math.isfinite(base_value):
                continue
            rel = item["rel"] if isinstance(item.get("rel"), (int, float)) and math.isfinite(item["rel"]) else 0
            params[key] = base_value * (1 + rel * rng.gaussian())

        result = simulate(params)
        samples["plantMassThroughputDays"].append(result["logistics"]["plantMassThroughputDays"])
        samples["secTotal"].append(result["energy"]["secTotal_kWhPerKg"])
        samples["nMissions"].append(result["logistics"]["nMissions"])
        samples["leverageL"].append(result["logistics"]["leverageL"])

    return {
        "plantMassThroughputDays": _summarize(samples["plantMassThroughputDays"]),
        "secTotal": _summarize(samples["secTotal"]),
        "nMissions": _summarize(samples["nMissions"]),
        "leverageL": _summarize(samples["leverageL"]),
    }


# Bisection stops once the bracket is this narrow relative to its top [1].
SIZING_REL_TOL = 1e-12
# A guard on the bisection; one grid step needs about 40 halvings.
SIZING_MAX_STEPS = 200
# Log-spaced sizes scanned across the target's bounds, about 13% apart.
SIZING_GRID_STEPS = 64


def size_to_demand(input_params: dict[str, Any]) -> dict[str, Any] | None:
    """Size the plant to its refuelling demand: the smallest target at which every
    component the plant makes meets the lander's demand for it (the first on a log grid,
    or at a peak between grid sizes, refined by bisection). Mirrors
    `sizeToDemand` in the TypeScript engine; None when no demand applies."""
    params, _ = normalize_params(input_params)

    def coverage(target_kg_per_day: float) -> dict[str, float] | None:
        refuel = simulate({**params, "targetKgPerDay": target_kg_per_day})["refuel"]
        if refuel is None:
            return None
        return {
            "oxygen": refuel["supplyO2KgPerDay"] / refuel["demandO2KgPerDay"] if refuel["demandO2KgPerDay"] > 0 else 0,
            params["landerFuel"]: refuel["supplyFuelKgPerDay"] / refuel["demandFuelKgPerDay"]
            if refuel["demandFuelKgPerDay"] > 0
            else 0,
        }

    min_target = PARAM_META["targetKgPerDay"]["min"]
    max_target = PARAM_META["targetKgPerDay"]["max"]
    low_cover = coverage(min_target)
    if low_cover is None:
        return None
    # The components the plant makes, from its mode: always oxygen, and the fuel where it makes the
    # lander's. Not from what is delivered: a store that boils off all its hydrogen still owes it.
    made = ["oxygen", params["landerFuel"]] if makes_lander_fuel(params) else ["oxygen"]

    def limiting(cover: dict[str, float]) -> str:
        last = made[0]
        for component in made[1:]:
            if cover[component] < cover[last]:
                last = component
        return last

    def covered(cover: dict[str, float] | None) -> float:
        assert cover is not None
        return cover[limiting(cover)]

    if covered(low_cover) >= 1:
        return {"targetKgPerDay": min_target, "limitedBy": limiting(low_cover), "bound": "min"}

    # Log-spaced sizes across the bounds, evaluated as the scan reaches them.
    sizes = [
        min_target
        if index == 0
        else max_target
        if index == SIZING_GRID_STEPS
        else min_target * (max_target / min_target) ** (index / SIZING_GRID_STEPS)
        for index in range(SIZING_GRID_STEPS + 1)
    ]
    covers = [covered(low_cover)]

    def cover_at(index: int) -> float:
        while len(covers) <= index:
            covers.append(covered(coverage(sizes[len(covers)])))
        return covers[index]

    def covered_at(size: float) -> float:
        return covered(coverage(size))

    def bisect(short: float, meets: float) -> dict[str, Any]:
        low, high = short, meets
        step = 0
        while step < SIZING_MAX_STEPS and high - low > high * SIZING_REL_TOL:
            middle = (low + high) / 2
            if covered_at(middle) >= 1:
                high = middle
            else:
                low = middle
            step += 1
        # The low end is short by under a part in 1e12, so float noise never shows as surplus.
        low_end = coverage(low)
        assert low_end is not None
        return {"targetKgPerDay": low, "limitedBy": limiting(low_end), "bound": "within"}

    # The size that comes closest, in case none meets the demand; ties go to the larger.
    best = {"size": min_target, "cover": covers[0]}

    def consider(size: float, cover: float) -> None:
        if cover >= best["cover"]:
            best["size"] = size
            best["cover"] = cover

    for index in range(SIZING_GRID_STEPS + 1):
        cover = cover_at(index)
        consider(sizes[index], cover)
        if cover >= 1:
            return bisect(sizes[index - 1], sizes[index])
        # A rise that turns over between grid sizes can peak above 1 unseen (a capacity-limited cooler).
        left = covers[index - 1] if index > 0 else -math.inf
        right = cover_at(index + 1) if index < SIZING_GRID_STEPS else -math.inf
        if cover > 0 and cover > left and cover >= right:
            start = sizes[max(0, index - 1)]
            peak_size, peak_cover = _golden_peak(covered_at, start, sizes[min(SIZING_GRID_STEPS, index + 1)])
            consider(peak_size, peak_cover)
            if peak_cover >= 1:
                return bisect(start, peak_size)
    return {"targetKgPerDay": best["size"], "limitedBy": limiting(coverage(best["size"])), "bound": "unmet"}


# Golden-section steps; two grid steps narrow to under a part in 1e12.
GOLDEN_STEPS = 60
GOLDEN_RATIO = (math.sqrt(5) - 1) / 2


def _golden_peak(value: Callable[[float], float], start: float, stop: float) -> tuple[float, float]:
    """The highest value of a single-peaked function between two sizes, by golden-section search."""
    a, b = start, stop
    c = b - GOLDEN_RATIO * (b - a)
    d = a + GOLDEN_RATIO * (b - a)
    value_c = value(c)
    value_d = value(d)
    for _ in range(GOLDEN_STEPS):
        if value_c >= value_d:
            b = d
            d = c
            value_d = value_c
            c = b - GOLDEN_RATIO * (b - a)
            value_c = value(c)
        else:
            a = c
            c = d
            value_c = value_d
            d = a + GOLDEN_RATIO * (b - a)
            value_d = value(d)
    return (c, value_c) if value_c >= value_d else (d, value_d)


class SplitMix64:
    def __init__(self, seed: int) -> None:
        self.state = seed & U64_MASK

    def next_double(self) -> float:
        bits = self.next_u64() >> 11
        return bits / DOUBLE_UNIT

    def gaussian(self) -> float:
        u1 = max(self.next_double(), sys.float_info.min)
        u2 = self.next_double()
        return math.sqrt(-2 * math.log(u1)) * math.cos(2 * math.pi * u2)

    def next_u64(self) -> int:
        self.state = (self.state + 0x9E3779B97F4A7C15) & U64_MASK
        z = self.state
        z = ((z ^ (z >> 30)) * 0xBF58476D1CE4E5B9) & U64_MASK
        z = ((z ^ (z >> 27)) * 0x94D049BB133111EB) & U64_MASK
        return (z ^ (z >> 31)) & U64_MASK


def _summarize(values: list[float]) -> dict[str, float]:
    sorted_values = sorted(values)
    total = sum(values)
    return {
        "p10": _percentile(sorted_values, 0.1),
        "p50": _percentile(sorted_values, 0.5),
        "p90": _percentile(sorted_values, 0.9),
        "mean": total / len(values),
    }


def _percentile(sorted_values: list[float], p: float) -> float:
    if len(sorted_values) == 1:
        return sorted_values[0]
    rank = (len(sorted_values) - 1) * p
    lower = math.floor(rank)
    upper = math.ceil(rank)
    lower_value = sorted_values[lower]
    upper_value = sorted_values[upper]
    return lower_value + (upper_value - lower_value) * (rank - lower)
