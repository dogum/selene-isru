from __future__ import annotations

import json
import math

import pytest

from selene_isru import (
    cable_design,
    cable_input_kw,
    cable_mass_kg,
    converter_efficiencies,
    fission_shield_kg,
    horizon_km,
    reactor_earthwork_kg,
    power_strings,
    line_efficiency,
    fission_scale_factor,
    nuclear_mass_at_kwe,
    sample_uncertainty,
    shield_mass_kg,
    shield_ref_kwe,
    simulate,
    simulate_timeseries,
    size_to_demand,
)
from selene_isru.constants import DEFAULTS, MARE_SITES, RIDGE_LIGHT
from selene_isru.modules.construction import shield_full_balance_m, simulate_construction
from selene_isru.modules.electrolysis import melt_heat_j_per_kg, oxide_model_yield, sec_elec_j_per_kg
from selene_isru.modules.light import RIDGE_SPANS, walk_store
from selene_isru.modules.logistics import payload_per_mission_kg
from selene_isru.modules.power import (
    brayton_cycle,
    brayton_cycle_at,
    fission_efficiency,
    p_crit_kw,
    radiator_flux_w_per_m2,
    radiator_temperatures_k,
    simulate_power,
)
from selene_isru.modules.sabatier import sabatier_kp
from selene_isru.modules.site_profile import RIDGE_TEMPERATURES
from selene_isru.modules.soil import cold_soil_mean_cp
from selene_isru.modules.thermal import sec_sub_j_per_kg

J_PER_KWH = 3_600_000

# v0.30 adds the converters at each end of the cable and makes AC the default form; the pinned fission
# inputs below keep the lossless converters and the DC line they were written for.
PRE_V030_TRANSMISSION = {
    # v0.42 charges the radiator as panels plus pumps and ducts, with Mason 2006's emissivity.
    "kRadiatorPanelKgPerM2": 3.87,
    "kHeatTransportKgPerKwt": 0,
    "epsRad": 0.85,
    # v0.41 charges the converters' radiators and the outpost's control power.
    "kConverterRadiatorKgPerM2": 0,
    "PControlKw": 0,
    "cableForm": "dc",
    "etaTransformer": 1,
    "etaRectifier": 1,
    "etaDcDcConverter": 1,
    "etaPowerDistribution": 1,
    # v0.31: and no mass per power string.
    "mStringBraytonKg": 0,
    "mStringStirlingKg": 0,
    # v0.32: and a fixed fraction of Carnot.
    "dfCarnotStirling": 0,
}

# v0.22 scales the reactor and conversion with size; the v0.21 anchors pin the linear ones.
# v0.25 rebases the shield on Mason 2025 at 1 km; the pins keep the 1,676 kg FSP shield they were written for.
V021_FISSION = {
    "kReactorKgPerKwt": 1.75,
    "kConversionKgPerKwe": 6.58,
    "bFissionScale": 1,
    "MshieldKg": 1676,
    **PRE_V030_TRANSMISSION,
}


def assert_rel(actual: float, expected: float, rel_tol: float) -> None:
    assert abs(actual - expected) <= abs(expected) * rel_tol


def warning_ids(result: dict) -> set[str]:
    return {warning["id"] for warning in result["warnings"]}


def test_regression_anchors() -> None:
    result = simulate({})

    assert_rel(sec_elec_j_per_kg(4.2, 0.9) / J_PER_KWH, 15.63, 0.005)
    assert_rel(result["electrolysis"]["xO2Effective"], 0.2624, 1e-9)
    assert_rel(
        sum(row["o2KgPerKg"] for row in result["electrolysis"]["oxideYield"]),
        result["electrolysis"]["xO2Effective"],
        1e-12,
    )
    # v0.46: the easiest oxide goes first, so a mare melt gives up its iron, titanium, and most of its silicon.
    reduced = [row["oxide"] for row in result["electrolysis"]["oxideYield"] if row["decomposed"]]
    assert reduced == ["SiO2", "TiO2", "FeO"]
    # v0.46 moved this from 2.577 MJ/kg: heat capacity from Apollo soils when cold and Schreiner's model when hot.
    assert_rel(melt_heat_j_per_kg(DEFAULTS), 2908666.40802, 1e-9)
    # v0.46 moved these from 24.69 and 1,029 kW: mare soil at its own heat, yield, and oxide order.
    # v0.6 moved these from 24.78 kWh/kg and 1,032 kW (LOX conditioning 2.2 -> 1.32 kWh/kg);
    # v0.9 from 23.89 and 996 kW (mining 120 -> 10.1 kJ per kg of soil).
    assert_rel(result["energy"]["secTotal_kWhPerKg"], 24.76, 0.001)
    assert_rel(result["energy"]["gridPowerW"] / 1000, 1031.7, 0.001)
    assert_rel(p_crit_kw(1500, 250, 30), 6.818, 0.001)
    assert_rel(sec_sub_j_per_kg(0.005, 800, 40, 263) / J_PER_KWH, 10.7, 0.01)
    assert_rel(sec_sub_j_per_kg(0.05, 800, 40, 263) / J_PER_KWH, 1.78, 0.01)
    assert result["logistics"]["nMissions"] == 1
    assert result["logistics"]["totalInfraMassKg"] / 1000 == result["logistics"]["plantMassThroughputDays"]
    # v0.9 moved this from 60.4: the excavation fleet is sized on soil moved (8.5 t -> 108 kg).
    assert_rel(result["logistics"]["plantMassThroughputDays"], 51.75, 0.001)  # v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.25: shield at its separation, cable to the outpost; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert_rel(shield_full_balance_m(101325, 3000), 20.85, 0.005)
    assert 95_000 <= payload_per_mission_kg(DEFAULTS) <= 107_000
    # v0.40 moved this out of 1.8-2.2: a higher oxygen yield leaves less slag to cast.
    assert_rel(result["construction"]["padsPerYear"], 1.785, 0.001)
    assert sabatier_kp(523) > sabatier_kp(723) > 0


def test_polar_chain_charges_capture_heater_and_extractor_v04() -> None:
    # v0.4 deliberately moved these from 2.814 kWh/kg and 19.5 t; v0.9 from 7.24 kWh/kg and
    # 29.85 t (mining and fleet on soil moved, overburden included).
    polar = simulate({"site": "polar", "chiIce": 0.05})
    assert polar["production"]["regolithKgPerDay"] == pytest.approx(1000 / (0.05 * 0.75), rel=1e-12)
    assert_rel(polar["thermal"]["extractorMassKg"], 4800, 1e-9)
    assert_rel(polar["thermal"]["secSub_JPerKg"] / J_PER_KWH, 1.306 / 0.75, 0.001)  # v0.47: from 1.78, soil at its measured heat capacity
    assert_rel(polar["energy"]["secTotal_kWhPerKg"], 6.455, 0.001)
    # v0.12: 17 whole RASSORs, 1,122 kg against 1,085, move landed mass from 21.48 t.
    assert_rel(polar["logistics"]["totalInfraMassKg"] / 1000, 23.07, 0.001)  # v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert polar["materials"]["maxAbsResidualKgPerDay"] == 0


def test_campaign_ledger_equatorial_payback_v05() -> None:
    # v0.5 adds the ledger; no earlier number moves. v0.9 moved payback from day 242.0 and the
    # return from 6.63 with the lighter excavation fleet.
    result = simulate({})
    logistics, campaign = result["logistics"], result["campaign"]
    leo_per_kg = DEFAULTS["M0leo"] / (DEFAULTS["etaPack"] * logistics["payloadPerMissionKg"])
    net_per_day = (
        DEFAULTS["gearRatio"] * DEFAULTS["targetKgPerDay"] * DEFAULTS["plantAvailability"]
        - leo_per_kg * DEFAULTS["sparesFracPerYear"] * logistics["totalInfraMassKg"] / 365
    )
    assert_rel(campaign["paybackDays"], DEFAULTS["commissioningDays"] + DEFAULTS["M0leo"] / net_per_day, 1e-12)
    assert_rel(campaign["paybackDays"], 240.8, 0.001)
    assert_rel(campaign["returnRatio"], 6.887, 0.001)  # v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.31: four power strings, each with its fixed mass
    assert campaign["paysBackInCampaign"] is True
    sabatier = simulate({"site": "polar", "enableSabatier": True})["campaign"]
    assert sabatier["paybackDays"] is None
    # v0.13: the loop's own plant mass is lighter, so the return moves from 0.796.
    assert_rel(sabatier["returnRatio"], 0.7968, 0.001)  # v0.14: electrolysis balance of plant


def test_polar_propellant_mode_v06() -> None:
    result = simulate({"site": "polar", "chiIce": 0.05, "polarProduct": "propellant"})
    production = result["production"]
    assert_rel(production["propellantKgPerDay"], 7 * production["h2KgPerDay"], 1e-12)
    assert_rel(production["excessO2KgPerDay"], production["o2KgPerDay"] - 6 * production["h2KgPerDay"], 1e-12)
    assert [item["stream"] for item in result["cryo"]["inventories"]] == ["water-ice", "lox", "lh2"]
    # v0.9 moved these from 20.78 kWh/kg, 82.35 t, day 311.3, 103.4x and 186.0x.
    assert_rel(result["energy"]["secTotal_kWhPerKg"], 19.87, 0.001)  # v0.14: electrolysis balance of plant
    assert_rel(result["logistics"]["totalInfraMassKg"] / 1000, 74.04, 0.001)  # v0.14: electrolysis balance of plant; v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.25: shield at its separation, cable to the outpost; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert_rel(result["campaign"]["paybackDays"], 309.4, 0.001)  # v0.14: electrolysis balance of plant
    assert result["logistics"]["productKgPerDay"] == production["propellantKgPerDay"]
    assert_rel(result["logistics"]["leverageL"], 115.0, 0.001)  # v0.14: electrolysis balance of plant; v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.25: shield at its separation, cable to the outpost; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    sabatier = simulate({"site": "polar", "chiIce": 0.05, "enableSabatier": True})
    # v0.13: no longer borrows the MRE reactor mass, so leverage moves from 213.4x.
    assert_rel(sabatier["logistics"]["leverageL"], 219.1, 0.001)  # v0.14: electrolysis balance of plant; v0.19: fission calibrated to Mason and FSP; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit


def test_refuelling_demand_v07() -> None:
    crew = simulate({"refuelDemand": "lander"})
    assert_rel(crew["refuel"]["propellantPerSortieKg"], 42_595, 0.001)
    assert_rel(crew["refuel"]["demandO2KgPerDay"], 100.0, 0.001)
    # v0.9 moved these from 61.69 t and 0.732.
    assert_rel(crew["logistics"]["totalInfraMassKg"] / 1000, 53.05, 0.001)  # v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.25: shield at its separation, cable to the outpost; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert crew["campaign"]["paysBackInCampaign"] is False
    assert_rel(crew["campaign"]["returnRatio"], 0.761, 0.001)  # v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.31: four power strings, each with its fixed mass
    matched = simulate({"refuelDemand": "lander", "sortiesPerYear": 9})
    assert_rel(matched["campaign"]["paybackDays"], 273.3, 0.001)


def test_ilmenite_reduction_v08() -> None:
    ilmenite = simulate({"equatorialProcess": "ilmenite"})
    assert_rel(ilmenite["ilmenite"]["soilPerKgO2"], 327.3, 0.001)
    assert_rel(ilmenite["energy"]["secTotal_kWhPerKg"], 20.49, 0.001)  # v0.14: electrolysis balance of plant
    assert_rel(ilmenite["energy"]["gridPowerW"] / 1000, 853.6, 0.001)
    assert_rel(ilmenite["logistics"]["totalInfraMassKg"] / 1000, 94.68, 0.001)  # v0.14: electrolysis balance of plant; v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert_rel(ilmenite["campaign"]["paybackDays"], 585.8, 0.001)  # v0.14: electrolysis balance of plant
    high_ti = simulate({"equatorialProcess": "ilmenite", "fIlmenite": 0.15})
    assert_rel(high_ti["campaign"]["paybackDays"], 243.3, 0.001)


def test_excavation_on_soil_moved_v09() -> None:
    # Mining energy and fleet scale with the soil moved, from the RASSOR fleet of
    # Guerrero-Gonzalez & Zabel 2023; the polar pit mine also strips Kleinhenz & Paz's
    # 20 cm of overburden over 30 cm of icy regolith.
    equatorial = simulate({})
    soil = equatorial["production"]["regolithKgPerDay"]
    assert equatorial["excavation"]["soilMovedKgPerDay"] == soil
    assert equatorial["excavation"]["overburdenKgPerDay"] == 0
    # v0.12: whole RASSORs (2 x 66 kg) replace the continuous 108.4 kg fleet.
    assert equatorial["excavation"]["fleetMassKg"] == 132
    polar = simulate({"site": "polar", "chiIce": 0.05})
    ore = polar["production"]["regolithKgPerDay"]
    assert_rel(polar["excavation"]["overburdenKgPerDay"], (2 / 3) * ore, 1e-12)
    assert_rel(polar["excavation"]["soilMovedKgPerDay"], (5 / 3) * ore, 1e-12)
    assert polar["excavation"]["fleetMassKg"] == 1122
    assert_rel(simulate({"site": "polar", "chiIce": 0.01})["energy"]["secTotal_kWhPerKg"], 16.80, 0.001)


def test_ilmenite_kinetics_and_bed_hold_up_v010() -> None:
    # New and deliberate; Eagle's design point is unchanged, so v0.8's anchors hold.
    def at(patch: dict) -> dict:
        return simulate({"equatorialProcess": "ilmenite", **patch})

    base = at({})
    assert_rel(base["ilmenite"]["conversion"], 0.9, 1e-12)
    assert_rel(base["ilmenite"]["reactorMassKg"] / 1000, 18.60, 0.001)
    cool = at({"TIlmReactor": 1173})
    assert_rel(cool["ilmenite"]["conversion"], 0.7286, 0.001)
    assert_rel(cool["energy"]["secTotal_kWhPerKg"], 22.82, 0.001)  # v0.14: electrolysis balance of plant
    assert_rel(at({"tIlmResidenceH": 1})["ilmenite"]["conversion"], 0.5327, 0.001)
    long = at({"tIlmResidenceH": 8})
    assert_rel(long["ilmenite"]["conversion"], 0.9724, 0.001)
    assert_rel(long["logistics"]["totalInfraMassKg"] / 1000, 91.88, 0.001)  # v0.14: electrolysis balance of plant; v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    unseparated = at({"ilmConcentrateGrade": 0.075})
    assert_rel(unseparated["ilmenite"]["reactorMassKg"] / 1000, 31.48, 0.001)
    assert_rel(unseparated["energy"]["secTotal_kWhPerKg"], 45.01, 0.001)  # v0.14: electrolysis balance of plant


def test_basalt_feed_v011() -> None:
    basalt = simulate({"equatorialProcess": "ilmenite", "ilmFeed": "basalt"})
    ilmenite = basalt["ilmenite"]
    assert_rel(ilmenite["soilPerKgO2"], 186.3, 0.001)
    assert_rel(ilmenite["basaltFedKgPerDay"] / 1000, 88.49, 0.001)
    assert_rel(basalt["excavation"]["overburdenKgPerDay"], 1.1 * ilmenite["soilKgPerDay"], 1e-12)
    assert_rel(basalt["energy"]["secTotal_kWhPerKg"], 16.91, 0.001)  # v0.14: electrolysis balance of plant
    assert_rel(basalt["energy"]["gridPowerW"] / 1000, 704.6, 0.001)
    assert_rel(basalt["logistics"]["totalInfraMassKg"] / 1000, 85.62, 0.001)  # v0.14: electrolysis balance of plant; v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.27: cable voltage designed for its power; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert basalt["logistics"]["nMissions"] == 1
    assert_rel(basalt["campaign"]["paybackDays"], 245.6, 0.001)  # v0.14: electrolysis balance of plant
    unseparated = simulate({"equatorialProcess": "ilmenite", "ilmFeed": "basalt", "ilmConcentrateGrade": 0.33})
    assert_rel(unseparated["ilmenite"]["soilPerKgO2"], 118.1, 0.001)
    assert_rel(unseparated["ilmenite"]["reactorMassKg"] / 1000, 20.62, 0.001)


def test_whole_molten_regolith_reactors_with_a_closed_heat_balance_v040() -> None:
    # Deliberate: every equatorial and Moon Base anchor moves with the default reactor.
    base = simulate({})
    cell = base["electrolysis"]
    assert cell["reactorCount"] == 19
    assert cell["cellVoltageV"] == DEFAULTS["Vcell"]
    assert_rel(cell["heatBalanceVoltageV"], 4.642, 0.001)
    assert_rel(cell["shellLossW"] / 1000, 464.1, 0.001)
    landed = next(row for row in base["logistics"]["manifest"] if row["subsystem"] == "reactor/plant")
    assert_rel(landed["massKg"] / 1000, 11.19, 0.001)
    pilot = simulate({"targetKgPerDay": 10})
    assert pilot["electrolysis"]["reactorCount"] == 1
    assert_rel(pilot["electrolysis"]["cellVoltageV"], 9.424, 0.001)
    assert_rel(pilot["energy"]["secTotal_kWhPerKg"], 45.99, 0.001)
    assert "mre-heat-voltage" in warning_ids(pilot)
    assert "mre-heat-voltage" not in warning_ids(base)
    low = simulate({"Vcell": 4.5})["electrolysis"]
    assert low["cellVoltageV"] == low["heatBalanceVoltageV"]
    small = simulate({"mreReactorKgPerDay": 10})
    assert small["electrolysis"]["reactorCount"] == 100
    assert small["electrolysis"]["shellLossW"] > 2 * cell["shellLossW"]
    assert simulate({"site": "polar"})["electrolysis"]["reactorCount"] == 0


def test_v1_aggregate_electrolysis_path_stays_reachable() -> None:
    fallback = simulate({"oxideModel": False})
    direct = oxide_model_yield({**DEFAULTS, "oxideModel": False})
    assert_rel(fallback["electrolysis"]["xO2Effective"], DEFAULTS["xO2"] * DEFAULTS["fExtract"], 1e-12)
    assert fallback["electrolysis"]["xO2Effective"] == direct["xO2Effective"]
    # v0.40: the two yields come from separate sources, 0.2623 and 0.2630, no longer tied by a constant.
    assert_rel(fallback["energy"]["secTotal_kWhPerKg"], simulate({})["energy"]["secTotal_kWhPerKg"], 1e-3)


def test_timeseries_solar_selected_cycle_anchor() -> None:
    solar_params = {
        "targetKgPerDay": 10,
        "MshieldKg": 8000,
        "Rarray": 5,
        "SEreactants": 1500,
        "kConversionKgPerKwe": 60,
    }
    result = simulate_timeseries(solar_params, {"cycles": 1, "samplesPerCycle": 12})
    assert len(result["points"]) == 13
    assert_rel(result["summary"]["minSoC"], 1 - DEFAULTS["DoD"], 1e-12)
    assert_rel(result["summary"]["dutyCycle"], 1, 1e-12)
    assert_rel(result["summary"]["curtailedFraction"], 0, 1e-12)
    assert result["summary"]["tankPeakKg"] > 0


def test_fixed_seed_uncertainty_anchor() -> None:
    result = sample_uncertainty(
        {},
        [{"key": "targetKgPerDay", "rel": 0.08}, {"key": "eMining", "rel": 0.15}],
        {"n": 32, "seed": 42},
    )
    assert result["plantMassThroughputDays"]["p10"] <= result["plantMassThroughputDays"]["p50"] <= result["plantMassThroughputDays"]["p90"]
    assert result["secTotal"]["p10"] <= result["secTotal"]["p50"] <= result["secTotal"]["p90"]
    # v0.12: whole excavators.
    # v0.17: the radiator charged by its area; alphaSpecific 30 -> 28 kg/kW rounds off 0.02 kg/kW.
    # v0.18: alphaSpecific split into reactor per kWt and conversion per kWe (28.003 kg/kWe at defaults).
    assert_rel(result["plantMassThroughputDays"]["p50"], 51.5613494418, 1e-12)  # v0.19: fission calibrated to Mason and FSP; v0.20: Brayton cycle efficiency; v0.21: shield scales with power; v0.22: fission economy of scale; v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert_rel(result["secTotal"]["p50"], 24.7547761353, 1e-12)


def test_public_warning_paths() -> None:
    assert "anode-current" in warning_ids(simulate({"jOperating": 10000, "Dox": 1e-11}))
    assert "thermal-stress" in warning_ids(simulate({"castDeltaT": 200}))
    assert "param-clamped" in warning_ids(simulate({"targetKgPerDay": 1}))
    assert "lander-no-payload" in warning_ids(simulate({"M0leo": 500_000, "dvTotal": 6500, "IspLander": 310, "MdryLander": 200_000}))


def test_direct_warning_branches_unreachable_by_bounded_public_params() -> None:
    params = dict(DEFAULTS)
    params.update({"rhoGasPlume": 0.1, "vGasPlume": 4000, "Cf": 0.02, "tauAllowable": 100, "FS": 4})
    construction = simulate_construction(params, 1000)
    assert "pad-shear" in {warning["id"] for warning in construction["warnings"]}

    power_params = dict(DEFAULTS)
    power_params.update({"kConversionKgPerKwe": 1000, "bFissionScale": 1})
    power = simulate_power(power_params, 1000)
    assert "beta-le-alpha" in {warning["id"] for warning in power["warnings"]}


def test_whole_excavators_from_rassor_kinematics_v012() -> None:
    # New and deliberate: 34 whole 300 m loops in a 16 h shift, 2.72 t/day per
    # RASSOR (Guerrero-Gonzalez & Zabel 2023), and only whole vehicles land.
    equatorial = simulate({})
    assert equatorial["excavation"]["excavatorTripsPerDay"] == 34
    assert equatorial["excavation"]["excavatorKgPerDay"] == 2720
    assert equatorial["excavation"]["excavatorCount"] == 2
    assert_rel(equatorial["logistics"]["totalInfraMassKg"] / 1000, 51.75, 0.001)  # v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.25: shield at its separation, cable to the outpost; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    small = simulate({"targetKgPerDay": 100})
    assert small["excavation"]["excavatorCount"] == 1
    assert small["excavation"]["fleetMassKg"] == 66
    far = simulate({"haulDistanceM": 500})
    assert far["excavation"]["excavatorTripsPerDay"] == 9
    assert far["excavation"]["excavatorCount"] == 6  # 7 before v0.40's higher yield
    # v0.59: the driving in the mining energy follows the haul.
    extra = far["energy"]["secTotal_kWhPerKg"] - equatorial["energy"]["secTotal_kWhPerKg"]
    assert_rel(extra, 10536.67 * far["excavation"]["soilMovedKgPerDay"] / 1000 / 3.6e6, 1e-5)
    ilmenite = simulate({"equatorialProcess": "ilmenite"})
    assert ilmenite["excavation"]["excavatorCount"] == 121
    assert ilmenite["ilmenite"]["miningMassKg"] == ilmenite["excavation"]["fleetMassKg"]
    assert_rel(ilmenite["campaign"]["paybackDays"], 585.8, 0.001)  # v0.14: electrolysis balance of plant


def test_sabatier_plant_mass_on_methane_v013() -> None:
    # New and deliberate: water electrolyzer, a 33 kg per kg/day-of-methane
    # Sabatier block, and a methane liquefier (Kleinhenz & Paz 2017) replace the
    # borrowed MRE coefficient.
    result = simulate({"site": "polar", "chiIce": 0.05, "enableSabatier": True})
    plant = next(row["massKg"] for row in result["logistics"]["manifest"] if row["subsystem"] == "reactor/plant")
    assert_rel(result["production"]["ch4KgPerDay"], 211.1, 0.001)
    assert_rel(plant / 1000, 13.23, 0.001)
    assert_rel(result["logistics"]["totalInfraMassKg"] / 1000, 55.24, 0.001)  # v0.14: electrolysis balance of plant; v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert_rel(simulate({})["logistics"]["totalInfraMassKg"] / 1000, 51.75, 0.001)  # v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.25: shield at its separation, cable to the outpost; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit


def test_stirling_fraction_held_below_carnot_v032() -> None:
    # At the box's edge the line would reach 1.375 of Carnot; it is held at Carnot itself.
    edge = {"fissionConverter": "stirling", "Tsource": 1600, "Tsink": 300, "fCarnotStirling": 0.75, "dfCarnotStirling": 2}
    assert_rel(fission_efficiency({**DEFAULTS, **edge}), 1 - 300 / 1600, 1e-12)
    result = simulate(edge)
    assert result["power"]["radiatorM2"] > 0
    assert result["power"]["nuclearMassKg"] > 0


def test_stirling_converter_v023() -> None:
    # New and deliberate: a Stirling converter at 0.59 of Carnot with its own conversion mass.
    # Brayton stays the default, and the default plant does not move.
    assert_rel(simulate({})["logistics"]["totalInfraMassKg"] / 1000, 51.75, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    lithium = simulate({"fissionConverter": "stirling", "Tsource": 1050, "Tsink": 500})
    sent_w = lithium["energy"]["gridPowerW"] + lithium["power"]["cableLossW"] + lithium["power"]["converterLossW"]
    assert_rel(lithium["power"]["fissionThermalW"] / sent_w, 1 / 0.3210, 0.001)  # v0.32: Mason's 32.1%, the fraction of Carnot rising with Carnot
    assert_rel(lithium["power"]["radiatorM2"], 1065, 0.002)  # v0.25: shield at its separation, cable to the outpost; v0.30: converters at each end of the cable, AC by default; v0.32: the fraction of Carnot rising with Carnot
    assert_rel(lithium["power"]["nuclearMassKg"] / 1000, 38.72, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass
    assert_rel(lithium["logistics"]["totalInfraMassKg"] / 1000, 58.54, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.31: four power strings, each with its fixed mass
    assert lithium["logistics"]["nMissions"] == 1
    assert "stirling-hot-end" not in warning_ids(lithium)
    # Above NASA's 1,050 K Stirling hot end it cautions; the Brayton alarm does not apply.
    hot = simulate({"fissionConverter": "stirling"})
    assert [w["severity"] for w in hot["warnings"] if w["id"] == "stirling-hot-end"] == ["caution"]
    assert "fission-no-net-work" not in warning_ids(simulate({"fissionConverter": "stirling", "Tsink": 650}))

    # With a fixed fraction of Carnot the model's lightest Stirling radiator ran near 540 K behind a
    # 1,050 K hot end, against Mason's 500 K design. v0.32: a fraction that falls as the cold end warms
    # moves it to near 480 K.
    def at(tsink: float) -> float:
        return simulate({"fissionConverter": "stirling", "Tsource": 1050, "Tsink": tsink})["power"]["nuclearMassKg"]

    # v0.42: near 440 K, with pumps and ducts charged by the waste heat.
    assert at(440) < at(420)
    assert at(440) < at(460)


def test_fission_economy_of_scale_v022() -> None:
    # New and deliberate: reactor and conversion scale as reactor heat^0.95 about 1 MWt
    # (Mason 2001, Table 4), recalibrated so Mason 2001's surface marginal mass holds.
    assert fission_scale_factor(DEFAULTS, DEFAULTS["QscaleRefKwt"]) == 1
    base = simulate({})
    assert_rel(base["power"]["nuclearMassKg"] / 1000, 31.93, 0.001)  # v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert_rel(base["power"]["nuclearSpecificKgPerKw"], 25.00, 0.001)  # v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.30: converters at each end of the cable, AC by default
    assert_rel(base["logistics"]["totalInfraMassKg"] / 1000, 51.75, 0.001)  # v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert base["logistics"]["nMissions"] == 1
    # The engine's fission mass is the curve the power chart draws.
    kw = base["energy"]["gridPowerW"] / 1000
    assert_rel(nuclear_mass_at_kwe(DEFAULTS, kw), base["power"]["nuclearMassKg"], 1e-12)
    # The crossover is where the solar line meets that curve.
    p_crit = base["power"]["pCritW"] / 1000
    beta = base["power"]["solarMassKg"] / kw
    assert_rel(beta * p_crit, nuclear_mass_at_kwe(DEFAULTS, p_crit), 1e-9)
    assert_rel(p_crit, 3.905, 0.001)  # v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit; v0.33: storage and beaming at NASA's designs; v0.37: natural dust on the arrays
    # A 10 t/day plant gains most: 261.4 t of fission system becomes 245.5 t.
    big = simulate({"targetKgPerDay": 10000})
    assert_rel(big["power"]["nuclearMassKg"] / 1000, 258.0, 0.001)  # v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.31: four power strings, each with its fixed mass
    assert big["logistics"]["nMissions"] == 6
    # A linear scale (bFissionScale 1) with v0.21's masses is the v0.21 model
    # (since v0.24, with the v0.24 cycle and radiator).
    assert_rel(simulate(V021_FISSION)["logistics"]["totalInfraMassKg"] / 1000, 46.68, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable


def test_fission_shield_scales_with_power_v021() -> None:
    # New and deliberate: the shield is MshieldKg up to FSP's 175 kWt and grows as
    # power^0.33 above it, the exponent of Mason 2025's 1,370 and 1,500 kg shields.
    assert_rel(shield_mass_kg(1370, 175, DEFAULTS["nShield"], 230) / 1500, 1, 0.005)
    assert shield_mass_kg(1676, 175, 0.33, 100) == 1676
    # v0.24: Brayton pressure ratio at its optimum, radiator over the gas span: the pinned v0.21 masses on the v0.24 cycle and radiator move
    # the shield from 4.615 t, the fission system from 29.82 t, the slope from 25.46 kg/kW,
    # landed mass from 50.46 t, and the crossover from 2.077 kW.
    base = simulate(V021_FISSION)
    assert_rel(base["power"]["shieldMassKg"] / 1000, 4.699, 0.001)  # v0.25: shield at its separation, cable to the outpost
    assert_rel(base["power"]["nuclearMassKg"] / 1000, 26.86, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    assert_rel(base["power"]["nuclearSpecificKgPerKw"], 20.76, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power
    assert_rel(base["logistics"]["totalInfraMassKg"] / 1000, 46.68, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    assert base["logistics"]["nMissions"] == 1
    # The crossover satisfies the scaled shield (and, since v0.25, the cable's fixed mass).
    kw = base["power"]["pCritW"] / 1000
    beta = base["power"]["solarMassKg"] / (base["energy"]["gridPowerW"] / 1000)
    pinned = {**DEFAULTS, **V021_FISSION}
    shield = shield_mass_kg(pinned["MshieldKg"], shield_ref_kwe(pinned), pinned["nShield"], kw)
    # v0.27: the whole cable, designed for the crossover's power.
    cable = cable_mass_kg(pinned, kw / line_efficiency(pinned))
    assert_rel(beta * kw, shield + cable + base["power"]["nuclearSpecificKgPerKw"] * kw, 1e-9)
    assert_rel(kw, 2.761, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.33: storage and beaming at NASA's designs; v0.37: natural dust on the arrays
    # A fixed shield (nShield 0) is the v0.20 model's.
    fixed = simulate({**V021_FISSION, "nShield": 0})
    assert fixed["power"]["shieldMassKg"] == V021_FISSION["MshieldKg"]


def test_ridge_sunlight_v039() -> None:
    # Deliberate: the Moon Base default moves from hand-set light to Connecting ridge's.
    base = simulate({"site": "ridge"})
    manual = simulate({"site": "ridge", "ridgeLocation": "manual"})
    assert base["power"]["siteProfile"]["averageIllumination"] == 0.9252
    assert base["power"]["siteProfile"]["longestShadowHours"] == 101
    assert_rel(manual["power"]["solarMassKg"] / 1000, 294.3, 0.001)
    assert_rel(base["power"]["solarMassKg"] / 1000, 320.5, 0.001)  # v0.48: the real order of its shadows; v0.50: from 339.5, sharper ground
    assert_rel(simulate({"site": "ridge", "ridgeLocation": "leibnitz-beta"})["power"]["solarMassKg"] / 1000, 745.2, 0.001)
    assert_rel(base["logistics"]["totalInfraMassKg"], manual["logistics"]["totalInfraMassKg"], 0.001)
    assert simulate({"site": "ridge", "polarIlluminationFraction": 0.4, "polarLongestShadowHours": 300})["power"] == base["power"]
    assert simulate({"site": "polar", "ridgeLocation": "malapert-massif"}) == simulate({"site": "polar"})
    reset = simulate({"site": "ridge", "ridgeLocation": "nowhere"})
    assert reset["power"] == base["power"]
    assert any(warning["id"] == "param-clamped" for warning in reset["warnings"])


def test_moon_base_site_v038() -> None:
    # New and deliberate: a third site; the other two do not move.
    base = simulate({"site": "ridge"})
    plant = simulate({"site": "ridge", "outpostLoadKw": 0})
    assert_rel(base["energy"]["gridPowerW"] / 1000, 1067.9, 0.001)
    assert_rel(base["energy"]["gridPowerW"] - plant["energy"]["gridPowerW"], 28_050, 1e-9)
    assert base["energy"]["secTotal_kWhPerKg"] == plant["energy"]["secTotal_kWhPerKg"]
    assert base["energy"]["maxAbsResidualW"] < 1e-3
    assert_rel(base["logistics"]["totalInfraMassKg"] / 1000, 52.64, 0.001)
    assert_rel(base["campaign"]["paybackDays"], 240.9, 0.001)
    assert base["power"]["beamHardwareKg"] == 0
    assert simulate({"site": "ridge", "equatorialProcess": "ilmenite"})["ilmenite"] is None
    small = simulate({"site": "ridge", "landerPayloadKg": 8000})
    assert small["logistics"]["nMissions"] == 8
    assert small["logistics"]["totalInfraMassKg"] == base["logistics"]["totalInfraMassKg"]


def test_landing_pads_v036() -> None:
    # New and deliberate: one pad in each method; off by default.
    off = simulate({})
    assert off["sitePrep"]["padMassKg"] == 0
    for method, days, kg in (("sintered", 73.7, 1675), ("gravel", 52.6, 2675), ("polymer", 17.75, 8991)):
        run = simulate({"nLandingPads": 1, "padMethod": method})
        assert_rel(run["sitePrep"]["padDays"], days, 0.002)
        assert_rel(run["sitePrep"]["padMassKg"], kg, 0.001)
        assert_rel(run["logistics"]["totalInfraMassKg"] - off["logistics"]["totalInfraMassKg"], kg, 0.001)
    assert simulate({"nLandingPads": 1, "padPowerKw": 200})["campaign"]["firstProductDay"] == DEFAULTS["commissioningDays"]


def test_site_preparation_v035() -> None:
    # New and deliberate: landing zones, ejecta berms, and habitat cover; off by default.
    off = simulate({})
    assert off["sitePrep"]["movedKg"] == 0
    works = {"nLandingZones": 1, "tHabitatCoverM": 2.5}
    mre = simulate(works)
    assert_rel(mre["sitePrep"]["zoneCutKg"] / 1000, 254.5, 0.001)
    assert_rel(mre["sitePrep"]["movedKg"] / 1000, 813.9, 0.001)
    # Two excavators need 150 days; the polar plant's 17 finish inside commissioning.
    assert_rel(mre["sitePrep"]["days"], 149.6, 0.001)
    assert mre["campaign"]["firstProductDay"] == mre["sitePrep"]["days"]
    assert_rel(mre["campaign"]["paybackDays"], 360.4, 0.001)
    assert_rel(simulate({**works, "site": "polar", "chiIce": 0.05})["sitePrep"]["days"], 17.61, 0.001)
    # Ten extra 66 kg excavators buy the delay back for 0.66 t landed.
    crewed = simulate({**works, "nPrepExcavators": 10})
    assert crewed["campaign"]["firstProductDay"] == DEFAULTS["commissioningDays"]
    assert_rel(crewed["logistics"]["totalInfraMassKg"] - off["logistics"]["totalInfraMassKg"], 660, 1e-6)
    assert_rel(simulate({**works, "sitePrepTiming": "alongside"})["sitePrep"]["days"], 499.7, 0.001)


def test_reactor_berm_v034() -> None:
    # New and deliberate: a third siting. Its shield stops shrinking past 200 m and grows as a surface one inside it.
    berm = simulate({"fissionSiting": "berm", "dSeparationKm": 0.2})
    assert_rel(berm["power"]["reactorEarthworkKg"] / 1000, 552.7, 0.001)
    assert_rel(berm["excavation"]["reactorEarthworkDays"], 101.6, 0.001)
    assert berm["campaign"]["firstProductDay"] == berm["excavation"]["reactorEarthworkDays"]
    assert_rel(berm["logistics"]["totalInfraMassKg"] / 1000, 52.66, 0.001)
    # Never the lightest: burial needs a lighter shield and a tenth of the digging.
    for target in (100, 1000, 10000):
        buried = simulate({"targetKgPerDay": target, "fissionSiting": "buried", "dSeparationKm": 0.1})
        bermed = simulate({"targetKgPerDay": target, "fissionSiting": "berm", "dSeparationKm": 0.2})
        assert bermed["logistics"]["totalInfraMassKg"] > buried["logistics"]["totalInfraMassKg"]
    # It beats a surface reactor only at the largest plants.
    assert_rel(bermed["logistics"]["totalInfraMassKg"] / 1000, 449.9, 0.001)


def test_brayton_designed_once_and_its_radiator_v042() -> None:
    # New and deliberate: the gas cooler from its effectiveness, the radiator as panels plus pumps and
    # ducts, and more converters when the reactor runs below their design temperature.
    base = simulate({})
    assert base["power"]["converterOutputFraction"] == 1
    assert_rel(base["power"]["radiatorHotK"], 521.2, 0.001)
    assert_rel(base["power"]["radiatorMassKg"], 9164, 0.001)
    assert_rel(base["logistics"]["totalInfraMassKg"] / 1000, 51.75, 0.001)
    cooler = simulate({"dTBraytonDerateK": 100})
    assert_rel(cooler["power"]["converterOutputFraction"], 0.7438, 0.001)
    assert_rel(cooler["logistics"]["totalInfraMassKg"] / 1000, 58.51, 0.001)
    cold = simulate({"dTBraytonDerateK": 250})
    assert_rel(cold["power"]["converterOutputFraction"], 0.3594, 0.001)
    assert_rel(cold["logistics"]["totalInfraMassKg"] / 1000, 86.04, 0.001)
    assert simulate({"Tsource": 900})["power"]["nuclearMassKg"] < cold["power"]["nuclearMassKg"]
    stirling = {"fissionConverter": "stirling", "Tsource": 1050, "Tsink": 500}
    assert simulate({**stirling, "dTBraytonDerateK": 250})["power"] == simulate(stirling)["power"]
    assert "radiator-heat-pipes" not in warning_ids(base)
    assert "radiator-heat-pipes" in warning_ids(simulate({"fissionConverter": "thermoelectric", "Tsource": 1250, "Tsink": 750}))


def test_reactor_behind_terrain_and_converter_cooling_v041() -> None:
    # New and deliberate: a reactor hidden by a hill or a depression keeps only the shield its own equipment
    # needs, and the converters at both ends of the cable pay for their radiators and control power.
    assert DEFAULTS["fissionSiting"] == "surface"
    base = simulate({})["power"]
    assert_rel(base["converterRadiatorM2"], 175.1, 0.001)
    assert_rel(base["converterRadiatorKg"], 1786, 0.001)
    assert_rel(simulate({"cableForm": "dc"})["power"]["converterRadiatorKg"], 5784, 0.001)

    def landed(params: dict) -> float:
        return simulate(params)["logistics"]["totalInfraMassKg"] / 1000

    hidden = simulate({"fissionSiting": "terrain"})
    assert_rel(hidden["power"]["terrainClearKm"], 0.6810, 0.001)
    assert hidden["power"]["reactorEarthworkKg"] == 0
    assert_rel(landed({"fissionSiting": "terrain"}), 49.84, 0.001)
    assert_rel(landed({"fissionSiting": "terrain", "dSeparationKm": 0.7}), 49.36, 0.001)
    assert_rel(landed({"fissionSiting": "buried", "dSeparationKm": 0.1}), 51.20, 0.001)
    assert_rel(landed({"site": "polar", "chiIce": 0.05, "fissionSiting": "terrain", "dSeparationKm": 0.35}), 21.40, 0.001)
    assert_rel(landed({"site": "polar", "chiIce": 0.05, "dSeparationKm": 1.9}), 22.53, 0.001)
    # Closer than the terrain alone allows, the crew still needs a shield, never more than a surface one.
    near = simulate({"fissionSiting": "terrain", "dSeparationKm": 0.3})
    assert "terrain-too-close" in warning_ids(near)
    assert "terrain-too-close" not in warning_ids(hidden)
    surface = simulate({"dSeparationKm": 0.3})["power"]["shieldMassKg"]
    assert hidden["power"]["shieldMassKg"] < near["power"]["shieldMassKg"] < surface
    assert "outpost-beyond-horizon" in warning_ids(simulate({"dSeparationKm": 3}))
    assert "outpost-beyond-horizon" not in warning_ids(simulate({"dSeparationKm": 3, "fissionSiting": "terrain"}))
    assert "converter-radiator-temperature" in warning_ids(simulate({"TConverterK": 300, "Tenv": 320}))


def test_power_strings_v031() -> None:
    # New and deliberate: the plant's conversion runs in power strings, Mason 2025's four at 25% by default,
    # each carrying a fixed mass whatever its power; spare capacity carries its own conversion and radiator.
    assert DEFAULTS["powerStrings"] == "4x25"
    assert power_strings(DEFAULTS) == (4, 1.0)
    base = simulate({})
    assert base["power"]["stringFixedKg"] == 4 * DEFAULTS["mStringBraytonKg"] == 1032  # v0.42; v0.32: the string mass refit at Mason 2025's own efficiencies
    assert_rel(base["logistics"]["totalInfraMassKg"] / 1000, 51.75, 0.001)  # v0.32: Stirling fraction of Carnot with temperature, string masses refit
    # Fewer, larger strings are lighter: two at 50%, and Mason 2006's single unit.
    assert_rel(simulate({"powerStrings": "2x50"})["logistics"]["totalInfraMassKg"] / 1000, 51.21, 0.001)  # v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert_rel(simulate({"powerStrings": "1x100"})["logistics"]["totalInfraMassKg"] / 1000, 50.95, 0.001)
    # Full redundancy doubles the installed conversion and radiator: 17 t at the default plant.
    spare = simulate({"powerStrings": "2x100"})
    assert_rel(spare["power"]["radiatorM2"], 2 * simulate({"powerStrings": "2x50"})["power"]["radiatorM2"], 1e-12)
    assert_rel(spare["logistics"]["totalInfraMassKg"] / 1000, 68.45, 0.001)
    # A Stirling string carries less fixed mass than a Brayton's turbomachinery.
    assert simulate({"fissionConverter": "stirling"})["power"]["stringFixedKg"] == 4 * DEFAULTS["mStringStirlingKg"]
    # The strings' fixed mass raises the solar/nuclear crossover.
    assert_rel(base["power"]["pCritW"] / 1000, 3.905, 0.001)  # v0.32: Stirling fraction of Carnot with temperature, string masses refit; v0.33: storage and beaming at NASA's designs; v0.37: natural dust on the arrays
    assert_rel(simulate({"site": "polar", "craterSupply": "beam"})["power"]["pCritW"] / 1000, 2.454, 0.001)  # v0.32: Stirling fraction of Carnot with temperature, string masses refit; v0.33: storage and beaming at NASA's designs; v0.37: natural dust on the arrays
    # An unsupported layout resets to the default and says so.
    reset = simulate({"powerStrings": "3x33"})
    assert reset["power"]["stringFixedKg"] == base["power"]["stringFixedKg"]
    assert "param-clamped" in warning_ids(reset)
    # Inherited object keys are not layouts either.
    for inherited in ("toString", "constructor", "__proto__"):
        run = simulate({"powerStrings": inherited})
        assert run["logistics"]["totalInfraMassKg"] == base["logistics"]["totalInfraMassKg"]
        assert "param-clamped" in warning_ids(run)


def test_excavation_and_transmission_converters_v030() -> None:
    # New and deliberate: the converters at each end of the cable (Mason 2006, Oleson 2022) are charged,
    # AC becomes the default, the fission masses are refit to keep Mason 2001's marginal masses, and a
    # buried reactor's hole is dug by the fleet before the first product.
    sending, receiving = converter_efficiencies(DEFAULTS)
    assert sending == DEFAULTS["etaTransformer"]
    assert_rel(receiving, DEFAULTS["etaTransformer"] * DEFAULTS["etaPowerDistribution"], 1e-12)
    assert_rel(line_efficiency(DEFAULTS), sending * (1 - 0.0167) * receiving, 1e-12)
    assert_rel(line_efficiency(DEFAULTS), 0.9293, 0.001)
    # A Stirling, or a DC line, needs a rectifier and a switching stage at the reactor.
    rectified = DEFAULTS["etaRectifier"] * DEFAULTS["etaDcDcConverter"]
    assert converter_efficiencies({**DEFAULTS, "fissionConverter": "stirling"})[0] == rectified
    dc_sending, dc_receiving = converter_efficiencies({**DEFAULTS, "cableForm": "dc"})
    assert dc_sending == rectified
    assert_rel(dc_receiving, DEFAULTS["etaDcDcConverter"] * DEFAULTS["etaPowerDistribution"], 1e-12)
    base = simulate({})
    power = base["power"]
    assert_rel(power["converterLossW"] / 1000, 60.90, 0.001)
    sent_w = (base["energy"]["gridPowerW"] + DEFAULTS["PControlKw"] * 1000) / line_efficiency(DEFAULTS)
    assert_rel(power["cableLossW"] + power["converterLossW"], sent_w - base["energy"]["gridPowerW"], 1e-9)
    assert_rel(base["logistics"]["totalInfraMassKg"] / 1000, 51.75, 0.001)  # v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    # DC now costs the default plant 2.7 t: its converters lose three times as much.
    dc = simulate({"cableForm": "dc"})
    assert_rel(dc["power"]["converterLossW"] / 1000, 197.2, 0.001)
    assert_rel(dc["logistics"]["totalInfraMassKg"] / 1000, 58.31, 0.001)  # v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    # The 1 kHz AC conductor is thicker than its 2.7 mm skin depth; it is noted, not charged.
    assert_rel(power["cableRadiusToSkinDepth"], 1.847, 0.001)
    assert [w["severity"] for w in base["warnings"] if w["id"] == "cable-skin-effect"] == ["info"]
    assert dc["power"]["cableRadiusToSkinDepth"] == 0
    assert "cable-skin-effect" not in warning_ids(simulate({"site": "polar"}))
    # Mason 2006's 2 m by 4 m hole at the shield's reference heat, grown with the plug shield above it.
    hole_ref = reactor_earthwork_kg({**DEFAULTS, "fissionSiting": "buried"}, DEFAULTS["QshieldRefKwt"])
    assert_rel(hole_ref, DEFAULTS["rhoReg"] * math.pi * 4, 1e-12)
    assert reactor_earthwork_kg(DEFAULTS, 1000) == 0
    buried = simulate({"fissionSiting": "buried", "dSeparationKm": 0.1})
    assert_rel(buried["power"]["reactorEarthworkKg"] / 1000, 64.29, 0.001)
    assert_rel(buried["excavation"]["reactorEarthworkDays"], 11.82, 0.001)
    # The default fleet digs it inside commissioning; with a two-day commissioning it sets the first product.
    assert buried["campaign"]["firstProductDay"] == DEFAULTS["commissioningDays"]
    short = simulate({"fissionSiting": "buried", "dSeparationKm": 0.1, "commissioningDays": 2})
    assert short["campaign"]["firstProductDay"] == short["excavation"]["reactorEarthworkDays"]
    # At the pole the fleet digs the hole, then strips the first overburden.
    polar = simulate({"site": "polar", "fissionSiting": "buried", "dSeparationKm": 0.1, "commissioningDays": 2})
    assert_rel(
        polar["campaign"]["firstProductDay"],
        polar["excavation"]["reactorEarthworkDays"] + polar["excavation"]["initialStripDays"],
        1e-12,
    )
    # A solar plant digs no hole, and a surface reactor needs none.
    solar = simulate({"site": "polar", "craterSupply": "beam", "targetKgPerDay": 10, "fissionSiting": "buried", "kLaserKgPerKw": 5})
    assert solar["power"]["architecture"] == "solar"
    assert solar["excavation"]["reactorEarthworkDays"] == 0
    assert base["excavation"]["reactorEarthworkDays"] == 0


def test_reactor_line_of_sight_horizon_v029() -> None:
    # New and deliberate: a diagnostic only. The horizon between the reactor's core and the outpost over a
    # smooth Moon, Barth & Pike's 2.4 km for a crew member's eyes; no mass depends on it.
    base = simulate({})
    assert_rel(base["power"]["horizonKm"], math.sqrt(2 * 1_737_400 * 1.7) / 1000, 1e-12)
    assert_rel(base["power"]["horizonKm"], 2.430, 0.001)
    assert horizon_km(DEFAULTS) == base["power"]["horizonKm"]
    assert "outpost-beyond-horizon" not in warning_ids(base)
    # Beyond it the shield is still charged in full, and the plant is told so.
    far = simulate({"dSeparationKm": 3})
    beyond = [w for w in far["warnings"] if w["id"] == "outpost-beyond-horizon"]
    assert [w["severity"] for w in beyond] == ["info"]
    assert far["power"]["shieldMassKg"] == fission_shield_kg({**DEFAULTS, "dSeparationKm": 3}, far["power"]["fissionThermalW"] / 1000)
    # A reactor raised on its lander deck sees farther; a buried one sits at the surface whatever its height.
    assert_rel(simulate({"hReactorM": 4})["power"]["horizonKm"], 6.158, 0.001)
    assert simulate({"fissionSiting": "buried", "hReactorM": 4})["power"]["horizonKm"] == base["power"]["horizonKm"]
    # No mass moves with either height.
    raised = simulate({"hReactorM": 10, "hOutpostM": 20})
    assert raised["logistics"]["totalInfraMassKg"] == base["logistics"]["totalInfraMassKg"]
    # A solar plant has no reactor to see.
    assert simulate({"site": "polar", "craterSupply": "beam", "targetKgPerDay": 10, "kLaserKgPerKw": 5})["power"]["architecture"] == "solar"
    assert "outpost-beyond-horizon" not in warning_ids(simulate({"site": "polar", "craterSupply": "beam", "targetKgPerDay": 10, "dSeparationKm": 3, "kLaserKgPerKw": 5}))


def test_ac_transmission_v028() -> None:
    # New and deliberate: a three-phase AC cable, insulated for its peak voltage to ground, held to the same
    # peak as the DC line. The fixed mass per km is refitted to Mason's 3 kVac cable.
    # v0.30: with the converters at each end charged, AC is the default and DC the alternative.
    assert DEFAULTS["cableForm"] == "ac"
    dc = simulate({"cableForm": "dc"})
    ac = simulate({})
    assert_rel(ac["power"]["cableVoltageV"], DEFAULTS["VCableMaxV"] * 0.5 / math.sqrt(2 / 3), 1e-12)
    assert_rel(ac["power"]["cableVoltageV"], 4899, 0.001)
    assert_rel(ac["power"]["cableMassKg"], 1163, 0.001)  # v0.30: converters at each end of the cable, AC by default
    # Both lines lose the same share of the power they carry.
    for run, form in ((ac, "ac"), (dc, "dc")):
        params = {**DEFAULTS, "cableForm": form}
        carried_w = cable_input_kw(params, run["energy"]["gridPowerW"] / 1000 + DEFAULTS["PControlKw"]) * 1000
        assert_rel(run["power"]["cableLossW"] / carried_w, DEFAULTS["fCableLossPerKm"] * DEFAULTS["dSeparationKm"], 1e-12)
    assert_rel(ac["logistics"]["totalInfraMassKg"] / 1000, 51.75, 0.001)  # v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert_rel(dc["logistics"]["totalInfraMassKg"] / 1000, 58.31, 0.001)  # v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    # The same peak voltage to ground means the same insulation thickness on both lines.
    sent_kw = (dc["energy"]["gridPowerW"] + dc["power"]["cableLossW"]) / 1000
    assert_rel(
        cable_design({**DEFAULTS, "cableForm": "ac"}, sent_kw)["insulationM"],
        cable_design({**DEFAULTS, "cableForm": "dc"}, sent_kw)["insulationM"],
        1e-12,
    )
    assert_rel(simulate({"targetKgPerDay": 10000})["logistics"]["totalInfraMassKg"] / 1000, 454.1, 0.001)  # v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass
    # An unsupported form resets to the default and says so.
    reset = simulate({"cableForm": "hvdc"})
    assert reset["power"]["cableMassKg"] == ac["power"]["cableMassKg"]
    assert "param-clamped" in warning_ids(reset)


def test_cable_voltage_designed_for_its_power_v027() -> None:
    # New and deliberate: the cable's voltage minimizes conductor, insulation, and jacket mass for the
    # power it carries, capped at VCableMaxV, in place of v0.25's fixed 3 kV conductor.
    # v0.30: written for the DC line, which is no longer the default.
    dc = {**DEFAULTS, "cableForm": "dc"}
    base = simulate(dc)
    power = base["power"]
    assert power["cableVoltageV"] == DEFAULTS["VCableMaxV"] == 8000
    assert_rel(power["cableMassKg"], 760, 0.001)  # v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default
    sent_kw = cable_input_kw(dc, base["energy"]["gridPowerW"] / 1000 + DEFAULTS["PControlKw"])
    design = cable_design(dc, sent_kw)
    assert_rel(design["conductorKgPerKm"], 316.3, 0.001)  # v0.30: converters at each end of the cable, AC by default
    assert_rel(design["insulationKgPerKm"], 117.2, 0.001)  # v0.30: converters at each end of the cable, AC by default
    assert_rel(design["jacketKgPerKm"], 87.1, 0.001)  # v0.30: converters at each end of the cable, AC by default
    designed = design["conductorKgPerKm"] + design["insulationKgPerKm"] + design["jacketKgPerKm"]
    assert_rel(power["cableMassKg"], DEFAULTS["dSeparationKm"] * (DEFAULTS["kCableKgPerKm"] + designed), 1e-12)
    assert_rel(base["logistics"]["totalInfraMassKg"] / 1000, 58.31, 0.001)  # v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    # Below the cap a small plant's cable runs at its own optimum.
    assert cable_design(dc, 40)["voltageV"] < DEFAULTS["VCableMaxV"]
    # The cap binds a megawatt plant: uncapped it would run near 18 kV; at v0.25's 3 kV it is 3.3 times heavier.
    uncapped = simulate({**dc, "VCableMaxV": 30000})["power"]
    assert_rel(uncapped["cableVoltageV"], 18318, 0.001)  # v0.30: converters at each end of the cable, AC by default
    assert uncapped["cableMassKg"] < power["cableMassKg"]
    assert_rel(simulate({**dc, "VCableMaxV": 3000})["power"]["cableMassKg"], 2791, 0.001)  # v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default


def test_buried_fission_reactor_v026() -> None:
    # New and deliberate: a buried reactor's shield is FSP 2008's 1,676 kg emplaced shield, grown with
    # heat and independent of separation. Surface siting stays the default, and the default plant does not move.
    assert_rel(simulate({})["logistics"]["totalInfraMassKg"] / 1000, 51.75, 0.001)  # v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    buried = {"fissionSiting": "buried", "dSeparationKm": 0.1}
    base = simulate(buried)
    power = base["power"]
    assert_rel(power["shieldMassKg"], 4768, 0.001)  # v0.30: converters at each end of the cable, AC by default
    assert_rel(power["cableMassKg"], 114.9, 0.002)  # v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default
    assert_rel(power["cableLossW"] / 1000, 1.78, 0.01)  # v0.30: converters at each end of the cable, AC by default
    assert_rel(power["nuclearMassKg"] / 1000, 31.37, 0.001)  # v0.27: cable voltage designed for its power; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert_rel(base["logistics"]["totalInfraMassKg"] / 1000, 51.20, 0.001)  # v0.27: cable voltage designed for its power; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    # Separation no longer sizes the shield, so a buried reactor is lightest next to the outpost.
    heat_kw = power["fissionThermalW"] / 1000
    far = {**DEFAULTS, **buried, "dSeparationKm": 2}
    assert fission_shield_kg(far, heat_kw) == fission_shield_kg({**DEFAULTS, **buried}, heat_kw)
    assert base["logistics"]["totalInfraMassKg"] < simulate({**buried, "dSeparationKm": 0.5})["logistics"]["totalInfraMassKg"]
    # A 10 t/day plant saves most of its cable (20.7 t at v0.26's 3 kV; 3.7 t since v0.27).
    assert_rel(simulate({**buried, "targetKgPerDay": 10000})["logistics"]["totalInfraMassKg"] / 1000, 446.0, 0.001)  # v0.27: cable voltage designed for its power; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass
    # An unsupported siting resets to the surface and says so.
    reset = simulate({"fissionSiting": "underground"})
    assert reset["power"]["shieldMassKg"] == simulate({})["power"]["shieldMassKg"]
    assert "param-clamped" in warning_ids(reset)


def test_fission_shield_and_cable_with_separation_v025() -> None:
    # New and deliberate: the shield is Mason 2025's 1,370 kg at 1 km and goes as separation^-0.97,
    # and a cable to the outpost is charged by its length, with a conductor sized for its loss.
    base = simulate({})
    power = base["power"]
    assert_rel(power["shieldMassKg"], 3917, 0.001)  # v0.30: converters at each end of the cable, AC by default
    assert_rel(power["cableMassKg"], 1163, 0.001)  # v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default
    # v0.27 retired v0.25's fixed 3 kV conductor (2.026 kg per kW and km): the cable is designed at its cap.
    # v0.30: the cable carries what the reactor's converter sends, and loses 1.67% of it per km.
    sent_kw = cable_input_kw(DEFAULTS, base["energy"]["gridPowerW"] / 1000 + DEFAULTS["PControlKw"])
    assert cable_design(DEFAULTS, sent_kw)["voltageV"] == base["power"]["cableVoltageV"]
    assert_rel(power["cableLossW"] / (sent_kw * 1000), 0.0167, 1e-12)
    assert_rel(power["nuclearMassKg"] / 1000, 31.93, 0.001)  # v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert_rel(base["logistics"]["totalInfraMassKg"] / 1000, 51.75, 0.001)  # v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    # Half the separation nearly doubles the shield; the cable halves.
    near = simulate({"dSeparationKm": 0.5})["power"]
    assert_rel(near["shieldMassKg"] / power["shieldMassKg"], 2**0.97, 0.005)
    assert near["cableMassKg"] < power["cableMassKg"] / 2

    # The lightest separation falls with plant size, as Mason 2001's optimized separations do.
    # v0.27: with the cable designed for its power, about 1.75 km for the default plant (1.15 km at
    # v0.25's 3 kV), 1 km at 10 t/day (0.6 km), and 2 km at the pole (1.5 km).
    def landed(params: dict[str, float], km: float) -> float:
        return simulate({**params, "dSeparationKm": km})["logistics"]["totalInfraMassKg"]

    assert landed({}, 1.75) < min(landed({}, 1.25), landed({}, 2.25))
    assert landed({"targetKgPerDay": 10000}, 1) < min(landed({"targetKgPerDay": 10000}, 0.7), landed({"targetKgPerDay": 10000}, 1.4))
    assert landed({"site": "polar"}, 2) < min(landed({"site": "polar"}, 1.5), landed({"site": "polar"}, 2.5))


def test_brayton_optimum_pressure_ratio_and_radiator_span_v024() -> None:
    # New and deliberate: the cycle runs at its best pressure ratio, and the radiator
    # spans the gas cooler instead of sitting at the compressor inlet.
    cycle = brayton_cycle(DEFAULTS)
    assert_rel(cycle["pressureRatio"], 1.866, 0.001)
    assert_rel(cycle["coolerInletK"], 576.0, 0.001)
    held = brayton_cycle_at(DEFAULTS, 2.0)
    assert held["netWorkK"] / held["heatInK"] < cycle["netWorkK"] / cycle["heatInK"]
    assert radiator_temperatures_k(DEFAULTS) == pytest.approx((394.56, 521.2), rel=0.001)
    base = simulate({})
    assert_rel(base["power"]["radiatorEffectiveK"], 449.3, 0.001)
    assert_rel(base["power"]["radiatorM2"], 2037, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.30: converters at each end of the cable, AC by default
    assert_rel(base["power"]["radiatorMassKg"] / 1000, 9.164, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.30: converters at each end of the cable, AC by default
    rejected_w = (
        base["power"]["fissionThermalW"]
        - base["energy"]["gridPowerW"]
        - base["power"]["cableLossW"]
        - base["power"]["converterLossW"]
    )
    assert_rel(base["power"]["radiatorM2"] * radiator_flux_w_per_m2(DEFAULTS), rejected_w, 1e-9)
    # The lightest radiator cold end, against Mason 2006's 400 K and 380 K.
    def at(params: dict[str, float]) -> float:
        return simulate(params)["power"]["nuclearMassKg"]

    # v0.30: the refit's lighter reactor moves the optimum from near 414 K to near 420 K.
    # v0.42: the gas cooler from its effectiveness moves it to near 374 K, and 342 K with a 900 K reactor.
    assert at({"Tsink": 374}) < min(at({"Tsink": 360}), at({"Tsink": 388}))
    assert at({"Tsink": 400}) / at({"Tsink": 374}) < 1.015
    assert at({"Tsource": 900, "Tsink": 342}) < min(at({"Tsource": 900, "Tsink": 330}), at({"Tsource": 900, "Tsink": 355}))
    # A Stirling radiator still sits at its cold end.
    assert simulate({"fissionConverter": "stirling"})["power"]["radiatorEffectiveK"] == DEFAULTS["Tsink"]
    # A radiator loop that reaches its environment cannot reject heat.
    cold = simulate({"Tenv": 400})
    assert [w["severity"] for w in cold["warnings"] if w["id"] == "radiator-temperature"] == ["alarm"]


# v0.21 scales the shield with power and recalibrates the reactor and conversion
# masses; the v0.19 and v0.20 anchors pin the fission inputs they were written for.
V020_FISSION = {
    "kReactorKgPerKwt": 2.25,
    "kConversionKgPerKwe": 8.47,
    "nShield": 0,
    "bFissionScale": 1,
    "MshieldKg": 1676,
    **PRE_V030_TRANSMISSION,
}


def test_fission_defaults_calibrated_to_nasa_surface_brayton_v019() -> None:
    # New and deliberate: Mason 2006's design point, FSP's shield, Mason 2001's marginal slope.
    # v0.24: Brayton pressure ratio at its optimum, radiator over the gas span: the radiator spans the gas cooler, so with
    # the pinned v0.20 masses it moves from 3,124 m^2 and 12.09 t, the slope from 29.24 kg/kW,
    # the fission system from 30.63 t, and landed mass from 51.26 t. The design point holds.
    base = simulate(V020_FISSION)
    assert_rel(base["power"]["fissionThermalW"] / (base["energy"]["gridPowerW"] + base["power"]["cableLossW"]), 1 / 0.2630, 0.001)
    assert_rel(base["power"]["radiatorM2"], 1947, 0.001)  # v0.25: shield at its separation, cable to the outpost
    assert_rel(base["power"]["radiatorMassKg"] / 1000, 7.535, 0.001)  # v0.25: shield at its separation, cable to the outpost
    assert_rel(base["power"]["nuclearSpecificKgPerKw"], 24.62, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power
    assert_rel(base["power"]["nuclearMassKg"] / 1000, 27.81, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    assert_rel(base["logistics"]["totalInfraMassKg"] / 1000, 47.64, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    assert base["logistics"]["nMissions"] == 1

    # v0.19's disclosed 570 K optimum belonged to the fixed fraction of Carnot;
    # v0.20 replaced it with the Brayton cycle (see the v0.20 test).


def test_fission_efficiency_from_the_brayton_cycle_v020() -> None:
    # New and deliberate: Fuller 2010's components, a 5% loop pressure loss fitted to Mason 2006's 26.3%.
    # v0.24: Brayton pressure ratio at its optimum, radiator over the gas span: the 5.15% loss is refitted at the best pressure ratio, so
    # 26.27% becomes 26.30%, and Mason's unfitted 900/380 K point moves from 15.47% to 16.62% (15.6%).
    assert_rel(fission_efficiency(DEFAULTS), 0.2630, 0.001)
    assert_rel(fission_efficiency({**DEFAULTS, "Tsource": 900, "Tsink": 380}), 0.1662, 0.001)

    def at(tsink: float) -> float:
        return simulate({**V020_FISSION, "Tsink": tsink})["power"]["nuclearMassKg"]

    # The optimum moves from v0.19's 570 K to near 420 K, against Mason's 400 K.
    # v0.24: Brayton pressure ratio at its optimum, radiator over the gas span: it moves to near 414 K, and a 570 K radiator
    # costs less than the 3 times v0.20 charged, since the radiator now runs warmer than its cold end.
    # v0.42: with the gas cooler from its effectiveness, near 390 K.
    assert at(390) < at(375)
    assert at(390) < at(405)
    assert at(570) > 1.8 * at(390)
    assert_rel(at(420) / 1000, 28.13, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    dead = simulate({**V020_FISSION, "Tsink": 650})
    assert dead["power"]["architecture"] == "solar"
    assert [w["severity"] for w in dead["warnings"] if w["id"] == "fission-no-net-work"] == ["caution"]
    assert "fission-no-net-work" not in warning_ids(simulate(V020_FISSION))


# v0.19 calibrated the fission defaults to Mason 2006/2001 and NASA FSP. The v0.17
# and v0.18 anchors pin the fission inputs they were written for, so what they test holds.
# Their model was 27.5% of efficiency, a fixed 0.55 of Carnot at 1200/600 K, with the radiator
# at the sink temperature: since v0.24 that is exactly the Stirling converter's model.
V018_FISSION = {
    "fissionConverter": "stirling",
    "fCarnotStirling": 0.55,
    "Tsource": 1200,
    "Tsink": 600,
    "MshieldKg": 1500,
    "kReactorKgPerKwt": 3.87,
    "kConversionKgPerKwe": 13.93,
    "kConversionStirlingKgPerKwe": 13.93,
    "nShield": 0,
    "bFissionScale": 1,
    **PRE_V030_TRANSMISSION,
    "bStirlingScale": 1,
}


def test_fission_radiator_charged_by_its_area_v017() -> None:
    # New and deliberate: alphaSpecific 30 -> 28 kg/kW plus kRadiatorKgPerM2 per m^2 of radiator.
    base = simulate(V018_FISSION)
    assert_rel(base["power"]["radiatorM2"], 537.1, 0.001)  # v0.25: shield at its separation, cable to the outpost
    assert_rel(base["power"]["radiatorMassKg"] / 1000, 2.079, 0.001)  # v0.25: shield at its separation, cable to the outpost
    assert_rel(base["power"]["nuclearSpecificKgPerKw"], 30.49, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power
    assert_rel(base["power"]["nuclearMassKg"] / 1000, 33.70, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    assert_rel(base["logistics"]["totalInfraMassKg"] / 1000, 53.52, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    # The 400 K case's 7.4 t radiator and 33.18 t fission system belonged to the
    # fixed fraction of Carnot; v0.20 retired them. A colder radiator is still charged by its area.
    cold = simulate({**V018_FISSION, "Tsink": 400})
    assert cold["power"]["radiatorM2"] > base["power"]["radiatorM2"]
    assert_rel(cold["power"]["radiatorMassKg"], 3.87 * cold["power"]["radiatorM2"], 1e-12)


def test_fission_reactor_charged_on_its_heat_v018() -> None:
    # New and deliberate: alphaSpecific split into reactor per kWt and conversion per kWe.
    base = simulate(V018_FISSION)
    assert_rel(base["power"]["fissionThermalW"] / 1e6, 3.815, 0.001)  # v0.25: shield at its separation, cable to the outpost
    assert_rel(V018_FISSION["kReactorKgPerKwt"] * base["power"]["fissionThermalW"] / 1e6, 14.76, 0.001)  # v0.25: shield at its separation, cable to the outpost
    assert_rel(base["power"]["nuclearMassKg"] / 1000, 33.70, 0.001)  # v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable
    for run in (base, simulate({**V018_FISSION, "Tsink": 400})):
        kw = run["energy"]["gridPowerW"] / 1000
        # v0.25: conversion on the sent power, which covers the cable's loss.
        # v0.27: the cable leaves the slope and is charged on its own.
        sent_kw = kw + run["power"]["cableLossW"] / 1000
        slope = (
            V018_FISSION["kReactorKgPerKwt"] * (run["power"]["fissionThermalW"] / 1000) / kw
            + V018_FISSION["kConversionKgPerKwe"] * sent_kw / kw
            + 3.87 * run["power"]["radiatorM2"] / kw
        )
        assert_rel(run["power"]["nuclearSpecificKgPerKw"], slope, 1e-9)

    # The 520 K optimum belonged to the fixed fraction of Carnot; v0.20 retired it.


def test_sizing_the_plant_to_its_refuelling_demand_v016() -> None:
    # New and deliberate: size_to_demand finds the smallest target at which every
    # component the plant makes meets the lander's demand; simulate() does not change.
    crew = {"refuelDemand": "lander"}
    crew_size = size_to_demand(crew)
    assert_rel(crew_size["targetKgPerDay"], 111.14, 0.001)
    crew_sized = simulate({**crew, "targetKgPerDay": crew_size["targetKgPerDay"]})
    assert_rel(crew_sized["logistics"]["totalInfraMassKg"] / 1000, 15.96, 0.001)  # v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert_rel(crew_sized["campaign"]["returnRatio"], 0.9107, 0.001)  # v0.21: shield scales with power; v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.31: four power strings, each with its fixed mass
    assert crew_sized["campaign"]["paysBackInCampaign"] is False
    polar = {"site": "polar", "chiIce": 0.05, "polarProduct": "propellant", "refuelDemand": "lander"}
    polar_size = size_to_demand(polar)
    assert polar_size["limitedBy"] == "hydrogen"
    assert_rel(polar_size["targetKgPerDay"], 166.71, 0.001)
    polar_sized = simulate({**polar, "targetKgPerDay": polar_size["targetKgPerDay"]})
    assert_rel(polar_sized["logistics"]["totalInfraMassKg"] / 1000, 22.64, 0.001)  # v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.25: shield at its separation, cable to the outpost; v0.27: cable voltage designed for its power; v0.28: cable fixed mass refitted to Mason's 3 kVac cable; v0.30: converters at each end of the cable, AC by default; v0.31: four power strings, each with its fixed mass; v0.32: Stirling fraction of Carnot with temperature, string masses refit
    assert_rel(polar_sized["campaign"]["returnRatio"], 1.0263, 0.001)  # v0.21: shield scales with power; v0.24: Brayton pressure ratio at its optimum, radiator over the gas span; v0.31: four power strings, each with its fixed mass
    assert polar_sized["campaign"]["paybackDays"] == polar_sized["campaign"]["campaignEndDay"]
    assert simulate(polar)["campaign"]["paysBackInCampaign"] is False
    busy = {**polar, "sortiesPerYear": 20}
    busy_sized = simulate({**busy, "targetKgPerDay": size_to_demand(busy)["targetKgPerDay"]})
    assert_rel(busy_sized["production"]["targetKgPerDay"], 3334.3, 0.001)
    assert busy_sized["logistics"]["nMissions"] == 3
    assert_rel(busy_sized["campaign"]["returnRatio"], 5.323, 0.001)  # v0.19: fission calibrated to Mason and FSP; v0.21: shield scales with power; v0.22: fission economy of scale; v0.25: shield at its separation, cable to the outpost
    assert busy_sized["campaign"]["netLeoMassKg"] > simulate(busy)["campaign"]["netLeoMassKg"]


def test_initial_overburden_strip_runs_alongside_commissioning_v015() -> None:
    # New and deliberate: the default strips finish inside commissioning.
    polar = simulate({"site": "polar", "chiIce": 0.05})
    assert_rel(polar["excavation"]["initialStripDays"], 11.54, 0.001)
    assert polar["campaign"]["firstProductDay"] == DEFAULTS["commissioningDays"]
    assert simulate({})["excavation"]["initialStripDays"] == 0
    basalt = simulate({"equatorialProcess": "ilmenite", "ilmFeed": "basalt", "stripAheadDays": 90})
    assert_rel(basalt["campaign"]["firstProductDay"], 47.09, 0.001)
    assert_rel(basalt["campaign"]["paybackDays"], 262.7, 0.001)
    nasa = simulate({
        "site": "polar", "chiIce": 0.05, "polarProduct": "propellant", "targetKgPerDay": 67.26,
        "plantAvailability": 0.611, "commissioningDays": 2, "stripAheadDays": 223,
    })
    assert_rel(nasa["campaign"]["firstProductDay"], 49.04, 0.001)


def test_dust_on_the_solar_arrays_v037() -> None:
    # Deliberate: natural dust at Chang'e-3's rate is on by default; landings are off.
    beams = {"site": "polar", "chiIce": 0.05, "craterSupply": "beam"}
    polar = simulate(beams)
    assert_rel(polar["power"]["arrayDustTransmittance"], 0.9585, 0.001)
    assert_rel(polar["power"]["solarMassKg"] / 1000, 305.5, 0.001)
    assert_rel(simulate({})["power"]["solarMassKg"] / 1000, 748.7, 0.001)
    landings = {**beams, "nDustLandingsPerYear": 2}
    assert_rel(simulate(landings)["power"]["arrayDustTransmittance"], 0.534, 0.002)
    assert_rel(simulate({**landings, "dustCleanYears": 1})["power"]["arrayDustTransmittance"], 0.882, 0.002)
    padded = simulate({**landings, "nLandingPads": 1})
    assert padded["power"]["arrayDustMgCm2"] == polar["power"]["arrayDustMgCm2"]


def test_night_storage_and_laser_beaming_at_nasas_designs_v033() -> None:
    # Deliberate: the round trip falls from 60% to 38%, the beam from 24% to 17% end to end,
    # and the lasers and receivers are charged for the first time.
    # v0.37: without the dust that v0.37 adds.
    clean = {"dustNaturalMgCm2Yr": 0, "craterSupply": "beam"}
    equatorial = simulate(clean)
    assert_rel(equatorial["power"]["solarMassKg"] / 1000, 745.3, 0.001)
    assert equatorial["power"]["beamHardwareKg"] == 0
    polar = simulate({**clean, "site": "polar", "chiIce": 0.05})
    assert_rel(polar["power"]["solarMassKg"] / 1000, 302.6, 0.001)
    assert_rel(polar["power"]["beamHardwareKg"] / 1000, 174.9, 0.001)
    assert polar["power"]["beamLinks"] == 549
    assert_rel(polar["power"]["nuclearMassKg"] / 1000, 11.14, 0.001)
    pilot = simulate({**clean, "site": "polar", "chiIce": 0.05, "targetKgPerDay": 10})
    assert pilot["power"]["architecture"] == "nuclear"
    assert_rel(pilot["power"]["solarMassKg"], 3026, 0.001)
    beamed = simulate({"site": "polar", "chiIce": 0.05, "craterSupply": "beam", "targetKgPerDay": 10, "kLaserKgPerKw": 5})
    assert beamed["power"]["architecture"] == "solar"
    assert "beam-links" in warning_ids(beamed)
    assert "beam-links" not in warning_ids(pilot)


def test_polar_plant_on_the_ridge_fed_by_tankers_v043() -> None:
    # New and deliberate: the crater stays the default, and nothing about it moves.
    crater = simulate({"site": "polar", "chiIce": 0.05})
    assert crater["ridgePlant"] is None
    base = {"site": "polar", "chiIce": 0.05, "polarLayout": "ridge"}
    cable = simulate(base)
    assert cable["ridgePlant"]["tankerCount"] == 3
    assert_rel(cable["ridgePlant"]["tankerMassKg"], 896.3, 0.001)
    assert_rel(crater["logistics"]["totalInfraMassKg"] / 1000, 23.06, 0.001)
    assert_rel(cable["logistics"]["totalInfraMassKg"] / 1000, 35.39, 0.001)
    assert_rel(simulate({**base, "minePower": "reactor"})["logistics"]["totalInfraMassKg"] / 1000, 28.76, 0.001)
    assert_rel(simulate({**base, "minePower": "beam"})["logistics"]["totalInfraMassKg"] / 1000, 136.8, 0.001)
    assert_rel(simulate({"site": "polar", "chiIce": 0.05, "craterSupply": "beam"})["power"]["solarMassKg"] / 1000, 305.5, 0.001)
    assert_rel(cable["power"]["solarMassKg"] / 1000, 87.47, 0.001)
    assert simulate({**base, "dTankerRouteKm": 50})["ridgePlant"]["tankerCount"] == 7
    # The fleet sites the mine's own reactor too, even under a solar ridge.
    bermed = simulate({**base, "minePower": "reactor", "fissionSiting": "berm", "targetKgPerDay": 10})
    assert bermed["power"]["architecture"] == "solar"
    assert bermed["ridgePlant"]["mineReactorEarthworkKg"] == bermed["power"]["reactorEarthworkKg"]
    assert bermed["excavation"]["reactorEarthworkDays"] > 30


def test_production_trains_start_as_they_land_v044() -> None:
    # New and deliberate: one train is the undivided plant, and nothing about it moves.
    base = {"site": "ridge", "landerPayloadKg": 12_000}
    one = simulate(base)["campaign"]
    eight = simulate({**base, "nPlantTrains": 8})["campaign"]
    assert one["trainStartDays"] == [one["firstProductDay"]]
    assert_rel(one["paybackDays"], 789, 0.001)
    assert_rel(eight["firstProductDay"], 395, 0.001)
    assert_rel(eight["paybackDays"], 636.3, 0.001)
    assert_rel(eight["returnRatio"], 9.284, 0.001)
    # Digging cannot be hurried: a plant held up by its strip gains nothing.
    stripped = {"site": "polar", "stripAheadDays": 365, "commissioningDays": 0}
    assert_rel(simulate({**stripped, "nPlantTrains": 5})["campaign"]["paybackDays"], simulate(stripped)["campaign"]["paybackDays"], 1e-9)


def test_cargo_hauled_down_on_lunar_propellant_v045() -> None:
    # New and deliberate: landers used once are the default, and nothing about them moves.
    hauled = {"site": "ridge", "landerPayloadKg": 12_000, "nPlantTrains": 8, "deliveryLander": "refuelled"}
    assert simulate({**hauled, "deliveryLander": "expendable"})["haul"] is None
    alone = simulate(hauled)["haul"]
    assert_rel(alone["leoPerLandedKg"], 5.988, 0.001)
    assert_rel(alone["leoSavedPerProductKg"], 4.878, 0.001)
    crew = simulate({**hauled, "refuelDemand": "lander"})
    assert_rel(crew["campaign"]["paybackDays"], 1855, 0.001)
    assert_rel(crew["haul"]["netLeoGainKg"], 297_551, 0.001)
    ice = simulate({"site": "polar", "polarProduct": "propellant", "deliveryLander": "refuelled"})
    assert_rel(ice["haul"]["leoSavedPerProductKg"], 6.013, 0.001)


def test_each_soil_brings_its_own_oxides_heat_yield_and_efficiency_v046() -> None:
    ridge = simulate({"site": "ridge"})
    mare = simulate({"site": "ridge", "soilType": "lowTiMare"})
    assert simulate({})["electrolysis"]["soil"] == "lowTiMare"
    assert ridge["electrolysis"]["soil"] == "highlands"
    assert simulate({"soilType": "bogus"})["electrolysis"]["soil"] == "lowTiMare"
    assert_rel(ridge["electrolysis"]["xO2Effective"], 0.3684, 1e-9)
    assert_rel(ridge["electrolysis"]["currentEfficiency"], 0.8156, 1e-9)
    assert ridge["production"]["regolithKgPerDay"] < 0.75 * mare["production"]["regolithKgPerDay"]
    assert_rel(ridge["electrolysis"]["shellLossW"] / mare["electrolysis"]["shellLossW"], 1.163, 1e-9)
    assert_rel(ridge["energy"]["secTotal_kWhPerKg"], 24.96, 0.001)
    assert_rel(simulate({"site": "ridge", "fExtract": 0.31})["electrolysis"]["xO2Effective"], 0.1842, 1e-9)
    assert simulate({"oxideFeO": 0.05})["energy"] == simulate({})["energy"]
    assert simulate({"site": "polar", "soilType": "highlands"})["energy"] == simulate({"site": "polar"})["energy"]


def test_the_ground_at_each_site_is_as_warm_as_diviner_measured_it_v047() -> None:
    for ridge, (mean, warmest, coldest) in RIDGE_TEMPERATURES.items():
        site = {"site": "ridge", "ridgeLocation": ridge}
        assert coldest < mean < warmest
        assert simulate({**site, "Tambient": 390, "Tsurface": 100})["energy"] == simulate(site)["energy"]
        profile = simulate(site)["power"]["siteProfile"]
        assert (profile["minimumSurfaceTemperatureK"], profile["maximumSurfaceTemperatureK"]) == (coldest, warmest)
    assert_rel(simulate({"site": "ridge"})["energy"]["secTotal_kWhPerKg"], 24.98, 0.0005)
    assert simulate({"Tpsr": 100})["energy"] == simulate({})["energy"]
    propellant = {"site": "polar", "polarProduct": "propellant"}
    _, lox, lh2 = [tank["qLeakW"] for tank in simulate(propellant)["cryo"]["inventories"]]
    assert lox == DEFAULTS["qStrutW"]
    assert_rel(lh2, 5.8, 0.02)
    assert simulate({**propellant, "polarLayout": "ridge"})["cryo"]["inventories"][2]["qLeakW"] > 30 * lh2


def test_icy_soil_warms_on_the_heat_capacity_measured_for_apollo_soil_v047() -> None:
    assert_rel(cold_soil_mean_cp(40, 263), 419.86, 1e-4)
    lean = simulate({"site": "polar", "chiIce": 0.01})["thermal"]
    assert_rel((lean["secSub_JPerKg"] + lean["heaterLoss_JPerKg"]) / J_PER_KWH, 15.57, 0.001)


def test_the_mare_near_four_apollo_landings_brings_its_own_soil_and_night_v051() -> None:
    expected = {
        "apollo-11": (355, "highTiMare", 52.1, 86.2, 759.8),
        "apollo-12": (355, "lowTiMare", 51.8, 218.7, 750.8),
        "apollo-15": (380, "lowTiMare", 51.8, 227.3, 805.2),
        "apollo-17": (384, "highTiMare", 52.1, 73.3, 823.8),
    }
    assert set(MARE_SITES) == set(expected)
    for place, (night, soil, molten_t, ilmenite_t, solar_t) in expected.items():
        molten = simulate({"mareLocation": place})
        assert molten["electrolysis"]["soil"] == soil
        assert molten["power"]["siteNightHours"] == night
        assert_rel(molten["logistics"]["totalInfraMassKg"] / 1000, molten_t, 0.001)
        assert_rel(molten["power"]["solarMassKg"] / 1000, solar_t, 0.001)
        grade = MARE_SITES[place]["fIlmenite"]
        ilmenite = simulate({"mareLocation": place, "equatorialProcess": "ilmenite", "fIlmenite": grade})
        assert_rel(ilmenite["logistics"]["totalInfraMassKg"] / 1000, ilmenite_t, 0.001)
        assert simulate({"site": "ridge", "mareLocation": place}) == simulate({"site": "ridge"})


def test_a_named_ridges_shadows_come_in_their_real_order_v048() -> None:
    expected = {"connecting-ridge": 320.5, "shackleton-rim": 278.6, "peak-near-shackleton": 516.8, "de-gerlache-rim": 561.0, "leibnitz-beta": 745.2, "malapert-massif": 591.1}
    for ridge, tonnes in expected.items():
        power = simulate({"site": "ridge", "ridgeLocation": ridge})["power"]
        assert_rel(power["solarMassKg"] / 1000, tonnes, 0.001)
        spans = RIDGE_SPANS[ridge]
        assert sum(hours for hours, _ in spans) == RIDGE_LIGHT[ridge]["hours"]
        assert walk_store(spans, power["solarArrayRatio"], DEFAULTS["etaRoundTrip"])[0] == power["solarStorageHours"]
    points = simulate_timeseries({"site": "ridge"})["points"]
    assert_rel(points[-1]["tHours"], 709, 1e-9)
    assert points[1]["sunFromEarthDeg"] < points[0]["sunFromEarthDeg"]


def test_crater_ice_is_lcross_with_its_error_v049() -> None:
    base = simulate({"site": "polar"})
    lean = simulate({"site": "polar", "chiIce": 0.027})
    assert_rel(base["logistics"]["totalInfraMassKg"] / 1000, 22.1, 0.005)
    assert_rel(lean["logistics"]["totalInfraMassKg"] / 1000, 30.7, 0.005)
    assert_rel(base["excavation"]["leanIceOutputFraction"], 0.027 / 0.056, 1e-12)
    assert simulate({})["excavation"]["leanIceOutputFraction"] is None


def test_the_crater_plants_solar_power_by_cable_v052() -> None:
    # Deliberate: the crater's solar option comes down a cable by default; the landed plant runs on fission and stays.
    cable = simulate({"site": "polar"})
    beam = simulate({"site": "polar", "craterSupply": "beam"})
    assert cable["power"]["architecture"] == "nuclear"
    assert cable["logistics"]["totalInfraMassKg"] == beam["logistics"]["totalInfraMassKg"]
    assert_rel(beam["power"]["solarMassKg"] / 1000, 292.4, 0.001)
    assert_rel(cable["power"]["solarMassKg"] / 1000, 95.51, 0.001)
    assert_rel(cable["power"]["craterCableKg"] / 1000, 14.86, 0.001)
    assert_rel(cable["power"]["pCritW"] / 1000, 0.7180, 0.001)
    assert cable["power"]["beamHardwareKg"] == 0
    assert beam["power"]["craterCableKg"] == 0
    assert simulate({"site": "polar", "dCraterCableKm": 20})["power"]["pCritW"] == 0
    for params in ({"polarLayout": "ridge", "site": "polar"}, {"site": "ridge"}, {}):
        assert simulate({**params, "craterSupply": "beam", "dCraterCableKm": 4}) == simulate(params)


def test_batteries_and_a_fuel_cell_split_into_machinery_and_tanks_v053() -> None:
    # Deliberate: the fuel cell's solar option gets lighter at every default site; the landed plants run on fission and stay.
    for site, cell_t, battery_t in (("equatorial", 748.7, 3052.1), ("polar", 95.51, 305.7), ("ridge", 320.5, 896.3)):
        cell = simulate({"site": site})
        battery = simulate({"site": site, "storageType": "battery"})
        assert_rel(cell["power"]["solarMassKg"] / 1000, cell_t, 0.001)
        assert_rel(battery["power"]["solarMassKg"] / 1000, battery_t, 0.001)
        assert battery["logistics"]["totalInfraMassKg"] == cell["logistics"]["totalInfraMassKg"]


def test_several_reactors_spares_and_near_term_masses_v054() -> None:
    # Deliberate: new choices only; one megawatt-class reactor is still the default and no landed mass moves.
    for site, one, two, spare, two_and_spare, near in (
        ("equatorial", 31.92, 38.70, 63.85, 58.05, 48.80),
        ("polar", 10.80, 15.38, 21.60, 23.07, 19.15),
        ("ridge", 32.90, 39.76, 65.81, 59.63, 50.00),
    ):
        for patch, tonnes in (
            ({}, one),
            ({"nReactors": 2}, two),
            ({"nReactorsSpare": 1}, spare),
            ({"nReactors": 2, "nReactorsSpare": 1}, two_and_spare),
            ({"fissionMassBasis": "nearTerm"}, near),
        ):
            assert_rel(simulate({"site": site, **patch})["power"]["nuclearMassKg"] / 1000, tonnes, 0.001)
    eleven = simulate({"fissionMassBasis": "nearTerm", "nReactors": 11})
    assert_rel(eleven["power"]["nuclearMassKg"] / 1000, 152.96, 0.001)
    assert eleven["logistics"]["nMissions"] == 3
    assert simulate({"nReactors": 2.9})["power"] == simulate({"nReactors": 2})["power"]
    assert simulate({"fissionConverter": "stirling"})["power"]["stirlingUnits"] == 52


def test_an_imported_profile_is_sized_for_its_long_ramps_and_its_dimmest_light() -> None:
    def sized(*points: tuple[float, float]) -> dict:
        data = json.dumps({"name": "ramp", "points": [{"hour": hour, "illumination": light} for hour, light in points]})
        return simulate({"site": "ridge", "ridgeLocation": "manual", "polarProfileMode": "profile", "polarProfileData": data})["power"]

    ramp = sized((0, 0), (350, 1), (700, 0))
    assert_rel(ramp["solarStorageHours"], 350 / ramp["solarArrayRatio"], 0.01)
    dim = sized((0, 0.01), (100, 0.01))
    assert_rel(dim["solarArrayRatio"], 100, 1e-6)
    assert dim["solarStorageHours"] < 1e-3
    mixed = sized((0, 1), (1000, 1), (1000.001, 0.01), (6000, 0.01))
    assert_rel(mixed["solarArrayRatio"], 100, 1e-6)
    assert mixed["solarStorageHours"] < 1e-2
    dark = sized((0, 0), (100, 0))
    assert dark["solarArrayRatio"] > 1e6
    assert dark["architecture"] == "nuclear"


def test_solar_can_win_a_band_in_the_middle_beside_a_crater_cable() -> None:
    case = {"site": "polar", "craterSupply": "cable", "fissionMassBasis": "nearTerm"}
    heavy = simulate({**case, "nReactors": 2, "SEreactants": 2000, "Rarray": 5, "mNearBraytonKg": 8000})
    assert_rel(heavy["power"]["pCritW"], 178768.21395342697, 1e-6)
    assert simulate(case)["power"]["pCritW"] == 0


def test_metal_and_tailings_put_to_use() -> None:
    plain = simulate({})
    used = simulate({"metalUsedKgPerYear": 20000})
    assert_rel(plain["metal"]["madeKgPerDay"], 1282, 0.001)
    assert plain["campaign"]["metalLeoSavedKgPerYear"] == 0
    assert_rel(used["metal"]["shopMassKg"], 608.8, 0.001)
    assert_rel(used["campaign"]["metalLeoSavedKgPerYear"], 5000 * used["campaign"]["leoMassPerLandedKg"], 1e-9)
    assert used["campaign"]["paybackDays"] < plain["campaign"]["paybackDays"]
    assert simulate({"site": "polar", "metalUsedKgPerYear": 20000})["metal"]["byMetal"] == []
    works = {"sitePrepTiming": "alongside", "nLandingZones": 2, "tHabitatCoverM": 2.5, "equatorialProcess": "ilmenite"}
    assert_rel(simulate(works)["sitePrep"]["days"], 542.6, 0.001)
    heaped = simulate({**works, "fillSource": "tailings"})["sitePrep"]
    assert_rel(heaped["days"], 273.3, 0.001)
    assert_rel(heaped["movedKg"], heaped["zoneCutKg"], 1e-9)
    ridge = {**works, "site": "polar", "polarLayout": "ridge"}
    assert simulate({**ridge, "fillSource": "tailings"})["sitePrep"]["tailingsFillKg"] == 0


def test_dose_behind_the_habitat_cover() -> None:
    """v0.58: a little regolith stops solar storms, and only metres stop cosmic rays."""
    bare = simulate({})["dose"]
    assert bare["bareMSvPerYear"] == pytest.approx(306.6, rel=1e-12)
    assert bare["stormMGyEq"] > 250
    thin = simulate({"tHabitatCoverM": 0.15})["dose"]
    assert thin["stormMGyEq"] == 54
    assert simulate({"tHabitatCoverM": 0.65})["dose"]["coverMSvPerYear"] > thin["coverMSvPerYear"]
    deep = simulate({"tHabitatCoverM": 2.5})["dose"]
    assert deep["coverMSvPerYear"] == pytest.approx(106.0325, rel=1e-9)
    assert deep["crewMSvPerYear"] == pytest.approx(106.0325 * 144 / 168 + 306.6 * 24 / 168, rel=1e-12)
    never_out = simulate({"tHabitatCoverM": 5, "hoursOutsidePerWeek": 0})["dose"]
    assert never_out["crewMSvPerYear"] == never_out["coverMSvPerYear"]


def test_metal_pays_back_between_sorties() -> None:
    """v0.57: metal that outearns the spares clears the spend before the next sortie."""
    campaign = simulate({"refuelDemand": "lander", "metalUsedKgPerYear": 200000, "fMetalSubstitution": 1})["campaign"]
    assert campaign["paybackDays"] == pytest.approx(191.39, rel=1e-4)


def test_haul_energy_and_road_v059() -> None:
    """v0.59: driving follows the haul, and a road saves a share of it for landed machinery."""
    plain = simulate({})["excavation"]
    assert plain["miningJPerKg"] == 10100
    assert plain["driveJPerKg"] == pytest.approx(2634.17, rel=1e-5)
    far = simulate({"haulDistanceM": 1000})
    assert far["excavation"]["miningJPerKg"] - 10100 == pytest.approx(9 * plain["driveJPerKg"], rel=1e-9)
    road = simulate({"haulDistanceM": 1000, "haulRoad": "graded"})
    assert road["excavation"]["driveJPerKg"] == pytest.approx(0.85 * far["excavation"]["driveJPerKg"], rel=1e-9)
    assert road["sitePrep"]["roadDays"] == pytest.approx(3.994, rel=1e-3)
    assert {"subsystem": "haul road machinery", "massKg": 3020} in road["logistics"]["manifest"]
