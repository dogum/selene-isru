from __future__ import annotations

import json
import math
from pathlib import Path

import pytest

from selene_isru import (
    beam_capture,
    beam_efficiency,
    beam_hardware,
    cable_design,
    cable_input_kw,
    cable_mass_kg,
    converter_efficiencies,
    fission_efficiency,
    fission_shield_kg,
    horizon_km,
    landing_dust_mg_cm2,
    landing_pad_design,
    landing_zone_geometry,
    reactor_earthwork_kg,
    sortie_propellant_kg,
    line_efficiency,
    nuclear_mass_at_kwe,
    radiator_flux_w_per_m2,
    radiator_m2_per_kw,
    shield_mass_kg,
    simulate,
)
from selene_isru.modules.site_profile import RIDGE_SUNLIGHT
from selene_isru.constants import DEFAULTS, PARAM_META, SOILS, c
from selene_isru.modules.electrolysis import sec_elec_j_per_kg
from selene_isru.modules.power import brayton_cycle_at, cable_link, conversion_kg_per_kwe, night_store, terrain_clear_km
from selene_isru.modules.thermal import sec_sub_j_per_kg

ROOT = Path(__file__).resolve().parents[2]
SUITE = json.loads((ROOT / "packages" / "engine" / "test" / "fixtures" / "external-benchmarks.json").read_text(encoding="utf-8"))
J_PER_KWH = 3_600_000


def conversion_with_cooling(converter: str) -> float:
    """Conversion and power management at the scaling reference, the converters' own radiators included [kg per generated kWe]."""
    params = {**DEFAULTS, "fissionConverter": converter}
    power = simulate(params)["power"]
    sent_kw = power["fissionThermalW"] / 1000 * fission_efficiency(params)
    return conversion_kg_per_kwe(params, params["QscaleRefKwt"]) + power["converterRadiatorKg"] / sent_kw


def item(benchmark_id: str) -> dict:
    return next(row for row in SUITE["benchmarks"] if row["id"] == benchmark_id)


def assert_benchmark(actual: float, benchmark_id: str) -> None:
    row = item(benchmark_id)
    assert actual == pytest.approx(row["expected"], rel=row["relativeTolerance"])


def test_faraday_anchor() -> None:
    row = item("faraday-o2-default")
    assert_benchmark(sec_elec_j_per_kg(row["inputs"]["cellVoltageV"], row["inputs"]["currentEfficiency"]) / J_PER_KWH, row["id"])


@pytest.mark.parametrize("benchmark_id", ["polar-sublimation-5wt", "polar-sublimation-0p5wt"])
def test_sublimation_anchors(benchmark_id: str) -> None:
    row = item(benchmark_id)
    values = row["inputs"]
    assert_benchmark(sec_sub_j_per_kg(values["iceMassFraction"], values["regolithHeatCapacity"], values["startTemperatureK"], values["sublimationTemperatureK"]) / J_PER_KWH, benchmark_id)


def test_site_profile_anchor_and_open_mli_status() -> None:
    expected = item("shackleton-rim-profile")["expected"]
    assert DEFAULTS["polarIlluminationFraction"] == expected["illuminationFraction"]
    assert DEFAULTS["polarLongestShadowHours"] == expected["longestShadowHours"]
    assert item("mli-layer-density-units")["kind"] == "open"


def test_polar_defaults_inside_best_site_darkness_range() -> None:
    expected = item("connecting-ridge-best-site")["expected"]
    ground = item("mazarico-2011-ridge-sunlight")["expected"]
    for ridge, (fraction, _hours) in RIDGE_SUNLIGHT.items():
        assert ground[ridge] + 0.05 < fraction < min(ground[ridge] + 0.12, expected["illuminationFraction10m"])
    assert DEFAULTS["polarLongestShadowHours"] <= expected["longestDarknessDaysMax"] * 24
    assert DEFAULTS["polarIlluminationFraction"] < expected["illuminationFraction2m"]


def test_molten_regolith_reactor_tracks_the_mit_study_across_sizes() -> None:
    i = item("schreiner-2015-mre-reactor")["inputs"]

    def plant(kg_per_year: float) -> dict:
        return simulate({"soilType": "highTiMare", "targetKgPerDay": kg_per_year / i["operatingDaysPerYear"]})

    for size, mass in zip(i["massKgPerYear"], i["massKg"], strict=True):
        run = plant(size)
        assert run["electrolysis"]["reactorCount"] == 1
        landed = next(row for row in run["logistics"]["manifest"] if row["subsystem"] == "reactor/plant")
        assert landed["massKg"] == pytest.approx(mass, rel=0.03)
    for size, loss in zip(i["lossKgPerYear"], i["shellLossKw"], strict=True):
        assert plant(size)["electrolysis"]["shellLossW"] / 1000 == pytest.approx(loss, rel=0.04)
    for size, kwh in zip(i["energyKgPerYear"], i["reactorKwhPerKg"], strict=True):
        run = plant(size)
        cell = run["electrolysis"]
        per_kg = (cell["secElec_JPerKg"] + cell["secThermal_JPerKg"]) / 3.6e6
        per_kg += cell["shellLossW"] * 24 / 1000 / run["production"]["o2KgPerDay"]
        assert per_kg == pytest.approx(kwh, rel=0.05)
    highlands = simulate({"soilType": "highlands", "targetKgPerDay": 10_000 / i["operatingDaysPerYear"]})
    assert highlands["electrolysis"]["shellLossW"] / 1000 == pytest.approx(i["highlandsShellLossKw"], rel=0.04)


def test_moon_base_soil_is_close_to_what_chandrayaan_3_measured() -> None:
    measured = item("chandrayaan-3-2024-highland-soil")["inputs"]
    soil = SOILS["highlands"]
    assert soil["oxideAl2O3"] == pytest.approx(measured["al2o3"], abs=0.02)
    assert soil["oxideFeO"] + soil["oxideMgO"] == pytest.approx(measured["feoPlusMgo"], abs=0.02)


def test_polar_extraction_calibration_reproduces_nasa_baseline() -> None:
    row = item("kleinhenz-paz-2020-polar-water")
    result = simulate({"site": "polar", **row["inputs"]})
    thermal = result["thermal"]
    heater_power_kw = (thermal["secSub_JPerKg"] + thermal["heaterLoss_JPerKg"]) * row["inputs"]["targetKgPerDay"] / 86_400 / 1000
    assert thermal["extractorMassKg"] == pytest.approx(row["expected"]["extractorMassKg"], rel=row["relativeTolerance"])
    assert heater_power_kw == pytest.approx(row["expected"]["heaterPowerKW"], rel=row["relativeTolerance"])


def test_extractor_heat_need_fits_inside_nasa_auger_dryer() -> None:
    row = item("collins-2023-auger-dryer-heat")
    i = row["inputs"]
    need_kw = (
        sec_sub_j_per_kg(i["iceMassFraction"], i["regolithHeatCapacity"], i["startTemperatureK"], i["sublimationTemperatureK"])
        * i["wetSoilKgPerHour"] * i["iceMassFraction"] / 3600 / 1000
    )
    assert need_kw / row["expected"] == pytest.approx(0.814, abs=0.001)


def test_polar_propellant_calibration_reproduces_nasa_baseline() -> None:
    row = item("kleinhenz-paz-2020-polar-propellant")
    result = simulate({"site": "polar", "polarProduct": "propellant", **row["inputs"]})
    streams = {inventory["stream"]: inventory for inventory in result["cryo"]["inventories"]}
    plant = next(entry["massKg"] for entry in result["logistics"]["manifest"] if entry["subsystem"] == "reactor/plant")
    electrolysis = next(entry for entry in result["energy"]["balances"] if entry["id"] == "water-electrolysis-energy")
    actual = {
        "electrolysisPowerKW": electrolysis["electricalInputW"] / 1000,
        "h2LiquefactionPowerKW": streams["lh2"]["conditioningPowerW"] / 1000,
        "o2LiquefactionPowerKW": streams["lox"]["conditioningPowerW"] / 1000,
        "electrolyzerMassKg": plant - result["thermal"]["extractorMassKg"],
        "h2LiquefierMassKg": streams["lh2"]["liquefierMassKg"],
        "o2LiquefierMassKg": streams["lox"]["liquefierMassKg"],
    }
    for key, value in row["expected"].items():
        assert actual[key] == pytest.approx(value, rel=row["relativeTolerance"]), key


def test_fission_slope_from_nasa_surface_brayton_scaling_v019() -> None:
    row = item("mason-2001-surface-brayton-scaling")
    assert row["kind"] == "calibration"
    i = row["inputs"]
    mass_100 = i["power100Kwe"] * i["specificMass100KgPerKwe"]
    mass_500 = i["power500Kwe"] * i["specificMass500KgPerKwe"]
    marginal = (mass_500 - mass_100) / (i["power500Kwe"] - i["power100Kwe"])
    assert marginal == pytest.approx(row["expected"], rel=1e-9)
    # v0.21: the shield grows with power, so the model's marginal mass between the
    # two systems, shield included, is Mason's. v0.22: so does the reactor and
    # conversion's economy of scale; the model lands 2.55 t lighter at both.
    # v0.24: the radiator spans the gas cooler, so the refit lands 2.52 t lighter.
    # v0.25: the shield at its 1 km separation and the cable to the outpost; 2.55 t.
    # v0.27: the cable designed for its power; 2.46 t.
    # v0.28: the cable's fixed mass refitted to Mason 2025's 3 kVac cable; 2.53 t.
    # v0.30: the converters at each end of the cable, and AC by default; 2.49 t.
    # v0.31: four power strings at 234 kg each; 1.56 t. Under Mason's own three engines, two needed,
    # the model's marginal mass is 38.1 kg/kWe, 30% above Mason's: its 1,150/400 K radiator is larger
    # than Mason's 1,300 K one, and the calibration at the default layout absorbs the spare engine.
    # v0.32: the string masses refit at Mason 2025's own efficiencies, 261 kg for a Brayton; 1.45 t.
    def model_kg(kwe: float) -> float:
        return nuclear_mass_at_kwe(DEFAULTS, kwe)

    model_marginal = (model_kg(i["power500Kwe"]) - model_kg(i["power100Kwe"])) / (i["power500Kwe"] - i["power100Kwe"])
    assert model_marginal == pytest.approx(marginal, rel=0.001)
    assert mass_100 - model_kg(i["power100Kwe"]) == pytest.approx(1427, rel=0.01)
    assert mass_500 - model_kg(i["power500Kwe"]) == pytest.approx(1427, rel=0.01)
    mason_layout = {**DEFAULTS, "powerStrings": "3x50"}
    mason_marginal = (nuclear_mass_at_kwe(mason_layout, 500) - nuclear_mass_at_kwe(mason_layout, 100)) / 400
    assert mason_marginal == pytest.approx(37.64, rel=0.002)  # v0.42: 38.06 before the radiator's pumps and ducts


def test_fission_economy_of_scale_from_nasa_spacecraft_brayton_v022() -> None:
    row = item("mason-2001-spacecraft-brayton-scaling")
    assert row["kind"] == "calibration"
    i = row["inputs"]
    mass = [i["power100Kwe"] * i["specificMass100KgPerKwe"], i["power1000Kwe"] * i["specificMass1000KgPerKwe"],
            i["power10000Kwe"] * i["specificMass10000KgPerKwe"]]
    exponent = math.log10((mass[2] - mass[1]) / (mass[1] - mass[0]))
    assert exponent == pytest.approx(row["expected"], rel=1e-3)
    assert DEFAULTS["bFissionScale"] == pytest.approx(exponent, rel=0.005)
    # Not fitted: the model's mass without its shield grows 9.4 times from 1 to
    # 10 MWe, against Mason's 8.9: its radiator stays linear.
    def variable_kg(kwe: float) -> float:
        heat_kw = kwe / fission_efficiency(DEFAULTS)
        shield = shield_mass_kg(DEFAULTS["MshieldKg"], DEFAULTS["QshieldRefKwt"], DEFAULTS["nShield"], heat_kw)
        return nuclear_mass_at_kwe(DEFAULTS, kwe) - shield

    fixed = mass[0] - (mass[1] - mass[0]) / (i["power1000Kwe"] ** exponent - i["power100Kwe"] ** exponent) * i["power100Kwe"] ** exponent
    mason_ratio = (mass[2] - fixed) / (mass[1] - fixed)
    assert mason_ratio == pytest.approx(8.88, rel=0.002)
    assert variable_kg(10000) / variable_kg(1000) == pytest.approx(mason_ratio, rel=0.08)


def test_fission_shield_and_cable_with_separation_v025() -> None:
    row = item("mason-2025-fsp-separation")
    assert row["kind"] == "calibration"
    i = row["inputs"]
    exponent = math.log(i["shield05Kg"] / i["shield2Kg"]) / math.log(i["separation2Km"] / i["separation05Km"])
    assert DEFAULTS["nShieldDistance"] == pytest.approx(exponent, rel=0.005)
    assert DEFAULTS["MshieldKg"] == i["shield1Kg"]

    # v0.28: Mason's own cable, 3 kVac: an AC line whose peak voltage to ground is 3 kV x sqrt(2/3).
    mason_cable = {"cableForm": "ac", "VCableMaxV": 2 * i["cableVoltsAc"] * math.sqrt(2 / 3)}

    def at(km: float) -> dict:
        return {**DEFAULTS, **mason_cable, "dSeparationKm": km}

    def cable(km: float) -> float:
        # v0.30: the cable carries Mason's 40 kWe grossed up for its loss and the outpost's converter.
        return cable_mass_kg(at(km), cable_input_kw(at(km), i["userPowerKwe"]))

    assert cable_design(at(1), i["userPowerKwe"])["voltageV"] == pytest.approx(i["cableVoltsAc"], rel=1e-9)

    for km, shield in ((i["separation05Km"], i["shield05Kg"]), (i["separation2Km"], i["shield2Kg"])):
        assert fission_shield_kg(at(km), i["reactorThermalKwt"]) == pytest.approx(shield, rel=0.01)
    # The cable grows as Mason's user interface pallet does: 385 kg/km by least squares.
    xs = [i["separation05Km"], i["separation1Km"], i["separation2Km"]]
    ys = [i["pallet05Kg"], i["pallet1Kg"], i["pallet2Kg"]]
    mx, my = sum(xs) / 3, sum(ys) / 3
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
    assert cable(1) == pytest.approx(slope, rel=0.005)
    assert cable(2) - cable(0.5) == pytest.approx(i["pallet2Kg"] - i["pallet05Kg"], rel=0.02)

    # Not fitted: the shield-plus-cable minimum, against Mason's 1.8 km.
    def system(km: float) -> float:
        return fission_shield_kg(at(km), i["reactorThermalKwt"]) + cable(km)

    best = min((k / 100 for k in range(20, 500)), key=system)
    assert best == pytest.approx(i["optimumSeparationKm"], rel=0.05)


def test_cable_voltage_from_nasa_transmission_studies_v027() -> None:
    row = item("barth-pike-2022-cable-voltage")
    assert row["kind"] == "documentation-only"
    i = row["inputs"]

    def design(kw: float, km: float, efficiency: float) -> dict[str, float]:
        params = {**DEFAULTS, "cableForm": "dc", "fCableLossPerKm": (1 - efficiency) / km, "VCableMaxV": 30000}
        return cable_design(params, kw)

    barth = design(i["barthPowerKw"], i["barthLengthKm"], i["barthEfficiency"])
    assert barth["voltageV"] / 2 == pytest.approx(row["expected"], rel=0.02)
    # v0.28: the three-phase AC line, insulated for its peak voltage, and heavier than the DC line.
    ac_params = {**DEFAULTS, "cableForm": "ac", "fCableLossPerKm": (1 - i["barthEfficiency"]) / i["barthLengthKm"], "VCableMaxV": 30000}
    barth_ac = cable_design(ac_params, i["barthPowerKw"])
    assert barth_ac["voltageV"] / math.sqrt(3) == pytest.approx(i["barthAcOptimumVoltsToNeutral"], rel=0.02)

    def per_km(d: dict[str, float]) -> float:
        return d["conductorKgPerKm"] + d["insulationKgPerKm"] + d["jacketKgPerKm"]

    assert per_km(barth_ac) > per_km(barth)
    oleson = design(i["olesonPowerKwe"], i["olesonLengthKm"], i["olesonEfficiency"])
    assert oleson["conductorAreaM2"] == c("AConductorMinM2")
    assert oleson["voltageV"] / 2 == pytest.approx(i["olesonOptimumVoltsToNeutral"], rel=0.12)
    mass = (oleson["conductorKgPerKm"] + oleson["insulationKgPerKm"] + oleson["jacketKgPerKm"]) * i["olesonLengthKm"]
    assert mass == pytest.approx(i["olesonCableMassKg"], rel=0.15)


def test_power_string_fixed_mass_v031() -> None:
    row = item("mason-2025-power-strings")
    assert row["kind"] == "calibration"
    i = row["inputs"]
    mason = {**DEFAULTS, "cableForm": "ac", "VCableMaxV": 2 * i["cableVoltsAc"] * math.sqrt(2 / 3), "dSeparationKm": i["separationKm"]}
    # v0.32: each converter at Mason's own efficiency, gross output over reactor heat.
    brayton_at = {**mason, "fissionConverter": "brayton", "Tsource": i["braytonHotK"], "Tsink": i["braytonColdK"]}
    brayton_eff = i["braytonGrossKwe"] / i["braytonReactorKwt"]
    brayton = {**brayton_at, "etaAlternator": DEFAULTS["etaAlternator"] * brayton_eff / fission_efficiency(brayton_at)}
    carnot = 1 - i["stirlingColdK"] / i["stirlingHotK"]
    stirling_eff = i["stirlingGrossKwe"] / i["stirlingReactorKwt"]
    stirling = {
        **mason,
        "fissionConverter": "stirling",
        "Tsource": i["stirlingHotK"],
        "Tsink": i["stirlingColdK"],
        "fCarnotStirling": stirling_eff / carnot - DEFAULTS["dfCarnotStirling"] * (carnot - 0.5),
    }
    assert fission_efficiency(brayton) == pytest.approx(brayton_eff, rel=1e-9)
    assert fission_efficiency(stirling) == pytest.approx(stirling_eff, rel=1e-9)

    def change(p: dict, layout: str) -> float:
        return nuclear_mass_at_kwe({**p, "powerStrings": layout}, i["userPowerKwe"]) / nuclear_mass_at_kwe(p, i["userPowerKwe"]) - 1

    # Fitted: two 50% strings save Mason's 12% (Brayton) and 7% (Stirling) against four 25% strings.
    assert -change(brayton, "2x50") == pytest.approx(i["braytonTwoStringSaving"], rel=0.01)
    assert -change(stirling, "2x50") == pytest.approx(i["stirlingTwoStringSaving"], rel=0.01)
    # Not fitted: spare capacity, carrying its own conversion and radiator, within 5 points of Mason's.
    assert abs(change(brayton, "4x50") - i["braytonFourBy50Increase"]) < 0.06
    assert abs(change(stirling, "4x50") - i["stirlingFourBy50Increase"]) < 0.05
    assert abs(change(brayton, "2x100") - i["braytonTwoBy100Increase"]) < 0.05
    assert abs(change(stirling, "2x100") - i["stirlingTwoBy100Increase"]) < 0.05
    # Not fitted: the Stirling is lighter at small power and heavier at large. Disclosed miss: the
    # crossover is 148 kWe against Mason's 90, since the model's Stirling radiator (cold end, no
    # heat-pipe drop) is 89 m^2 at 40 kWe against Mason's 140 m^2.
    lo, hi = 10.0, 500.0
    for _ in range(60):
        mid = (lo + hi) / 2
        if nuclear_mass_at_kwe(stirling, mid) < nuclear_mass_at_kwe(brayton, mid):
            lo = mid
        else:
            hi = mid
    assert lo == pytest.approx(116.4, rel=0.02)  # v0.41: 148 before the converters paid for their cooling
    assert lo > i["crossoverKwe"]
    assert radiator_m2_per_kw(stirling) * i["userPowerKwe"] == pytest.approx(87.7, rel=0.01)
    at_10 = nuclear_mass_at_kwe(stirling, 10) / nuclear_mass_at_kwe(brayton, 10)
    assert at_10 < 1
    assert at_10 == pytest.approx(i["mason2001Stirling10KweKgPerKwe"] / i["mason2001Brayton10KweKgPerKwe"], rel=0.02)


def test_converters_at_each_end_of_the_cable_v030() -> None:
    row = item("nasa-fsp-pmad-chain")
    assert row["kind"] == "calibration"
    i = row["inputs"]
    assert DEFAULTS["etaTransformer"] == i["transformerEfficiency"]
    assert DEFAULTS["etaRectifier"] == i["olesonRectifierEfficiency"]
    assert DEFAULTS["etaDcDcConverter"] == i["olesonDcDcEfficiency"]
    assert DEFAULTS["etaPowerDistribution"] == i["olesonDistributionEfficiency"]
    # The AC outpost end, a buck transformer and the distribution unit, against Mason 2006's 97% module.
    assert converter_efficiencies(DEFAULTS)[1] == pytest.approx(i["mason2006DistributionModuleEfficiency"], rel=0.01)

    # Mason 2006, Table 1: conversion output for 50 kWe over a 500 m AC cable at 98%, plus auxiliary loads.
    def output(converter: str, aux: float) -> float:
        params = {
            **DEFAULTS,
            "fissionConverter": converter,
            "cableForm": "ac",
            "dSeparationKm": i["mason2006CableKm"],
            "fCableLossPerKm": (1 - i["mason2006CableEfficiency"]) / i["mason2006CableKm"],
        }
        return i["mason2006DeliveredKwe"] / line_efficiency(params) + aux

    assert output("brayton", i["mason2006BraytonAuxKwe"]) == pytest.approx(i["mason2006BraytonOutputKwe"], rel=0.01)
    assert output("stirling", i["mason2006StirlingAuxKwe"]) == pytest.approx(i["mason2006StirlingOutputKwe"], rel=0.025)
    # FSP 2008: a DC Stirling about 100 m from the outpost generates 48 kWe for 40.
    fsp = {**DEFAULTS, "fissionConverter": "stirling", "cableForm": "dc", "dSeparationKm": i["fspSeparationKm"]}
    assert i["fspUserKwe"] / line_efficiency(fsp) == pytest.approx(i["fspGrossKwe"], rel=0.01)
    # Oleson et al. 2022: a DC Stirling over 1 km at 95%, about 78% from the Stirling terminals to the user.
    oleson = {
        **DEFAULTS,
        "fissionConverter": "stirling",
        "cableForm": "dc",
        "dSeparationKm": i["olesonCableKm"],
        "fCableLossPerKm": (1 - i["olesonCableEfficiency"]) / i["olesonCableKm"],
    }
    end_to_end = line_efficiency(oleson) * i["olesonStirlingCableEfficiency"]
    assert end_to_end == pytest.approx(i["olesonEndToEndEfficiency"], rel=0.03)
    # Mason 2025: the Stirling's extra converter stage, against the Brayton's direct transformer.
    ratio = converter_efficiencies({**DEFAULTS, "fissionConverter": "stirling"})[0] / converter_efficiencies(DEFAULTS)[0]
    assert ratio == pytest.approx(i["mason2025StirlingPmadEfficiency"] / i["mason2025BraytonPmadEfficiency"], rel=0.02)


def test_buried_reactor_hole_v030() -> None:
    row = item("mason-2006-reactor-excavation")
    assert row["kind"] == "documentation-only"
    i = row["inputs"]
    assert DEFAULTS["dReactorHoleM"] == i["holeDiameterM"]
    assert DEFAULTS["zReactorHoleM"] == i["holeDepthM"]
    volume = math.pi * (i["holeDiameterM"] / 2) ** 2 * i["holeDepthM"]
    assert volume == pytest.approx(row["expected"], rel=0.001)
    buried = {**DEFAULTS, "fissionSiting": "buried"}
    assert reactor_earthwork_kg(buried, i["referenceThermalKwt"]) == pytest.approx(DEFAULTS["rhoReg"] * volume, rel=1e-12)
    # The default plant's fleet digs its larger hole well inside commissioning.
    run = simulate({"fissionSiting": "buried", "dSeparationKm": 0.1})
    assert run["excavation"]["reactorEarthworkDays"] < DEFAULTS["commissioningDays"]
    assert run["campaign"]["firstProductDay"] == DEFAULTS["commissioningDays"]


def test_landing_dust_follows_cr4404_v037() -> None:
    row = item("katzan-edwards-1991-landing-dust")
    assert landing_dust_mg_cm2(row["inputs"]["referenceDistanceKm"]) == pytest.approx(1)
    assert abs(landing_dust_mg_cm2(row["inputs"]["distanceKm"]) - row["expected"]) < 0.01


def test_camp_power_ranks_like_nasas_base_camp_v038() -> None:
    i = item("colozza-2020-base-camp")["inputs"]
    assert DEFAULTS["outpostLoadKw"] == i["campKw"]
    stirling = {**DEFAULTS, "fissionConverter": "stirling", "dSeparationKm": i["separationKm"]}
    camp = nuclear_mass_at_kwe(stirling, i["campKw"])
    both = nuclear_mass_at_kwe(stirling, i["campKw"] + i["oxygenPlantKw"])
    assert both < camp + nuclear_mass_at_kwe(stirling, i["oxygenPlantKw"])
    assert camp / i["campFissionKg"] == pytest.approx(0.589, rel=0.01)
    assert both / i["bothScaledFissionKg"] == pytest.approx(0.419, rel=0.01)


def test_landing_pads_follow_pad_study_v036() -> None:
    row = item("metzger-autry-2022-landing-pads")
    i = row["inputs"]
    sintered = landing_pad_design({**DEFAULTS, "nLandingPads": 1, "padPowerKw": i["sinteredPowerKw"]})
    assert sintered["days"] == pytest.approx(row["expected"], rel=0.03)
    polymer = landing_pad_design(
        {**DEFAULTS, "nLandingPads": 1, "padPowerKw": i["polymerPowerKw"], "padMethod": "polymer"}
    )
    assert polymer["days"] == pytest.approx(i["polymerDays"], rel=0.03)


def test_landing_zone_reproduces_nasa_site_plan_v035() -> None:
    row = item("nasa-lunar-innovation-park")
    i = row["inputs"]
    zone = landing_zone_geometry(DEFAULTS)
    assert zone["zoneDiameterM"] == i["zoneDiameterM"]
    assert zone["spacingM"] == pytest.approx(i["zoneSpacingM"], rel=0.001)
    assert zone["ejectaAngleDeg"] == pytest.approx(row["expected"], rel=0.01)
    # The plan sized the cut to fill the berm; nothing here was fitted to that.
    assert zone["bermM3"] == pytest.approx(zone["cutM3"], rel=0.01)


def test_reactor_berm_from_nasa_shield_layouts_v034() -> None:
    row = item("nasa-2010-fsp-berm")
    i = row["inputs"]
    assert i["bermShieldKg"] / i["buriedShieldKg"] == pytest.approx(row["expected"], rel=0.001)
    assert DEFAULTS["MshieldBermKg"] / DEFAULTS["MshieldBuriedKg"] == pytest.approx(row["expected"], rel=0.001)
    assert (DEFAULTS["hReactorBermM"], DEFAULTS["rReactorBermM"]) == (i["bermHeightM"], i["bermRadiusM"])
    # The ring is half-round: pi^2 h^2 R of regolith whatever the reactor's heat.
    ring = i["bermDensityKgPerM3"] * math.pi**2 * i["bermHeightM"] ** 2 * i["bermRadiusM"]
    berm = {**DEFAULTS, "fissionSiting": "berm"}
    assert reactor_earthwork_kg(berm, 186) == pytest.approx(ring, rel=1e-12)
    assert reactor_earthwork_kg(berm, 4000) == pytest.approx(ring, rel=1e-12)


def test_crew_dose_from_a_reactor_hidden_by_terrain_v041() -> None:
    row = item("levinsky-2026-terrain-dose")
    i = row["inputs"]
    dose = i["unshieldedNeutronRemPerYr"] + i["unshieldedPhotonRemPerYr"]
    assert dose == pytest.approx(row["expected"], rel=1e-9)
    assert c("HTerrainRemPerYr") == row["expected"]
    assert c("HCrewLimitRemPerYr") == i["crewLimitRemPerYr"]
    clear = terrain_clear_km(DEFAULTS, DEFAULTS["QshieldRefKwt"])
    assert dose / clear**2 == pytest.approx(i["crewLimitRemPerYr"], rel=1e-9)


def test_converter_heat_and_radiators_from_nasa_40_kwe_design_v041() -> None:
    row = item("oleson-2022-converter-heat")
    i = row["inputs"]
    mass = sum(i[end + part] for end in ("reactorEnd", "outpostEnd") for part in ("RadiatorKg", "HeatPipesKg", "ColdPlatesKg"))
    area = i["reactorEndAreaM2"] + i["outpostEndAreaM2"]
    assert mass / area == pytest.approx(row["expected"], rel=0.005)
    assert DEFAULTS["kConverterRadiatorKgPerM2"] == row["expected"]
    # Not fitted: a DC Stirling plant's losses at each end, and the area they need at 333 K.
    plant = {**DEFAULTS, "fissionConverter": "stirling", "cableForm": "dc"}
    sending, receiving = converter_efficiencies(plant)
    load = i["userPowerKwe"] + plant["PControlKw"]
    reactor_end = load / line_efficiency(plant) * (1 - sending)
    outpost_end = load / receiving - i["userPowerKwe"]
    assert reactor_end == pytest.approx(i["reactorEndHeatKw"], rel=0.06)
    assert outpost_end - plant["PControlKw"] == pytest.approx(i["outpostEndHeatKw"], rel=0.17)
    flux = 0.85 * 0.85 * c("sigma") * (333**4 - 250**4)
    assert (reactor_end + outpost_end) * 1000 / flux == pytest.approx(area, rel=0.13)


def test_lunar_horizon_from_nasa_transmission_study_v029() -> None:
    row = item("barth-pike-2022-lunar-horizon")
    assert row["kind"] == "documentation-only"
    i = row["inputs"]
    assert DEFAULTS["hOutpostM"] == i["eyeHeightM"]
    assert DEFAULTS["hReactorM"] == 0
    # A crew member's eyes see 2.4 km over a smooth Moon; 3 km puts the reactor beyond it.
    assert horizon_km(DEFAULTS) == pytest.approx(i["horizonKm"], rel=0.02)
    far = simulate({"dSeparationKm": i["separationKm"]})
    assert any(w["id"] == "outpost-beyond-horizon" for w in far["warnings"])
    # A surface siting is not credited for the horizon (v0.41 adds a siting that is); the shield is the same as without the note.
    far_params = {**DEFAULTS, "dSeparationKm": i["separationKm"]}
    assert far["power"]["shieldMassKg"] == fission_shield_kg(far_params, far["power"]["fissionThermalW"] / 1000)


def test_buried_fission_shield_from_nasa_fsp_v026() -> None:
    row = item("mason-2008-fsp-emplaced-shield")
    assert row["kind"] == "calibration"
    i = row["inputs"]
    assert DEFAULTS["MshieldBuriedKg"] == row["expected"] == i["shieldKg"]
    assert DEFAULTS["QshieldRefKwt"] == i["reactorThermalKwt"]
    buried = {**DEFAULTS, "fissionSiting": "buried"}
    # The regolith shields the outpost, so separation does not size the shield.
    for km in (i["separationKm"], 1, 5):
        assert fission_shield_kg({**buried, "dSeparationKm": km}, i["reactorThermalKwt"]) == i["shieldKg"]
    # Not reproduced: older on-board shields made landed systems about twice as heavy; the model's
    # surface shield is Mason 2025's directional shield, lighter at 1 km than the buried one.
    surface = fission_shield_kg(DEFAULTS, i["reactorThermalKwt"])
    assert surface / i["shieldKg"] == pytest.approx(0.817, rel=0.002)


def test_fission_design_point_and_50_kwe_cross_check_v019() -> None:
    row = item("mason-2006-lunar-brayton-50kwe")
    assert row["kind"] == "documentation-only"
    i = row["inputs"]
    assert DEFAULTS["Tsource"] == i["hotEndK"]
    assert DEFAULTS["Tsink"] == i["coldEndK"]
    assert fission_efficiency(DEFAULTS) == pytest.approx(i["converterEfficiency"], rel=0.002)
    # v0.24 fitted the gas cooler's approach to Mason's flux, 158.6 kWt over 140 m^2 before margin,
    # in 250 K surroundings. v0.42: nothing is fitted, and at Mason's own noon surroundings the flux is 9% high.
    mason_flux = (i["reactorThermalKwt"] - i["converterOutputKwe"]) * 1000 / (i["radiatorAreaWithMarginM2"] / (1 + i["areaMargin"]))
    noon = {**DEFAULTS, "Tenv": i["noonSinkK"]}
    assert radiator_flux_w_per_m2(noon) / mason_flux == pytest.approx(1.086, rel=0.002)
    # Not calibrated: the model rejects less heat at 50 kWe, so sizes 114 m^2 against 140.
    area_m2 = radiator_m2_per_kw(noon) * i["outputKwe"]
    assert area_m2 / (i["radiatorAreaWithMarginM2"] / (1 + i["areaMargin"])) == pytest.approx(0.813, rel=0.002)
    # v0.31: Mason's Brayton is one unit carrying the whole output.
    mass_kg = nuclear_mass_at_kwe({**DEFAULTS, "powerStrings": "1x100"}, i["outputKwe"])
    assert i["systemMassWithMarginKg"] / (1 + i["massMargin"]) == pytest.approx(row["expected"], rel=0.001)
    # v0.21: 3.0 t against 3.49 t, 14% light (10% before the shield scaled with power).
    # v0.22: 3.09 t, 12% light, with the small reactor's diseconomy of scale.
    # v0.24: 3.11 t, 11% light, with the radiator over the gas span.
    assert mass_kg == pytest.approx(row["expected"], rel=0.15)
    assert mass_kg < row["expected"]


def test_fission_radiator_mass_per_area_from_nasa_fsp() -> None:
    row = item("mason-2008-fsp-radiator")
    assert row["kind"] == "calibration"
    i = row["inputs"]
    fsp_area_m2 = i["radiatingAreaWithMarginM2"] / (1 + i["areaMargin"])
    transport_kg = DEFAULTS["kHeatTransportKgPerKwt"] * (i["reactorThermalKw"] - i["grossPowerKwe"])
    areal = (i["heatRejectionMassKg"] - transport_kg) / fsp_area_m2
    assert areal == pytest.approx(row["expected"], rel=0.001)
    assert DEFAULTS["kRadiatorPanelKgPerM2"] == pytest.approx(areal, rel=0.005)
    # FSP is a Stirling: its 27.4% gross conversion as a fraction of Carnot, rejecting at
    # its 380 K effective radiator (v0.24; v0.20-v0.23 pinned it through a Brayton cycle).
    temps = {"Tsource": i["stirlingHotK"], "Tsink": i["radiatorEffectiveK"], "Tenv": i["sinkK"]}
    carnot = 1 - i["radiatorEffectiveK"] / i["stirlingHotK"]
    # v0.32: FSP's efficiency pinned as a fixed fraction of Carnot.
    fsp_fraction = i["grossPowerKwe"] / i["reactorThermalKw"] / carnot
    fsp = {**temps, "fissionConverter": "stirling", "fCarnotStirling": fsp_fraction, "dfCarnotStirling": 0}
    area_m2 = radiator_m2_per_kw({**DEFAULTS, **fsp}) * i["userPowerKwe"]
    assert area_m2 == pytest.approx(fsp_area_m2, rel=0.06)
    fsp_reactor_share = i["reactorMassKg"] / (i["reactorMassKg"] + i["conversionMassKg"] + i["powerManagementMassKg"])
    reactor_per_kwe = DEFAULTS["kReactorKgPerKwt"] / fission_efficiency(DEFAULTS)
    assert reactor_per_kwe / (reactor_per_kwe + DEFAULTS["kConversionKgPerKwe"]) == pytest.approx(fsp_reactor_share, rel=0.005)
    power = simulate(fsp)["power"]
    rejected_kw = power["radiatorM2"] * radiator_flux_w_per_m2({**DEFAULTS, **fsp}) / 1000
    expected_kg = power["radiatorM2"] * DEFAULTS["kRadiatorPanelKgPerM2"] + rejected_kw * DEFAULTS["kHeatTransportKgPerKwt"]
    assert power["radiatorMassKg"] == pytest.approx(expected_kg, rel=1e-12)


def test_radiator_plumbing_and_second_nasa_radiator_v042() -> None:
    row = item("siamidis-2006-lunar-radiator")
    i = row["inputs"]
    assert (i["totalKg"] - i["panelsKg"]) / i["heatKwt"] == pytest.approx(row["expected"], rel=0.001)
    assert DEFAULTS["kHeatTransportKgPerKwt"] == pytest.approx(row["expected"], rel=0.005)
    # Not fitted: a 100 kWe Brayton radiator for Jupiter, 854 kg.
    jimo_kg = i["jimoAreaM2"] * DEFAULTS["kRadiatorPanelKgPerM2"] + i["jimoHeatKwt"] * DEFAULTS["kHeatTransportKgPerKwt"]
    assert jimo_kg == pytest.approx(i["jimoKg"], rel=0.005)
    assert c("TWaterHeatPipeMaxK") == i["jimoHotK"]


def test_brayton_off_design_from_nasa_100_kwe_study_v042() -> None:
    i = item("johnson-mason-2005-brayton-off-design")["inputs"]
    p = {
        **DEFAULTS,
        "Tsource": i["designHotK"],
        "Tsink": i["coldK"],
        "etaCompressor": i["etaCompressor"],
        "etaTurbine": i["etaTurbine"],
        "epsRecuperator": i["epsRecuperator"],
        "fPressureLoss": 1 - i["turbinePressureRatio"] / i["pressureRatio"],
    }
    design = brayton_cycle_at(p, i["pressureRatio"])
    assert design["compressorExitK"] == pytest.approx(i["compressorExitK"], rel=0.002)
    assert design["turbineExitK"] == pytest.approx(i["turbineExitK"], rel=0.002)
    # Not fitted: 250 K cooler, 28% of its power from 76% of its heat, against 25% and 70%.
    derated = brayton_cycle_at({**p, "Tsource": i["designHotK"] - i["deratedByK"]}, i["pressureRatio"])
    assert derated["netWorkK"] / design["netWorkK"] == pytest.approx(0.280, rel=0.002)
    assert abs(derated["netWorkK"] / design["netWorkK"] - i["deratedKwe"] / i["designKwe"]) < 0.035
    assert derated["heatInK"] / design["heatInK"] == pytest.approx(0.757, rel=0.002)
    assert abs(derated["heatInK"] / design["heatInK"] - i["deratedKwt"] / i["designKwt"]) < 0.065


def test_electrolysis_bop_against_doe_pem_targets() -> None:
    row = item("doe-pem-electrolysis-bop")
    assert row["kind"] == "documentation-only"
    i = row["inputs"]
    bop = [
        i["system2022KWhPerKg"] / i["stack2022KWhPerKg"] - 1,
        i["system2026KWhPerKg"] / i["stack2026KWhPerKg"] - 1,
        i["systemUltimateKWhPerKg"] / i["stackUltimateKWhPerKg"] - 1,
    ]
    assert bop[0] == pytest.approx(row["expected"], rel=0.01)
    assert all(0.05 < value < DEFAULTS["fElectrolysisBop"] for value in bop)
    assert DEFAULTS["fElectrolysisBop"] / bop[0] < 2
    stack_only = simulate({"site": "polar", "polarProduct": "propellant", "targetKgPerDay": 67.26, "fElectrolysisBop": 0})
    stack = next(entry for entry in stack_only["energy"]["balances"] if entry["id"] == "water-electrolysis-energy")
    assert stack["electricalInputW"] / 1000 * (1 + DEFAULTS["fElectrolysisBop"]) == pytest.approx(17.5, rel=0.005)
    with_bop = simulate({"site": "polar", "polarProduct": "propellant", "targetKgPerDay": 67.26})
    full = next(entry for entry in with_bop["energy"]["balances"] if entry["id"] == "water-electrolysis-energy")
    assert full["usefulOutputW"] == pytest.approx(stack["usefulOutputW"], rel=1e-12)
    assert full["rejectedHeatW"] - stack["rejectedHeatW"] == pytest.approx(
        full["electricalInputW"] - stack["electricalInputW"], rel=1e-9
    )
    assert full["residualW"] == 0


def test_polar_excavation_compares_with_nasa_mine() -> None:
    row = item("kleinhenz-paz-2020-polar-excavation")
    assert row["kind"] == "documentation-only"
    expected = row["expected"]
    excavation = simulate({"site": "polar", "chiIce": 0.05, **row["inputs"]})["excavation"]
    assert excavation["soilMovedKgPerDay"] == pytest.approx(67.26 / (0.05 * 0.75) * (5 / 3), rel=1e-12)
    # The model lands the study's two whole RASSORs (v0.12); its 20% growth margin closes the gap.
    assert excavation["excavatorCount"] == 2
    assert excavation["fleetMassKg"] == 132
    assert excavation["fleetMassKg"] * 1.2 == pytest.approx(expected["excavatorMassKg"], rel=0.05)
    mining_power_w = DEFAULTS["eMining"] * excavation["soilMovedKgPerDay"] / 86_400
    assert 0.5 < mining_power_w / expected["excavatorPowerW"] < 2


def test_sabatier_block_from_nasa_mars_plant() -> None:
    block = item("kleinhenz-paz-2017-sabatier-block")
    assert block["kind"] == "calibration"
    i = block["inputs"]
    methane = i["methaneKg"] / i["productionDays"]
    derived = (i["atmosphereProcessingKg"] + i["methaneDryerKg"]) / methane
    assert derived == pytest.approx(block["expected"], rel=block["relativeTolerance"])
    assert DEFAULTS["kLiquefierCh4"] == pytest.approx(i["methaneLiquefactionKg"] / methane, rel=0.05)
    assert DEFAULTS["kSabatierMass"] == pytest.approx(block["expected"], rel=block["relativeTolerance"])
    reactor = item("pnnl-2005-sabatier-reactor")
    r = reactor["inputs"]
    reactor_methane = r["propellantKg"] / (1 + r["oxygenToMethane"]) / r["productionDays"]
    assert r["reactorKg"] / reactor_methane == pytest.approx(reactor["expected"], rel=0.05)
    assert PARAM_META["kSabatierMass"]["min"] < reactor["expected"]
    result = simulate({"site": "polar", "enableSabatier": True})
    plant = next(row["massKg"] for row in result["logistics"]["manifest"] if row["subsystem"] == "reactor/plant")
    expected = (
        result["thermal"]["extractorMassKg"]
        + DEFAULTS["kElectrolyzerMass"] * DEFAULTS["targetKgPerDay"]
        + DEFAULTS["kSabatierMass"] * result["production"]["ch4KgPerDay"]
    )
    assert plant == pytest.approx(expected, rel=1e-12)
    store = next(item for item in result["cryo"]["inventories"] if item["stream"] == "lch4")
    assert store["liquefierMassKg"] == pytest.approx(DEFAULTS["kLiquefierCh4"] * result["production"]["ch4KgPerDay"], rel=1e-12)


def test_one_rassor_moves_guerrero_zabel_rate() -> None:
    row = item("guerrero-zabel-2023-rassor-rate")
    assert row["kind"] == "calibration"
    for key, value in row["inputs"].items():
        assert DEFAULTS[key] == value, key
    excavation = simulate(row["inputs"])["excavation"]
    assert excavation["excavatorTripsPerDay"] == 34
    assert excavation["excavatorKgPerDay"] == pytest.approx(row["expected"], rel=row["relativeTolerance"])


def test_ilmenite_bed_mass_reproduces_eagle_no_separation_trade() -> None:
    row = item("eagle-1988-no-separation-trade")
    inputs = row["inputs"]

    def reactor(grade: float) -> float:
        result = simulate(
            {
                "equatorialProcess": "ilmenite",
                "targetKgPerDay": inputs["targetKgPerDay"],
                "fIlmenite": inputs["soilGrade"],
                "ilmConcentrateGrade": grade,
            }
        )
        return result["ilmenite"]["reactorMassKg"]

    assert_benchmark(reactor(inputs["soilGrade"]) - reactor(inputs["concentrateGrade"]), row["id"])


def test_ilmenite_activation_energy_default_and_range() -> None:
    expected = item("ilmenite-reduction-activation-energy")["expected"]
    assert DEFAULTS["EaIlmReduction"] / 1000 == pytest.approx(expected["zhaoShadmanKJPerMol"], abs=0.05)
    from_times = c("R") * math.log(2 / 0.25) / (1 / 873 - 1 / 1073) / 1000
    assert from_times == pytest.approx(expected["eagleCitedTimesKJPerMol"], rel=0.005)
    from_equilibrium = c("R") * math.log(10.5 / 7) / (1 / 1173 - 1 / 1273) / 1000
    assert from_equilibrium == pytest.approx(expected["gasLimitedBedKJPerMol"], rel=0.01)
    bounds = PARAM_META["EaIlmReduction"]
    for value in (from_equilibrium, from_times, expected["zhaoShadmanKJPerMol"], expected["briggsSaccoKJPerMol"]):
        assert bounds["min"] <= value * 1000 <= bounds["max"]


def test_basalt_chain_reproduces_eagle_basalt_plants() -> None:
    row = item("eagle-1988-basalt-feed")
    o2 = row["inputs"]["runningO2KgPerDay"]
    ilmenite = simulate({"equatorialProcess": "ilmenite", "ilmFeed": "basalt", "targetKgPerDay": o2})["ilmenite"]
    actual = {
        "basaltFedPerKgO2": ilmenite["basaltFedKgPerDay"] / o2,
        "minedPerKgO2": ilmenite["soilPerKgO2"],
        "beneficiationKW": ilmenite["secBeneficiation_JPerKg"] * o2 / 86_400 / 1000,
        "beneficiationMassKg": ilmenite["beneficiationMassKg"],
    }
    for key, value in row["expected"].items():
        assert actual[key] == pytest.approx(value, rel=row["relativeTolerance"]), key


def test_basalt_against_soil_power_ratio() -> None:
    expected = item("eagle-1988-basalt-vs-soil")["expected"]

    def run(feed: str) -> dict:
        return simulate({"equatorialProcess": "ilmenite", "ilmFeed": feed, "targetKgPerDay": 3044.1})

    soil, basalt = run("soil"), run("basalt")
    assert basalt["energy"]["gridPowerW"] / soil["energy"]["gridPowerW"] == pytest.approx(expected["powerRatio"], rel=0.05)
    ratio = basalt["logistics"]["totalInfraMassKg"] / soil["logistics"]["totalInfraMassKg"]
    assert expected["landedMassRatio"] < ratio < 1


def test_stirling_efficiency_from_nasa_lunar_stirling_v023() -> None:
    row = item("mason-2006-lunar-stirling")
    assert row["kind"] == "calibration"
    i = row["inputs"]
    nak = i["nakEfficiency"] / (1 - i["nakColdK"] / i["nakHotK"])
    lithium = i["lithiumEfficiency"] / (1 - i["lithiumColdK"] / i["lithiumHotK"])
    assert math.sqrt(nak * lithium) == pytest.approx(row["expected"], rel=0.001)
    # v0.32: a fraction of Carnot rising linearly with the Carnot efficiency, through both converters.
    c_nak = 1 - i["nakColdK"] / i["nakHotK"]
    c_lithium = 1 - i["lithiumColdK"] / i["lithiumHotK"]
    slope = (lithium - nak) / (c_lithium - c_nak)
    assert DEFAULTS["dfCarnotStirling"] == pytest.approx(slope, rel=0.01)
    assert DEFAULTS["fCarnotStirling"] == pytest.approx(nak + slope * (0.5 - c_nak), rel=0.002)

    def at(hot: float, cold: float) -> float:
        return fission_efficiency({**DEFAULTS, "fissionConverter": "stirling", "Tsource": hot, "Tsink": cold})

    assert at(i["nakHotK"], i["nakColdK"]) == pytest.approx(i["nakEfficiency"], rel=0.002)
    assert at(i["lithiumHotK"], i["lithiumColdK"]) == pytest.approx(i["lithiumEfficiency"], rel=0.002)
    # Not fitted: Fig. 7(a)'s 850 K Stirling, efficiency relative to its 460 K design point.
    hot = i["fig7aHotK"]
    assert at(hot, 370) / at(hot, 460) == pytest.approx(i["fig7aKwtAt460K"] / i["fig7aKwtAt370K"], rel=0.04)
    assert at(hot, 550) / at(hot, 460) == pytest.approx(i["fig7aKwtAt460K"] / i["fig7aKwtAt550K"], rel=0.04)


def test_thermoelectric_from_nasa_lunar_fission_study_v032() -> None:
    row = item("mason-2006-thermoelectric")
    assert row["kind"] == "calibration"
    i = row["inputs"]

    def te(hot: float, cold: float, zt: float = DEFAULTS["zTThermoelectric"]) -> float:
        params = {**DEFAULTS, "fissionConverter": "thermoelectric", "Tsource": hot, "Tsink": cold, "zTThermoelectric": zt}
        return fission_efficiency(params)

    # Fitted: one figure of merit per material.
    assert DEFAULTS["zTThermoelectric"] == pytest.approx(row["expected"], rel=1e-9)
    assert te(i["sigeHotK"], i["sigeColdK"]) == pytest.approx(i["sigeEfficiency"], rel=0.01)
    assert te(i["pbteHotK"], i["pbteColdK"], 0.97) == pytest.approx(i["pbteEfficiency"], rel=0.01)
    # Not fitted: Fig. 7(a)'s 850 K thermoelectric, efficiency relative to its 530 K design point.
    assert te(850, 420, 0.97) / te(850, 530, 0.97) == pytest.approx(i["fig7aKwtAt530K"] / i["fig7aKwtAt420K"], rel=0.12)
    assert te(850, 600, 0.97) / te(850, 530, 0.97) == pytest.approx(i["fig7aKwtAt530K"] / i["fig7aKwtAt600K"], rel=0.2)
    # Conversion mass, read from Fig. 8 as a share of the Stirling's.
    # v0.41: with each one's converter radiators, which Mason's power management includes.
    share = conversion_with_cooling("thermoelectric") / conversion_with_cooling("stirling")
    assert share == pytest.approx(i["conversionToStirlingRatio"], rel=0.005)
    # DC output: one switching stage at the cable.
    assert converter_efficiencies({**DEFAULTS, "fissionConverter": "thermoelectric"})[0] == DEFAULTS["etaDcDcConverter"]
    # Disclosed: Mason 2006's 50 kWe systems, buried, 500 m at 98%, against the model's.
    m06 = {**DEFAULTS, "fissionSiting": "buried", "dSeparationKm": 0.5, "fCableLossPerKm": 0.04}
    sige = {**m06, "fissionConverter": "thermoelectric", "Tsource": i["sigeHotK"], "Tsink": i["sigeColdK"]}
    lithium = {**m06, "fissionConverter": "stirling", "Tsource": 1050, "Tsink": 500, "powerStrings": "2x50"}
    assert nuclear_mass_at_kwe(sige, 50) / nuclear_mass_at_kwe(lithium, 50) == pytest.approx(1.694, rel=0.01)  # v0.42: 1.47 before it paid to move its waste heat
    assert i["sigeSystemKg"] / i["lithiumStirlingSystemKg"] < 1.2


def test_stirling_mass_from_nasa_stirling_scaling_v023() -> None:
    row = item("mason-2001-stirling-scaling")
    assert row["kind"] == "calibration"
    i = row["inputs"]
    marginal = (500 * i["surface500SpecificKgPerKwe"] - 100 * i["surface100SpecificKgPerKwe"]) / 400
    assert marginal == pytest.approx(row["expected"], rel=1e-9)
    stirling = {**DEFAULTS, "fissionConverter": "stirling", "Tsource": 1050, "Tsink": 500}
    model_marginal = (nuclear_mass_at_kwe(stirling, 500) - nuclear_mass_at_kwe(stirling, 100)) / 400
    assert model_marginal == pytest.approx(marginal, rel=0.001)
    mass = [100 * i["spacecraft100SpecificKgPerKwe"], 1000 * i["spacecraft1000SpecificKgPerKwe"], 10000 * i["spacecraft10000SpecificKgPerKwe"]]
    exponent = math.log10((mass[2] - mass[1]) / (mass[1] - mass[0]))
    assert exponent == pytest.approx(0.996, rel=0.001)
    assert DEFAULTS["bStirlingScale"] == pytest.approx(exponent, rel=0.005)
    # Not used in calibration: NASA FSP's Stirling conversion and power management per kWe.
    # v0.25: 21.06 kg/kWe, 7% under FSP's 22.6 per user kWe, with v0.25's heavy 3 kV conductor charged on its own.
    # v0.27: the cable designed for its power is lighter, so 21.96 kg/kWe, back within 5%.
    # v0.30: the model charges conversion on the generated output, so it compares with FSP's mass per gross
    # kWe, 18.81 kg/kWe; with the converters' losses charged, the refit is 17.74 kg/kWe, 6% under.
    # v0.32: refit with the Stirling's efficiency from its Carnot fraction, 18.17 kg/kWe, 3% under.
    fsp = (i["fspConversionKg"] + i["fspPowerManagementKg"]) / i["fspGrossPowerKwe"]
    # v0.41: the converters' radiators are charged on their own. FSP's power management includes its cooling,
    # so the two are compared together: 18.8 kg/kWe, within 1%, not fitted.
    # v0.42: 17.0 kg/kWe, 9% under, since the radiator's pumps and ducts now carry part of the mass.
    assert conversion_with_cooling("stirling") / fsp == pytest.approx(0.906, rel=0.005)
    # Stirling is heavier than Brayton at megawatt scale, as Mason 2001 finds above 50 kWe.
    # v0.31: 1.17, with the Brayton's heavier strings (Mason 2001: 1.15).
    # v0.32: 1.16, with the Stirling's efficiency rising with its Carnot fraction and the strings refit.
    ratio = nuclear_mass_at_kwe(stirling, 500) / nuclear_mass_at_kwe(DEFAULTS, 500)
    assert ratio == pytest.approx(1.162, rel=0.005)


def test_laser_beaming_reproduces_nasas_lunar_station_v033() -> None:
    row = item("oleson-2026-laser-beaming")
    i = row["inputs"]
    assert beam_efficiency(DEFAULTS) * DEFAULTS["etaWire"] == pytest.approx(row["expected"], rel=row["relativeTolerance"])
    assert i["beamW"] * beam_capture(DEFAULTS) == pytest.approx(i["collectedW"], rel=0.002)
    station = beam_hardware(DEFAULTS, i["laserInputW"])
    assert station["links"] == 1
    assert station["massKg"] == pytest.approx(i["laserSystemKg"] + i["receiverKg"], rel=0.002)
    # Not fitted: diffraction leaves the spot alone out to NASA's 25 km design range.
    assert beam_capture({**DEFAULTS, "zCraterDrop": i["designRangeM"]}) == beam_capture(DEFAULTS)
    assert beam_capture({**DEFAULTS, "zCraterDrop": 30_000}) < beam_capture(DEFAULTS)


def test_storage_sits_inside_nasas_regenerative_fuel_cells_v033() -> None:
    i = item("smith-2022-regenerative-fuel-cell")["inputs"]
    assert i["poleRoundTrip10kW"] < DEFAULTS["etaRoundTrip"] < i["equatorRoundTrip500psi"]
    _, kg_per_kwh, kg_per_kw = night_store(DEFAULTS)
    for place in ("pole", "equator"):
        hours = i[f"{place}Hours"]
        nasa = (i[f"{place}WhPerKg10kW"] + i[f"{place}WhPerKg50kW"]) / 2
        assert 1000 * hours / (kg_per_kw + kg_per_kwh * hours) == pytest.approx(nasa, rel=0.05)
    assert night_store({**DEFAULTS, "storageType": "battery"}) == (0.85, 1000 / (0.8 * 0.95 * 160), 0)


def test_nasa_ridge_tankers_and_load_split_v043() -> None:
    row = item("kleinhenz-paz-2020-ridge-tankers")
    inputs = dict(row["inputs"])
    margin = inputs.pop("powerMargin")
    expected = row["expected"]
    result = simulate({"site": "polar", "chiIce": 0.05, "polarLayout": "ridge", "polarProduct": "propellant", **inputs})
    plant = result["ridgePlant"]
    assert plant["tankerCount"] == expected["tankers"]
    assert plant["tankerFleetKg"] == pytest.approx(expected["tankersMassKg"], rel=0.03)
    assert plant["minePowerW"] / 1000 * margin == pytest.approx(expected["minePowerKW"], rel=0.03)
    ridge_w = plant["ridgePowerW"] - result["cryo"]["cryocoolerPowerW"]
    assert ridge_w / 1000 * margin == pytest.approx(expected["ridgePowerKW"], rel=0.02)


def test_refuelled_lander_burns_what_nasa_surface_based_landers_do() -> None:
    row = item("borowski-2020-surface-lander")
    inputs, expected = row["inputs"], row["expected"]
    flight = {key: inputs[key] for key in ("IspReusable", "dvDescent", "dvAscent", "mixtureRatio")}

    def load(dry: float, up: float, down: float) -> float:
        return sortie_propellant_kg({**DEFAULTS, **flight, "MdryReusable": dry, "McargoUp": up, "McargoDown": down})["totalKg"]

    tanker = load(inputs["tankerDryKg"], inputs["tankerUpKg"], inputs["tankerDownKg"])
    assert tanker == pytest.approx(expected["tankerPropellantKg"], rel=0.035)
    cargo_lander = load(inputs["cargoLanderDryKg"], 0, inputs["cargoLanderDownKg"])
    assert cargo_lander == pytest.approx(expected["cargoLanderPropellantKg"], rel=0.16)


def test_crater_cable_against_one_of_nasas_three() -> None:
    row = item("robertson-2021-crater-cable")
    inputs, expected = row["inputs"], row["expected"]
    length = inputs["distanceKm"] * inputs["routing"]
    loss = inputs["voltageDrop"] / length
    line = {**DEFAULTS, "cableForm": "dc"}
    for kw in (10, 25, 50):
        link = cable_link(line, length, loss, kw * 1000)
        assert kw * 1000 / link["sentW"] == pytest.approx(expected[f"efficiency{kw}kW"], rel=0.04)
        cable = cable_mass_kg({**line, "dSeparationKm": length, "fCableLossPerKm": loss}, kw / 0.9)
        assert 0.75 < cable / (expected[f"cablesKg{kw}kW"] / inputs["cables"]) < 1.5


def test_near_term_reactor_masses_follow_nasas_ten_systems_v054() -> None:
    row = item("mason-2025-system-masses")
    i = row["inputs"]
    nasa = row["expected"]

    def mass(converter: str, kwe: float) -> float:
        return nuclear_mass_at_kwe(
            {
                **DEFAULTS,
                "fissionMassBasis": "nearTerm",
                "fissionConverter": converter,
                "cableForm": "ac",
                "VCableMaxV": 2 * i["cableVoltsAc"] * math.sqrt(2 / 3),
                "dSeparationKm": i["separationKm"],
                "Tsource": i[f"{converter}HotK"],
                "Tsink": i[f"{converter}ColdK"],
            },
            kwe,
        )

    for k, kwe in enumerate(nasa["powerKwe"]):
        for converter in ("brayton", "stirling"):
            assert mass(converter, kwe) == pytest.approx(1000 * nasa[f"{converter}T"][k] / i["growthAllowance"], rel=0.055)
    # Not fitted: several small Stirling systems against one, by mass alone.
    for count, total_kwe, ratio in nasa["stirlingSplits"]:
        assert count * mass("stirling", total_kwe / count) / mass("stirling", total_kwe) == pytest.approx(ratio, rel=0.065)


def test_doses_from_several_reactors_add_at_nasas_distances_v054() -> None:
    row = item("colozza-2020-reactor-distance")
    distances = row["expected"]["distanceKm"]

    def shield(count: int, separation_km: float) -> float:
        return fission_shield_kg({**DEFAULTS, "nReactors": count, "dSeparationKm": separation_km}, 200)

    for count, distance in zip(row["inputs"]["reactors"], distances, strict=True):
        assert shield(count, distance) == pytest.approx(shield(1, distances[0]), rel=0.01)
