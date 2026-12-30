from __future__ import annotations

import math
from typing import Any

from .depot import depot_flight
from .haul import haul_terms, hauled_by, plan_haul
from .logistics import launch_mass_per_mission_kg
from .trains import day_at_output, output_days_by, plan_trains

DAYS_PER_YEAR = 365
# Landings marked one by one; beyond this the grid samples show the staircase.
MAX_LANDING_EVENTS = 100
# Sorties marked one by one: weekly for 20 years, with room for a ramp before them.
MAX_SORTIE_EVENTS = 1200
# Regular samples per timeline, whatever step was asked for.
MAX_SAMPLES = 2000


def _capacity_kg(params: dict[str, Any], basis: dict[str, Any]) -> float:
    return params["etaPack"] * basis["payloadPerMissionKg"]


def _sorties_by(operating_days: float, interval_days: float) -> int:
    """Sorties flown in `operating_days`; tolerance so a sortie at its own time counts."""
    return math.floor(operating_days / interval_days + 1e-9)


def _landing_interval_days(params: dict[str, Any]) -> float:
    return DAYS_PER_YEAR / params["landingsPerYear"]


def _used_by_sortie(
    sorties: int, interval_days: float, start_days: list[float], used_kg_per_day: float, demand: dict[str, Any] | None
) -> float:
    """Product the first `sorties` sorties burned; those short of a component come first and take all that was made of it."""
    first = start_days[0]
    ramp_days = start_days[-1] - first
    # A plant that cannot be landed uses nothing, whatever the demand was offered.
    if ramp_days <= 0 or demand is None or used_kg_per_day <= 0:
        return sorties * (used_kg_per_day * interval_days)

    def output_by(sortie: int) -> float:
        return output_days_by(start_days, first + sortie * interval_days)

    def component(supply: float, need: float) -> float:
        if supply <= need:
            return supply * output_by(sorties)
        short = 0
        met = math.ceil(ramp_days / interval_days) + 1
        while met - short > 1:
            middle = (short + met) // 2
            if supply * (output_by(middle) - output_by(middle - 1)) < need * interval_days:
                short = middle
            else:
                met = middle
        return supply * output_by(min(sorties, short)) + need * interval_days * max(0, sorties - short)

    return component(demand["supplyO2KgPerDay"], demand["demandO2KgPerDay"]) + component(
        demand["supplyFuelKgPerDay"], demand["demandFuelKgPerDay"]
    )


def _supplies_leo_kg(expendable_per_day: float, saved_per_day: float, from_days: float, output_days: float) -> float:
    """Launch mass of the spares and feed landed in the first `output_days`, hauled for less from `from_days` on."""
    return expendable_per_day * output_days - saved_per_day * max(0, output_days - from_days)


def simulate_campaign(params: dict[str, Any], basis: dict[str, Any], flows: dict[str, Any]) -> dict[str, Any]:
    capacity = _capacity_kg(params, basis)
    # A lander that lands nothing deploys no plant: the ledger stays empty.
    deployable = capacity > 0
    leo_mass_per_landed_kg = launch_mass_per_mission_kg(params) / capacity if deployable else 0
    # The fleet digs a buried reactor's hole and strips the first overburden while the plant is
    # commissioned; production waits for whichever finishes last.
    shared_mass_kg = min(basis["totalInfraMassKg"], flows["sharedMassKg"])
    plan = plan_trains(
        params,
        basis["totalInfraMassKg"],
        shared_mass_kg,
        capacity,
        basis["nMissions"],
        flows.get("reactorEarthworkDays", 0.0) + flows.get("sitePrepDays", 0.0),
        flows["initialStripDays"],
    )
    start_days = plan["startDays"]
    deployment_days = plan["lastLandingDay"]
    first_product_day = start_days[0]
    full_production_day = start_days[-1]
    # The plant's life is counted from when all of it could run, so trains only add output before that.
    mission_days = params["missionYears"] * DAYS_PER_YEAR
    campaign_end_day = plan["undividedStartDay"] + mission_days
    # Days of full output over the campaign.
    operating_days = mission_days if len(start_days) == 1 else output_days_by(start_days, campaign_end_day)
    delivered_kg_per_day = flows["productKgPerDay"] * params["plantAvailability"] if deployable else 0
    sortie_interval_days = None if flows["usedKgPerDay"] is None else flows["sortieIntervalDays"]
    # A refuelled delivery lander needs a plant that makes its propellant.
    haul_possible = params["deliveryLander"] == "refuelled" and flows["landerSupply"] is not None and delivered_kg_per_day > 0
    terms = haul_terms(params) if haul_possible else None
    # A demand's lander is already at the plant; otherwise one is sent, and needs spares of its own.
    demand = flows["refuel"]
    # Tankers that sell the product in orbit replace the gear ratio with what they leave there.
    sells_to_depot = params["refuelDemand"] == "depot" and flows["landerSupply"] is not None
    flight = depot_flight(params) if sells_to_depot and delivered_kg_per_day > 0 else None
    credit = params["gearRatio"] if not sells_to_depot else 0 if flight is None else flight["leoSavedPerProductKg"]

    def tankers_for(flights_per_year: float) -> int:
        return math.ceil(flights_per_year / params["depotFlightsPerTanker"] - 1e-9)

    sales_tankers = 0 if flight is None else tankers_for(delivered_kg_per_day * DAYS_PER_YEAR / flight["productPerFlightKg"])
    # No lander is at the plant yet, so hauling has to send one.
    sends_lander = demand is None and flight is None
    plant_spares_kg_per_year = params["sparesFracPerYear"] * basis["totalInfraMassKg"] if deployable else 0

    def resupply_with(count: int) -> float:
        return (
            plant_spares_kg_per_year
            + (params["sparesFracPerYear"] * params["MdryReusable"] if terms is not None and sends_lander else 0)
            + (0 if flight is None else params["sparesFracPerYear"] * count * flight["tankerDryKg"])
        )

    # Feed is consumed with production, so downtime reduces it too.
    feed_kg_per_year = flows["importedFeedKgPerDay"] * params["plantAvailability"] * DAYS_PER_YEAR if deployable else 0

    def supplies_with(count: int) -> float:
        return (resupply_with(count) + feed_kg_per_year) / DAYS_PER_YEAR

    tankers = sales_tankers
    plan_haulage = None
    haul_saving = product_per_cargo_kg = plant_hauled_kg = supplies_hauled_kg_per_day = lander_leo_kg = 0.0
    if terms is not None:
        product_per_cargo_kg = terms["o2PerKg"] + terms["fuelPerKg"]
        if demand is None:
            supply = flows["landerSupply"]
            streams = [(supply["o2KgPerDay"] * params["plantAvailability"], 0.0, terms["o2PerKg"])]
            if terms["fuelPerKg"] > 0:
                streams.append((supply["fuelKgPerDay"] * params["plantAvailability"], 0.0, terms["fuelPerKg"]))
        else:
            streams = [(demand["supplyO2KgPerDay"], demand["demandO2KgPerDay"], terms["o2PerKg"])]
            if terms["fuelPerKg"] > 0:
                streams.append((demand["supplyFuelKgPerDay"], demand["demandFuelKgPerDay"], terms["fuelPerKg"]))

        def load_kg(index: int) -> float:
            # A dedicated landing is charged whole, so the refuelled lander replaces a whole one.
            return min(capacity, basis["totalInfraMassKg"] - index * capacity) if params["deploymentManifest"] == "shared" else capacity

        def haul_with(count: int) -> dict[str, Any]:
            interval = None if demand is None else sortie_interval_days
            return plan_haul(streams, interval, start_days, basis["nMissions"], _landing_interval_days(params), load_kg, supplies_with(count))

        plan_haulage = haul_with(tankers)
        # Hauled cargo takes flights too, more of them than the sales it displaces, and each tanker added needs spares of
        # its own. The fleet covers the busiest stretch between plant landings; it only grows, and output bounds it.
        while flight is not None:
            landing_kg = max([0, *plan_haulage["landingKg"]])
            busiest = landing_kg / _landing_interval_days(params) + plan_haulage["supplyShare"] * supplies_with(tankers)
            sold_kg_per_day = max(0, delivered_kg_per_day - busiest * product_per_cargo_kg)
            needed = tankers_for((busiest / terms["netCargoKg"] + sold_kg_per_day / flight["productPerFlightKg"]) * DAYS_PER_YEAR)
            if needed <= tankers:
                break
            tankers = needed
            plan_haulage = haul_with(tankers)
        haul_saving = leo_mass_per_landed_kg - terms["leoPerLandedKg"]
        plant_hauled_kg = hauled_by(plan_haulage, basis["nMissions"])
        supplies_hauled_kg_per_day = plan_haulage["supplyShare"] * supplies_with(tankers)
        if sends_lander and plant_hauled_kg + supplies_hauled_kg_per_day > 0:
            lander_leo_kg = terms["landerLeoKg"]
    tankers_leo_kg = 0 if flight is None else tankers * flight["tankerLeoKg"]
    resupply_kg_per_year = resupply_with(tankers)
    # Only product something uses saves launch mass; without a demand, hauling takes its propellant from the credited product.
    if not deployable or (sells_to_depot and flight is None):
        used_kg_per_day = 0
    elif flows["usedKgPerDay"] is not None:
        used_kg_per_day = flows["usedKgPerDay"]
    else:
        # Spares that take one component whole can still leave some of the other; a remainder the size of rounding is none.
        left_kg_per_day = delivered_kg_per_day - supplies_hauled_kg_per_day * product_per_cargo_kg
        used_kg_per_day = left_kg_per_day if left_kg_per_day > 1e-9 * delivered_kg_per_day else 0

    if params["deploymentManifest"] == "shared":
        plant_leo_kg = leo_mass_per_landed_kg * basis["totalInfraMassKg"]
    else:
        plant_leo_kg = basis["nMissions"] * launch_mass_per_mission_kg(params)
    infra_leo_kg = (
        plant_leo_kg if plan_haulage is None else plant_leo_kg - haul_saving * plant_hauled_kg + lander_leo_kg
    ) + tankers_leo_kg
    saved_per_day = credit * used_kg_per_day
    # Metal replaces landed parts, worth what landing the next kilogram costs.
    metal_leo_per_day = 0
    if deployable and flows["metalLandedSavedKgPerYear"] != 0:
        hauled = plan_haulage is not None and plan_haulage["supplyShare"] >= 1
        per_landed = terms["leoPerLandedKg"] if hauled else leo_mass_per_landed_kg
        metal_leo_per_day = per_landed * flows["metalLandedSavedKgPerYear"] / DAYS_PER_YEAR
    expendable_leo_per_day = leo_mass_per_landed_kg * (resupply_kg_per_year + feed_kg_per_year) / DAYS_PER_YEAR
    # At full output, once the refuelled lander brings its share.
    resupply_leo_per_day = (
        expendable_leo_per_day if plan_haulage is None else expendable_leo_per_day - haul_saving * supplies_hauled_kg_per_day
    )

    def resupply_leo_by(output_days: float) -> float:
        if plan_haulage is None:
            return expendable_leo_per_day * output_days
        saved = haul_saving * supplies_hauled_kg_per_day
        return _supplies_leo_kg(expendable_leo_per_day, saved, plan_haulage["supplyFromOutputDays"], output_days)

    cumulative_product_kg = delivered_kg_per_day * operating_days
    operating_years = params["missionYears"] if len(start_days) == 1 else operating_days / DAYS_PER_YEAR
    landed_mass_kg = basis["totalInfraMassKg"] + (resupply_kg_per_year + feed_kg_per_year) * operating_years if deployable else 0
    leo_mass_spent_kg = infra_leo_kg + resupply_leo_by(operating_days)
    if sortie_interval_days is None:
        # Every plant landing comes before payback can, so what hauling them burned is simply owed.
        burned_kg = product_per_cargo_kg * plant_hauled_kg
        owed_kg = infra_leo_kg if plan_haulage is None else infra_leo_kg + credit * burned_kg
        cumulative_used_kg = used_kg_per_day * operating_days - (0 if plan_haulage is None else burned_kg)
        product_saved_kg = saved_per_day * operating_days if plan_haulage is None else credit * cumulative_used_kg
        leo_mass_saved_kg = product_saved_kg + metal_leo_per_day * operating_days
        # Trains can earn before the last lander is paid for, but payback is on the whole plant.
        payback_days = (
            max(deployment_days, day_at_output(start_days, owed_kg / (saved_per_day + metal_leo_per_day - resupply_leo_per_day)))
            if saved_per_day + metal_leo_per_day > resupply_leo_per_day
            else None
        )
    else:
        # Saved launch mass arrives a sortie at a time, while spares accrue
        # and metal accrue daily, so payback falls on the first sortie that clears
        # the spend, unless metal gets there first.
        used_per_sortie_kg = used_kg_per_day * sortie_interval_days

        def used_by(sorties: int) -> float:
            return _used_by_sortie(sorties, sortie_interval_days, start_days, used_kg_per_day, flows["refuel"])

        cumulative_used_kg = used_by(_sorties_by(campaign_end_day - first_product_day, sortie_interval_days)) if deployable else 0
        leo_mass_saved_kg = credit * cumulative_used_kg + (metal_leo_per_day * operating_days if deployable else 0)
        net_per_sortie_kg = credit * used_per_sortie_kg - (resupply_leo_per_day - metal_leo_per_day) * sortie_interval_days

        def net_by(sorties: int) -> float:
            output_days = output_days_by(start_days, first_product_day + sorties * sortie_interval_days)
            return credit * used_by(sorties) + metal_leo_per_day * output_days - resupply_leo_by(output_days)

        ramp_days = full_production_day - first_product_day
        steady_from = math.ceil(ramp_days / sortie_interval_days) if ramp_days > 0 and deployable else 0
        landed = max(1, math.ceil((deployment_days - first_product_day) / sortie_interval_days - 1e-9))
        # A few trains can fill the sorties while spares are still small, so within the ramp the ledger may rise and then fall.
        peak = steady_from
        if steady_from > 0 and net_by(steady_from) <= net_by(steady_from - 1):
            rising = 0
            while peak - rising > 1:
                middle = (rising + peak) // 2
                if net_by(middle) > net_by(middle - 1):
                    rising = middle
                else:
                    peak = middle
            peak = rising
        paying: int | None = None
        if landed <= peak and net_by(peak) >= infra_leo_kg:
            short = landed - 1
            paying = peak
            while paying - short > 1:
                middle = (short + paying) // 2
                if net_by(middle) < infra_leo_kg:
                    short = middle
                else:
                    paying = middle
        elif steady_from > 0 and net_by(landed) >= infra_leo_kg:
            paying = landed
        elif net_per_sortie_kg > 0:
            # Past the ramp every sortie earns the same.
            earned_kg = net_by(steady_from) if steady_from > 0 else 0
            paying = max(landed, steady_from + max(1, math.ceil((infra_leo_kg - earned_kg) / net_per_sortie_kg - 1e-9)))
        payback_days = None if paying is None else first_product_day + paying * sortie_interval_days
        if paying is not None and payback_days is not None and metal_leo_per_day > resupply_leo_per_day:
            # Metal that outearns the spares lifts the ledger between sorties too, so it can clear the spend before that one.
            owed_kg = infra_leo_kg - credit * used_by(paying - 1)
            hauled_from = 0 if plan_haulage is None else plan_haulage["supplyFromOutputDays"]
            output_days = (
                owed_kg / (metal_leo_per_day - expendable_leo_per_day) if metal_leo_per_day > expendable_leo_per_day else math.inf
            )
            if plan_haulage is not None and output_days > hauled_from:
                brought_down_kg = haul_saving * supplies_hauled_kg_per_day * hauled_from
                output_days = (owed_kg + brought_down_kg) / (metal_leo_per_day - resupply_leo_per_day)
            since = max(deployment_days, first_product_day + (paying - 1) * sortie_interval_days)
            payback_days = min(payback_days, max(since, day_at_output(start_days, max(0, output_days))))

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

    if haul_possible and terms is None:
        warnings.append(
            {
                "id": "delivery-lander-no-gain",
                "severity": "caution",
                "module": "logistics",
                "message": "A refuelled delivery lander would land no cargo beyond its own fuel, or save no launch mass, so cargo keeps landing the old way.",
                "value": params["McargoDown"],
                "limit": 0,
            }
        )
    elif terms is not None and demand is None and terms["propellantPerFlightKg"] > params["MtankReusable"]:
        warnings.append(
            {
                "id": "refuel-tank-exceeded",
                "severity": "caution",
                "module": "refuel",
                "message": "A delivery flight needs more propellant than the reusable lander's tanks hold; the ledger assumes the load fits.",
                "value": terms["propellantPerFlightKg"],
                "limit": params["MtankReusable"],
            }
        )

    if sells_to_depot and delivered_kg_per_day > 0:
        if flight is None:
            warnings.append(
                {
                    "id": "depot-no-gain",
                    "severity": "caution",
                    "module": "logistics",
                    "message": "A tanker would take more from the depot than it leaves there, so nothing is sold in orbit.",
                    "value": params["depotLoadKg"],
                    "limit": 0,
                }
            )
        elif flight["propellantPerFlightKg"] > params["MtankReusable"]:
            warnings.append(
                {
                    "id": "refuel-tank-exceeded",
                    "severity": "caution",
                    "module": "refuel",
                    "message": "A depot flight needs more propellant than the reusable lander's tanks hold; the ledger assumes the load fits.",
                    "value": flight["propellantPerFlightKg"],
                    "limit": params["MtankReusable"],
                }
            )

    depot: dict[str, Any] | None = None
    if flight is not None:
        flights_per_year = used_kg_per_day * DAYS_PER_YEAR / flight["productPerFlightKg"]
        depot = {
            **{key: value for key, value in flight.items() if key not in ("tankerLeoKg", "tankerDryKg")},
            "flightsPerYear": flights_per_year,
            "tankers": tankers,
            "haulTankers": tankers - sales_tankers,
            "tankersLeoKg": tankers_leo_kg,
            "deliveredKgPerYear": flights_per_year * flight["deliveredPerFlightKg"],
            "earthFuelKgPerYear": flights_per_year * flight["earthFuelPerFlightKg"],
        }

    haul: dict[str, Any] | None = None
    if terms is not None and plan_haulage is not None:
        cargo_kg = plant_hauled_kg + supplies_hauled_kg_per_day * max(0, operating_days - plan_haulage["supplyFromOutputDays"])
        # What the lander costs: its trip out, its own spares, and the credit for what it burns when all product has a buyer.
        unhauled_spares = plant_spares_kg_per_year if sends_lander else resupply_with(sales_tankers)
        lander_spares_leo_kg = leo_mass_per_landed_kg * (resupply_kg_per_year - unhauled_spares) / DAYS_PER_YEAR * operating_days
        extra_tankers_leo_kg = 0 if flight is None else (tankers - sales_tankers) * flight["tankerLeoKg"]
        forgone_leo_kg = credit * product_per_cargo_kg * cargo_kg if demand is None else 0
        haul = {
            **plan_haulage,
            "orbitLeoPerKg": terms["orbitLeoPerKg"],
            "leoPerLandedKg": terms["leoPerLandedKg"],
            "netCargoKg": terms["netCargoKg"],
            "propellantPerFlightKg": terms["propellantPerFlightKg"],
            "earthFuelPerFlightKg": terms["earthFuelPerFlightKg"],
            "productPerCargoKg": product_per_cargo_kg,
            "leoSavedPerProductKg": haul_saving / product_per_cargo_kg,
            "landerLeoKg": lander_leo_kg,
            "cargoKg": cargo_kg,
            "flights": cargo_kg / terms["netCargoKg"],
            "productBurnedKg": product_per_cargo_kg * cargo_kg,
            "netLeoGainKg": haul_saving * cargo_kg - lander_leo_kg - extra_tankers_leo_kg - lander_spares_leo_kg - forgone_leo_kg,
        }

    return {
        "haul": haul,
        "depot": depot,
        "metalLeoSavedKgPerYear": metal_leo_per_day * DAYS_PER_YEAR,
        "creditPerProductKg": credit,
        "leoMassPerLandedKg": leo_mass_per_landed_kg,
        "deploymentDays": deployment_days,
        "firstProductDay": first_product_day,
        "fullProductionDay": full_production_day,
        "sharedMassFraction": shared_mass_kg / basis["totalInfraMassKg"] if basis["totalInfraMassKg"] > 0 else 0,
        "trainStartDays": start_days,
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
    since_start_days = min(
        max(0, t_days - campaign["firstProductDay"]),
        campaign["campaignEndDay"] - campaign["firstProductDay"],
    )
    starts = campaign["trainStartDays"]
    operating_days = since_start_days if len(starts) == 1 else output_days_by(starts, min(t_days, campaign["campaignEndDay"]))
    supplies_kg = (campaign["resupplyKgPerYear"] + campaign["feedKgPerYear"]) * operating_days / DAYS_PER_YEAR
    product_kg = campaign["deliveredKgPerDay"] * operating_days
    haul = result["haul"]
    plant_hauled_kg = 0 if haul is None else hauled_by(haul, landers)
    if campaign["sortieIntervalDays"] is None:
        used_kg = campaign["usedKgPerDay"] * operating_days - (0 if haul is None else haul["productPerCargoKg"] * plant_hauled_kg)
    else:
        used_kg = _used_by_sortie(
            _sorties_by(since_start_days, campaign["sortieIntervalDays"]) + sortie_offset,
            campaign["sortieIntervalDays"],
            starts,
            campaign["usedKgPerDay"],
            result["refuel"],
        )
    if params["deploymentManifest"] == "shared":
        plant_leo_kg = campaign["leoMassPerLandedKg"] * plant_landed_kg
    else:
        plant_leo_kg = landers * launch_mass_per_mission_kg(params)
    # Grouped as simulate_campaign groups it, so the end point equals its total exactly.
    supplies_kg_per_year = campaign["resupplyKgPerYear"] + campaign["feedKgPerYear"]
    expendable_leo_per_day = campaign["leoMassPerLandedKg"] * supplies_kg_per_year / DAYS_PER_YEAR
    leo_mass_spent_kg = plant_leo_kg + expendable_leo_per_day * operating_days
    if haul is not None:
        haul_saving = campaign["leoMassPerLandedKg"] - haul["leoPerLandedKg"]
        supplies_hauled_kg_per_day = haul["supplyShare"] * supplies_kg_per_year / DAYS_PER_YEAR
        leo_mass_spent_kg = (
            plant_leo_kg
            - haul_saving * plant_hauled_kg
            + (haul["landerLeoKg"] if t_days >= campaign["firstProductDay"] else 0)
            + _supplies_leo_kg(
                expendable_leo_per_day, haul_saving * supplies_hauled_kg_per_day, haul["supplyFromOutputDays"], operating_days
            )
        )
    if result["depot"] is not None and t_days >= campaign["firstProductDay"]:
        leo_mass_spent_kg += result["depot"]["tankersLeoKg"]
    return {
        "tDays": t_days,
        "landers": landers,
        "landedMassKg": plant_landed_kg + supplies_kg,
        "productKg": product_kg,
        "usedKg": used_kg,
        "leoMassSpentKg": leo_mass_spent_kg,
        "leoMassSavedKg": campaign["creditPerProductKg"] * used_kg + campaign["metalLeoSavedKgPerYear"] / DAYS_PER_YEAR * operating_days,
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
    starts = campaign["trainStartDays"]
    for index, start in enumerate(starts):
        # Trains that start together are one event.
        if index > 0 and start == starts[index - 1]:
            continue
        # A long strip can hold a train back past the end of the campaign.
        if start > campaign["campaignEndDay"]:
            continue
        add(start, "production start" if index == 0 else f"train {index + 1} starts")
    if campaign["sortieIntervalDays"] is not None:
        sortie_interval = campaign["sortieIntervalDays"]
        sorties = _sorties_by(campaign["campaignEndDay"] - campaign["firstProductDay"], sortie_interval)
        # Every sortie is marked, so the ledger draws its credit as a staircase,
        # unless trains start over a deployment too long to draw each one.
        for k in range(1, sorties + 1) if sorties <= MAX_SORTIE_EVENTS else [1, sorties]:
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
