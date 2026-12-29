from __future__ import annotations

import math

import pytest

from selene_isru import campaign_at, campaign_timeline, refuel_timeline, simulate, size_to_demand, sortie_propellant_kg
from selene_isru.constants import PARAM_META, c
from selene_isru.normalize import normalize_params

EQUATORIAL = {"refuelDemand": "lander"}
PROPELLANT = {"site": "polar", "polarProduct": "propellant", "refuelDemand": "lander"}


def run(overrides: dict) -> tuple[dict, dict]:
    params, _ = normalize_params(overrides)
    return params, simulate(params)


def assert_rel(actual: float, expected: float, rel: float) -> None:
    assert abs(actual - expected) <= max(1e-9, abs(expected) * rel)


def test_each_leg_closes_the_rocket_equation() -> None:
    params, _ = run(EQUATORIAL)
    sortie = sortie_propellant_kg(params)

    def mass_ratio(dv: float) -> float:
        return math.exp(dv / (params["IspReusable"] * c("g0")))

    landed = params["MdryReusable"] + params["McargoDown"]
    assert_rel((landed + sortie["descentKg"]) / landed, mass_ratio(params["dvDescent"]), 1e-12)
    at_orbit = params["MdryReusable"] + params["McargoUp"] + sortie["descentKg"]
    assert_rel((at_orbit + sortie["ascentKg"]) / at_orbit, mass_ratio(params["dvAscent"]), 1e-12)
    assert_rel(sortie["oxidizerKg"] / sortie["fuelKg"], params["mixtureRatio"], 1e-12)


@pytest.mark.parametrize(
    "overrides",
    [EQUATORIAL, {**EQUATORIAL, "sortiesPerYear": 20}, PROPELLANT, {**PROPELLANT, "sortiesPerYear": 8}],
)
def test_plant_supplies_each_component_up_to_its_demand(overrides: dict) -> None:
    _, result = run(overrides)
    refuel = result["refuel"]
    assert refuel["isruO2KgPerDay"] == min(refuel["supplyO2KgPerDay"], refuel["demandO2KgPerDay"])
    assert refuel["isruFuelKgPerDay"] == min(refuel["supplyFuelKgPerDay"], refuel["demandFuelKgPerDay"])
    demand = refuel["demandO2KgPerDay"] + refuel["demandFuelKgPerDay"]
    assert_rel(refuel["usedKgPerDay"] + refuel["earthPropellantKgPerYear"] / 365, demand, 1e-12)
    assert result["campaign"]["usedKgPerDay"] == refuel["usedKgPerDay"]


def test_stores_hold_one_sortie_load() -> None:
    _, result = run(PROPELLANT)
    stores = {i["stream"]: i for i in result["cryo"]["inventories"]}
    assert stores["lox"]["reserveInventoryKg"] >= result["refuel"]["oxidizerPerSortieKg"]
    assert stores["lh2"]["reserveInventoryKg"] == result["refuel"]["fuelPerSortieKg"]


@pytest.mark.parametrize("site", [{"site": "polar"}, {"site": "polar", "enableSabatier": True}])
def test_demand_is_inert_without_lander_propellant(site: dict) -> None:
    _, without = run(site)
    _, with_demand = run({**site, "refuelDemand": "lander", "sortiesPerYear": 12})
    assert with_demand["refuel"] is None
    assert with_demand == without


def test_drawdown_draws_the_demand_use() -> None:
    params, result = run({**PROPELLANT, "sortiesPerYear": 8, "McargoDown": 5000})
    refuel = result["refuel"]
    timeline = refuel_timeline(params, result)
    befores = [p for p in timeline if p["event"].startswith("before sortie")]
    afters = [p for p in timeline if p["event"].startswith("sortie ")]
    interval = 365 / params["sortiesPerYear"]
    assert len(befores) == len(afters) > 1
    for before, after in list(zip(befores, afters))[1:]:
        assert_rel(before["o2Kg"] - after["o2Kg"], refuel["isruO2KgPerDay"] * interval, 1e-9)
        assert_rel(before["fuelKg"] - after["fuelKg"], refuel["isruFuelKgPerDay"] * interval, 1e-9)


@pytest.mark.parametrize("stream", ["custom", "lh2", "lox"])
def test_what_if_store_holds_the_whole_product_load(stream: str) -> None:
    _, equatorial = run({**EQUATORIAL, "storageStream": stream})
    assert equatorial["cryo"]["inventories"][0]["reserveInventoryKg"] == equatorial["refuel"]["oxidizerPerSortieKg"]
    _, propellant = run({**PROPELLANT, "storageStream": stream})
    load = propellant["refuel"]["oxidizerPerSortieKg"] + propellant["refuel"]["fuelPerSortieKg"]
    assert_rel(propellant["cryo"]["inventories"][0]["reserveInventoryKg"], load, 1e-12)


@pytest.mark.parametrize("stream", ["custom", "lox", "lh2"])
def test_one_stream_store_shares_its_capacity_in_the_drawdown(stream: str) -> None:
    params, result = run({**PROPELLANT, "storageStream": stream, "reserveDays": 120})
    refuel = result["refuel"]
    capacity = result["cryo"]["inventories"][0]["reserveInventoryKg"]
    load = refuel["oxidizerPerSortieKg"] + refuel["fuelPerSortieKg"]
    assert capacity > 2 * load
    timeline = refuel_timeline(params, result)
    assert all(p["o2Kg"] + p["fuelKg"] <= capacity * (1 + 1e-12) for p in timeline)
    before = next(p for p in timeline if p["event"] == "before sortie 1")
    after = next(p for p in timeline if p["event"] == "sortie 1")
    assert_rel(before["o2Kg"], capacity * refuel["oxidizerPerSortieKg"] / load, 1e-12)
    assert_rel(before["fuelKg"], capacity * refuel["fuelPerSortieKg"] / load, 1e-12)
    assert_rel(after["o2Kg"], before["o2Kg"] - refuel["oxidizerPerSortieKg"], 1e-12)
    assert_rel(after["fuelKg"], before["fuelKg"] - refuel["fuelPerSortieKg"], 1e-12)


def test_campaign_shorter_than_a_sortie_interval_credits_nothing() -> None:
    _, result = run({**EQUATORIAL, "missionYears": 1, "sortiesPerYear": 0.5})
    assert result["campaign"]["cumulativeUsedKg"] == 0
    assert result["campaign"]["paysBackInCampaign"] is False


def test_only_whole_sorties_count() -> None:
    _, result = run({**EQUATORIAL, "sortiesPerYear": 0.5})
    campaign = result["campaign"]
    assert_rel(campaign["cumulativeUsedKg"], 2 * campaign["usedKgPerDay"] * campaign["sortieIntervalDays"], 1e-12)


@pytest.mark.parametrize("overrides", [{**EQUATORIAL, "sortiesPerYear": 9}, {**PROPELLANT, "sortiesPerYear": 8, "McargoDown": 5000}])
def test_payback_falls_on_the_first_sortie_that_clears_the_spend(overrides: dict) -> None:
    params, result = run(overrides)
    campaign = result["campaign"]
    k = (campaign["paybackDays"] - campaign["firstProductDay"]) / campaign["sortieIntervalDays"]
    assert abs(k - round(k)) < 1e-9
    at = campaign_at(params, result, campaign["paybackDays"])
    previous = campaign_at(params, result, campaign["paybackDays"] - campaign["sortieIntervalDays"])
    assert at["leoMassSavedKg"] >= at["leoMassSpentKg"] * (1 - 1e-12)
    assert previous["leoMassSavedKg"] < previous["leoMassSpentKg"]


def test_every_sortie_is_marked_at_the_highest_cadence() -> None:
    params, result = run({**EQUATORIAL, "sortiesPerYear": 52, "missionYears": 20})
    timeline = campaign_timeline(params, result)
    sorties = [p for p in timeline if p["event"].startswith("sortie ")]
    assert len(sorties) == 1040
    assert_rel(sorties[-1]["usedKg"], result["campaign"]["cumulativeUsedKg"], 1e-12)



@pytest.mark.parametrize(
    ("overrides", "limited_by"),
    [
        (EQUATORIAL, "oxygen"),
        ({**EQUATORIAL, "sortiesPerYear": 8, "McargoDown": 5000}, "oxygen"),
        ({**EQUATORIAL, "equatorialProcess": "ilmenite", "ilmFeed": "basalt"}, "oxygen"),
        (PROPELLANT, "hydrogen"),
        ({**PROPELLANT, "cryoControlMode": "passive", "sortiesPerYear": 4}, "hydrogen"),
    ],
)
def test_the_smallest_plant_that_meets_the_demand_for_all_it_makes(overrides: dict, limited_by: str) -> None:
    sizing = size_to_demand(overrides)
    assert sizing["bound"] == "within"
    assert sizing["limitedBy"] == limited_by

    def at(scale: float) -> dict:
        return simulate({**overrides, "targetKgPerDay": sizing["targetKgPerDay"] * scale})["refuel"]

    sized = at(1)
    assert_rel(sized["isruO2KgPerDay"], sized["demandO2KgPerDay"], 1e-9)
    if sized["supplyFuelKgPerDay"] > 0:
        assert_rel(sized["isruFuelKgPerDay"], sized["demandFuelKgPerDay"], 1e-9)
    assert_rel(at(1.01)["usedKgPerDay"], sized["usedKgPerDay"], 1e-9)
    assert at(0.99)["usedKgPerDay"] < sized["usedKgPerDay"] * (1 - 1e-4)


def test_without_storage_losses_the_equatorial_plant_is_the_oxygen_demand_over_availability() -> None:
    params, result = run(EQUATORIAL)
    sizing = size_to_demand(EQUATORIAL)
    assert_rel(sizing["targetKgPerDay"], result["refuel"]["demandO2KgPerDay"] / params["plantAvailability"], 1e-9)
    assert simulate({**EQUATORIAL, "targetKgPerDay": sizing["targetKgPerDay"]})["refuel"]["surplusKgPerDay"] == 0


def test_the_polar_plant_sized_to_its_hydrogen_leaves_oxygen_over() -> None:
    sized = simulate({**PROPELLANT, "targetKgPerDay": size_to_demand(PROPELLANT)["targetKgPerDay"]})["refuel"]
    assert_rel(sized["surplusKgPerDay"], sized["supplyO2KgPerDay"] - sized["demandO2KgPerDay"], 1e-9)
    assert sized["surplusKgPerDay"] > 0
    assert sized["earthPropellantKgPerYear"] < 1e-6
    assert_rel(sized["isruShare"], 1, 1e-9)


def test_the_target_is_held_at_its_bounds_when_the_demand_lies_outside_them() -> None:
    light = size_to_demand({
        **EQUATORIAL, "sortiesPerYear": 0.5, "McargoDown": 0, "McargoUp": 0, "MdryReusable": 2000,
        "dvDescent": 1800, "dvAscent": 1700, "IspReusable": 465,
    })
    assert light == {"targetKgPerDay": PARAM_META["targetKgPerDay"]["min"], "limitedBy": "oxygen", "bound": "min"}
    heavy = size_to_demand({
        **EQUATORIAL, "sortiesPerYear": 52, "McargoDown": 60000, "McargoUp": 30000,
        "dvDescent": 3200, "dvAscent": 3000, "IspReusable": 350,
    })
    assert heavy == {"targetKgPerDay": PARAM_META["targetKgPerDay"]["max"], "limitedBy": "oxygen", "bound": "unmet"}
    thin = {**PROPELLANT, "polarLayout": "ridge", "cryoControlMode": "passive", "Nmli": 5}
    assert simulate({**thin, "targetKgPerDay": PARAM_META["targetKgPerDay"]["max"]})["refuel"]["supplyFuelKgPerDay"] == 0
    assert size_to_demand(thin) == {"targetKgPerDay": PARAM_META["targetKgPerDay"]["max"], "limitedBy": "hydrogen", "bound": "unmet"}


# v0.47: tanks beside a crater mine are in shadow, so the tanks that boil off stand on the ridge.
COOLED = {
    **PROPELLANT, "polarLayout": "ridge", "cryoControlMode": "capacity-limited", "Nmli": 5,
    "coolerCapacityW": 5000, "reserveDays": 120,
}


def covered_at(overrides: dict, target_kg_per_day: float) -> float:
    refuel = simulate({**overrides, "targetKgPerDay": target_kg_per_day})["refuel"]
    return min(
        refuel["supplyO2KgPerDay"] / refuel["demandO2KgPerDay"],
        refuel["supplyFuelKgPerDay"] / refuel["demandFuelKgPerDay"],
    )


def test_a_window_narrower_than_a_grid_step_is_found_at_the_peak() -> None:
    narrow = {**COOLED, "sortiesPerYear": 1.72}
    assert covered_at(narrow, 278.1) < 1
    assert covered_at(narrow, 313.2) < 1
    sizing = size_to_demand(narrow)
    assert sizing["bound"] == "within"
    assert sizing["limitedBy"] == "hydrogen"
    assert_rel(sizing["targetKgPerDay"], 286.75, 0.001)
    assert_rel(covered_at(narrow, sizing["targetKgPerDay"]), 1, 1e-9)
    assert covered_at(narrow, sizing["targetKgPerDay"] * 0.99) < 1


def test_a_demand_no_size_meets_returns_the_size_that_comes_closest() -> None:
    short = {**COOLED, "sortiesPerYear": 2}
    sizing = size_to_demand(short)
    assert sizing["bound"] == "unmet"
    assert sizing["limitedBy"] == "hydrogen"
    assert_rel(sizing["targetKgPerDay"], 287.92, 0.001)
    closest = covered_at(short, sizing["targetKgPerDay"])
    assert closest < 1
    for scale in (0.98, 1.02):
        assert covered_at(short, sizing["targetKgPerDay"] * scale) < closest
    assert covered_at(short, PARAM_META["targetKgPerDay"]["max"]) < closest


def test_a_capacity_limited_cooler_sizes_the_smallest_plant_that_meets_the_demand() -> None:
    cooled = {
        **PROPELLANT, "polarLayout": "ridge", "sortiesPerYear": 0.5, "cryoControlMode": "capacity-limited", "Nmli": 10,
        "coolerCapacityW": 3000, "reserveDays": 120,
    }
    assert simulate({**cooled, "targetKgPerDay": PARAM_META["targetKgPerDay"]["max"]})["refuel"]["supplyFuelKgPerDay"] == 0
    sizing = size_to_demand(cooled)
    assert sizing["bound"] == "within"
    assert sizing["limitedBy"] == "hydrogen"
    assert_rel(sizing["targetKgPerDay"], 84, 0.05)
    sized = simulate({**cooled, "targetKgPerDay": sizing["targetKgPerDay"]})["refuel"]
    assert_rel(sized["isruFuelKgPerDay"], sized["demandFuelKgPerDay"], 1e-9)
    smaller = simulate({**cooled, "targetKgPerDay": sizing["targetKgPerDay"] * 0.99})["refuel"]
    assert smaller["supplyFuelKgPerDay"] < sized["demandFuelKgPerDay"]


def test_inputs_are_clamped_before_sizing_and_the_current_target_does_not_matter() -> None:
    assert size_to_demand({**EQUATORIAL, "sortiesPerYear": 500}) == size_to_demand({**EQUATORIAL, "sortiesPerYear": 52})
    assert size_to_demand({**EQUATORIAL, "targetKgPerDay": 50}) == size_to_demand(EQUATORIAL)


def test_no_demand_means_nothing_to_size() -> None:
    assert size_to_demand({}) is None
    assert size_to_demand({"site": "polar", "refuelDemand": "lander"}) is None
    assert size_to_demand({"site": "polar", "enableSabatier": True, "polarProduct": "propellant", "refuelDemand": "lander"}) is None


METHANE = {"refuelDemand": "lander", "landerFuel": "methane"}
SABATIER = {**METHANE, "site": "polar", "enableSabatier": True, "sortiesPerYear": 8, "McargoDown": 5000}


def test_a_methane_lander_takes_oxygen_from_a_soil_plant_and_twice_the_fuel_from_earth() -> None:
    hydrogen, methane = simulate(EQUATORIAL)["refuel"], simulate(METHANE)["refuel"]
    assert_rel(methane["propellantPerSortieKg"], 55438, 0.001)
    assert methane["supplyFuelKgPerDay"] == 0
    assert_rel(methane["earthPropellantKgPerYear"] / hydrogen["earthPropellantKgPerYear"], 2.02, 0.01)


def test_only_a_methane_lander_can_use_a_sabatier_plant() -> None:
    assert simulate({**SABATIER, "landerFuel": "hydrogen"})["refuel"] is None
    result = simulate(SABATIER)
    refuel = result["refuel"]
    assert refuel["isruShare"] == 1
    assert_rel(refuel["usedKgPerDay"] + refuel["surplusKgPerDay"], result["campaign"]["deliveredKgPerDay"], 1e-9)
    sizing = size_to_demand(SABATIER)
    assert sizing["limitedBy"] == "methane"
    assert_rel(sizing["targetKgPerDay"], 566.9, 0.001)


def test_oxygen_left_over_when_hauling_runs_out_of_methane_is_credited() -> None:
    result = simulate({"site": "polar", "enableSabatier": True, "deliveryLander": "refuelled", "landerFuel": "methane"})
    campaign, haul = result["campaign"], result["haul"]
    assert 0 < haul["supplyShare"] < 1
    made = campaign["cumulativeUsedKg"] / campaign["usedKgPerDay"] * campaign["deliveredKgPerDay"]
    assert campaign["cumulativeUsedKg"] == pytest.approx(255_500, rel=1e-3)
    assert campaign["cumulativeUsedKg"] + haul["productBurnedKg"] == pytest.approx(made, rel=1e-9)


def test_propellant_sold_to_an_orbiting_depot() -> None:
    soil = simulate({"refuelDemand": "depot"})
    ice = simulate({"site": "polar", "polarProduct": "propellant", "refuelDemand": "depot"})
    assert soil["depot"]["leoSavedPerProductKg"] == pytest.approx(1.67, rel=0.003)
    assert ice["depot"]["leoSavedPerProductKg"] == pytest.approx(2.124, rel=0.003)
    assert soil["depot"]["earthFuelPerFlightKg"] > 0
    assert ice["depot"]["earthFuelPerFlightKg"] == 0
    assert soil["campaign"]["creditPerProductKg"] == soil["depot"]["leoSavedPerProductKg"]
    params, _ = normalize_params({"refuelDemand": "depot"})
    end = campaign_timeline(params, soil)[-1]
    assert end["leoMassSpentKg"] == pytest.approx(soil["campaign"]["leoMassSpentKg"], rel=1e-9)
    # The tankers' cargo flights count towards the fleet.
    busy = {"refuelDemand": "depot", "targetKgPerDay": 1030, "depotFlightsPerTanker": 6}
    assert simulate(busy)["depot"]["tankers"] == 1
    both = simulate({**busy, "deliveryLander": "refuelled"})["depot"]
    assert (both["tankers"], both["haulTankers"]) == (2, 1)
    nothing = simulate({"refuelDemand": "depot", "landerFuel": "methane", "depotLoadKg": 5000, "fDepotTank": 0.5, "dvDescent": 3000, "dvAscent": 3000})
    assert nothing["depot"] is None
    assert nothing["campaign"]["usedKgPerDay"] == 0
    assert "depot-no-gain" in [warning["id"] for warning in nothing["warnings"]]
