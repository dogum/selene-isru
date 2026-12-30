from __future__ import annotations

import json
import random
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))

from selene_isru import (  # noqa: E402
    DEFAULTS,
    PARAM_META,
    campaign_timeline,
    refuel_timeline,
    sample_uncertainty,
    simulate,
    simulate_timeseries,
    size_to_demand,
)
from selene_isru.modules.site_profile import RIDGE_SUNLIGHT  # noqa: E402
from selene_isru.normalize import normalize_params  # noqa: E402

OUT_PATH = ROOT / "packages" / "engine" / "test" / "golden_vectors.json"
DYNAMICS_OUT_PATH = ROOT / "packages" / "engine" / "test" / "dynamics_vectors.json"
SEED = 42
N_SAMPLES = 200
FIXTURE_SIGNIFICANT_DIGITS = 14


def canonicalize_numbers(value: Any) -> Any:
    """Remove platform-specific last-bit noise from committed JSON fixtures."""
    if isinstance(value, float):
        if value == 0:
            return 0.0
        return float(format(value, f".{FIXTURE_SIGNIFICANT_DIGITS}g"))
    if isinstance(value, list):
        return [canonicalize_numbers(item) for item in value]
    if isinstance(value, dict):
        return {key: canonicalize_numbers(item) for key, item in value.items()}
    return value


def numeric_param_keys() -> list[str]:
    keys: list[str] = []
    for key, meta in PARAM_META.items():
        default = DEFAULTS[key]
        if isinstance(default, (int, float)) and not isinstance(default, bool):
            if isinstance(meta.get("min"), (int, float)) and isinstance(meta.get("max"), (int, float)):
                keys.append(key)
    return keys


def latin_hypercube_samples() -> list[dict[str, Any]]:
    rng = random.Random(SEED)
    keys = numeric_param_keys()
    columns: dict[str, list[float]] = {}

    for key in keys:
        meta = PARAM_META[key]
        lower = float(meta["min"])
        upper = float(meta["max"])
        if lower == upper:
            values = [lower for _ in range(N_SAMPLES)]
        else:
            values = [lower + ((i + rng.random()) / N_SAMPLES) * (upper - lower) for i in range(N_SAMPLES)]
            rng.shuffle(values)
        columns[key] = values

    samples: list[dict[str, Any]] = []
    for i in range(N_SAMPLES):
        params = {key: columns[key][i] for key in keys}
        params["site"] = "ridge" if i % 7 == 3 else "equatorial" if i % 2 == 0 else "polar"
        params["enableSabatier"] = i % 3 == 0
        params["polarProduct"] = "propellant" if i % 4 == 1 else "water"
        params["polarLayout"] = "ridge" if i % 6 in (1, 5) else "crater"
        params["craterSupply"] = "beam" if i % 4 == 0 else "cable"
        params["storageType"] = "battery" if i % 5 == 3 else "fuelCell"
        # Several reactors in one sample of four, near-term masses in one of five.
        params["nReactors"] = params["nReactors"] if i % 4 == 2 else 1
        params["nReactorsSpare"] = params["nReactorsSpare"] if i % 8 == 6 else 0
        params["fissionMassBasis"] = "nearTerm" if i % 5 == 1 else "megawatt"
        params["minePower"] = ("cable", "beam", "reactor")[(i // 6) % 3]
        params["refuelDemand"] = "lander" if i % 5 < 2 else "depot" if i % 5 == 3 else "none"
        params["landerFuel"] = "methane" if i % 7 in (2, 5) else "hydrogen"
        params["equatorialProcess"] = "ilmenite" if i % 4 == 2 else "mre"
        params["ilmFeed"] = "basalt" if i % 8 == 6 else "soil"
        params["fissionConverter"] = "stirling" if i % 6 == 4 else "thermoelectric" if i % 11 == 7 else "brayton"
        ridges = ["manual", *RIDGE_SUNLIGHT]
        params["ridgeLocation"] = ridges[(i // 7) % len(ridges)]
        # Equatorial samples are the even ones; every other pair of them stands near an Apollo landing.
        params["mareLocation"] = ("manual", "apollo-11", "manual", "apollo-12", "manual", "apollo-15", "manual", "apollo-17")[(i // 4) % 8]
        # Every soil at a site that melts it: the ridge samples step by seven, the equatorial ones by two.
        params["soilType"] = ("site", "custom", "highTiMare", "highlands", "lowTiMare")[(i // 3) % 5]
        params["fissionSiting"] = "buried" if i % 7 == 3 else "berm" if i % 7 == 5 else "terrain" if i % 7 == 1 else "surface"
        params["cableForm"] = "dc" if i % 5 == 2 else "ac"
        params["sitePrepTiming"] = "alongside" if i % 3 == 1 else "before"
        params["padMethod"] = "polymer" if i % 4 == 1 else "gravel" if i % 4 == 3 else "sintered"
        layouts = ["2x50", "4x50", "2x100", "3x50", "1x100"]
        params["powerStrings"] = layouts[(i // 9) % len(layouts)] if i % 9 == 5 else "4x25"
        params["deliveryLander"] = "refuelled" if i % 5 in (1, 3) else "expendable"
        # Converters off their design temperature in one sample of three.
        params["dTBraytonDerateK"] = params["dTBraytonDerateK"] if i % 3 == 2 else 0
        samples.append(params)

    return samples


def named_scenarios() -> list[tuple[str, dict[str, Any]]]:
    scenarios: list[tuple[str, dict[str, Any]]] = []
    profiles = {
        "default": _profile_default,
        "min": _profile_min,
        "max": _profile_max,
        "mixed": _profile_mixed,
    }
    for site in ("equatorial", "polar", "ridge"):
        for name, build in profiles.items():
            params = build(site)
            scenarios.append((f"{site}-{name}", params))
    imported_profile = json.dumps({
        "version": 1,
        "name": "Parity ridge cycle",
        "points": [
            {"hour": 0, "illumination": 1, "receiverVisibility": 1, "surfaceTemperatureK": 210},
            {"hour": 12, "illumination": 0, "receiverVisibility": 0, "surfaceTemperatureK": 50},
            {"hour": 24, "illumination": 1, "receiverVisibility": 1, "surfaceTemperatureK": 210},
        ],
    }, separators=(",", ":"))
    scenarios.append(("polar-imported-profile", {"site": "polar", "polarProfileMode": "profile", "polarProfileData": imported_profile}))
    beams = {"site": "polar", "craterSupply": "beam"}
    scenarios.append(("polar-crater-beams", beams))
    scenarios.append(("polar-beams-imported-profile", {**beams, "polarProfileMode": "profile", "polarProfileData": imported_profile}))
    scenarios.append(("equatorial-batteries", {"storageType": "battery"}))
    scenarios.append(("ridge-batteries", {"site": "ridge", "storageType": "battery"}))
    scenarios.append(("two-reactors-one-spare", {"nReactors": 2, "nReactorsSpare": 1}))
    scenarios.append(("near-term-brayton-units", {"fissionMassBasis": "nearTerm", "nReactors": 11}))
    scenarios.append(("near-term-stirling-camp", {"site": "ridge", "targetKgPerDay": 100, "fissionMassBasis": "nearTerm", "fissionConverter": "stirling", "nReactors": 2, "fissionSiting": "terrain"}))
    scenarios.append(("polar-crater-cable-dc", {"site": "polar", "cableForm": "dc", "dCraterCableKm": 4, "fCraterCableLoss": 0.02}))
    scenarios.append(("ridge-imported-profile", {"site": "ridge", "polarProfileMode": "profile", "polarProfileData": imported_profile}))
    scenarios.append(("ridge-no-outpost-clps", {"site": "ridge", "outpostLoadKw": 0, "targetKgPerDay": 10, "landerPayloadKg": 2000}))
    scenarios.append(("ridge-shared-refuel", {"site": "ridge", "refuelDemand": "lander", "landerPayloadKg": 8000, "deploymentManifest": "shared"}))
    scenarios.append(("ridge-manual-light", {"site": "ridge", "ridgeLocation": "manual"}))
    # Campaign ledger: multi-lander deployment, and a pilot charged by mass share.
    scenarios.append(("equatorial-campaign-multi-lander", {"targetKgPerDay": 10000, "landingsPerYear": 2}))
    outages = json.dumps(
        {"version": 1, "name": "receiver outages", "points": [{"hour": h, "illumination": 0.8, "receiverVisibility": v} for h, v in ((0, 1), (50, 0), (100, 1))]}
    )
    for supply in ("cable", "beam"):
        layout = {"site": "polar", "polarLayout": "ridge", "minePower": supply, "polarProfileMode": "profile", "polarProfileData": outages}
        scenarios.append((f"polar-ridge-{supply}-receiver-outages", layout))
    scenarios.append(
        ("polar-ridge-bermed-mine-reactor", {"site": "polar", "polarLayout": "ridge", "minePower": "reactor", "fissionSiting": "berm", "targetKgPerDay": 10})
    )
    scenarios.append(("equatorial-four-trains", {"targetKgPerDay": 10000, "landingsPerYear": 2, "nPlantTrains": 4}))
    scenarios.append(
        ("ridge-trains-crew-sorties", {"site": "ridge", "landerPayloadKg": 12000, "nPlantTrains": 8, "refuelDemand": "lander", "sortiesPerYear": 12})
    )
    # Cargo hauled down from orbit on the plant's own propellant.
    trains = {"landerPayloadKg": 12000, "nPlantTrains": 8, "deliveryLander": "refuelled"}
    scenarios.append(("equatorial-hauled-spares", {"deliveryLander": "refuelled"}))
    scenarios.append(("ridge-hauled-trains", {"site": "ridge", **trains}))
    scenarios.append(("ridge-hauled-trains-crew-sorties", {"site": "ridge", **trains, "refuelDemand": "lander", "sortiesPerYear": 6}))
    scenarios.append(
        ("polar-hauled-shared", {"site": "polar", "polarProduct": "propellant", **trains, "deploymentManifest": "shared", "refuelDemand": "lander", "sortiesPerYear": 4})
    )
    scenarios.append(("polar-campaign-shared-pilot", {"site": "polar", "targetKgPerDay": 10, "deploymentManifest": "shared"}))
    # Propellant mode: the NASA baseline rate and a richer mixture ratio.
    scenarios.append(("polar-propellant-baseline", {"site": "polar", "polarProduct": "propellant", "targetKgPerDay": 67.26}))
    scenarios.append(("polar-propellant-of55", {"site": "polar", "polarProduct": "propellant", "mixtureRatio": 5.5, "chiIce": 0.02}))
    # NASA's own layout for that case, on each way of powering its mine.
    for supply in ("cable", "beam", "reactor"):
        ridge = {"site": "polar", "polarLayout": "ridge", "minePower": supply, "polarProduct": "propellant", "targetKgPerDay": 67.26}
        scenarios.append((f"polar-ridge-plant-{supply}", ridge))
    # Refuelling demand: Chen et al.'s crewed sortie from LLO at the equator,
    # and an NRHO tanker cadence on polar propellant with passive storage.
    scenarios.append(("equatorial-refuel-crew-sortie", {"refuelDemand": "lander"}))
    # Metal used on site, capped by what the plant makes, and tailings heaped as fill.
    scenarios.append(("equatorial-metal", {"metalUsedKgPerYear": 20000}))
    scenarios.append(("equatorial-metal-between-sorties", {"refuelDemand": "lander", "metalUsedKgPerYear": 200000, "fMetalSubstitution": 1}))
    scenarios.append(("ridge-metal-hauled-sorties", {"site": "ridge", "metalUsedKgPerYear": 30000, "refuelDemand": "lander", "deliveryLander": "refuelled", "landerPayloadKg": 12000, "nPlantTrains": 4}))
    scenarios.append(("ilmenite-metal-tailings", {"equatorialProcess": "ilmenite", "metalUsedKgPerYear": 200000, "targetKgPerDay": 100, "sitePrepTiming": "alongside", "fillSource": "tailings", "nLandingZones": 2, "tHabitatCoverM": 2.5}))
    scenarios.append(("haul-road-long", {"haulRoad": "graded", "haulDistanceM": 1000, "nLandingZones": 1}))
    scenarios.append(("polar-road-short-fast", {"site": "polar", "haulRoad": "graded", "haulDistanceM": 20, "excavatorSpeedMps": 1, "sitePrepTiming": "alongside", "nPlantTrains": 3}))
    scenarios.append(("polar-tailings-cover", {"site": "polar", "sitePrepTiming": "alongside", "fillSource": "tailings", "tHabitatCoverM": 2.5}))
    # Dose behind a cover inside the measured curve, past its end, and with the crew never outside.
    scenarios.append(("dose-half-metre", {"tHabitatCoverM": 0.5, "hoursOutsidePerWeek": 40}))
    scenarios.append(("dose-deep-cover", {"site": "ridge", "tHabitatCoverM": 4.5, "hoursOutsidePerWeek": 0}))
    # Tankers to an orbiting depot: oxygen from soil, both components from ice, and the same tankers bringing cargo down.
    scenarios.append(("equatorial-depot", {"refuelDemand": "depot"}))
    scenarios.append(("polar-depot", {"site": "polar", "polarProduct": "propellant", "refuelDemand": "depot"}))
    scenarios.append(("ridge-depot-hauled-trains", {"site": "ridge", "refuelDemand": "depot", "landerPayloadKg": 12000, "nPlantTrains": 8, "deliveryLander": "refuelled"}))
    scenarios.append(("equatorial-depot-hauled-extra-tanker", {"refuelDemand": "depot", "deliveryLander": "refuelled", "targetKgPerDay": 1030, "depotFlightsPerTanker": 6}))
    # Methane landers: fuel from Earth at a soil plant, from the Sabatier loop at the pole, hauling cargo there too.
    methane = {"landerFuel": "methane", "refuelDemand": "lander"}
    scenarios.append(("equatorial-refuel-methane", methane))
    scenarios.append(("polar-refuel-methane", {"site": "polar", "enableSabatier": True, **methane, "sortiesPerYear": 4, "McargoDown": 5000}))
    scenarios.append(("polar-hauled-methane", {"site": "polar", "enableSabatier": True, "landerFuel": "methane", "deliveryLander": "refuelled"}))
    scenarios.append(
        (
            "polar-propellant-refuel-nrho",
            {
                "site": "polar",
                "polarProduct": "propellant",
                "refuelDemand": "lander",
                "sortiesPerYear": 8,
                "dvDescent": 2700,
                "dvAscent": 2700,
                "McargoDown": 5000,
                "cryoControlMode": "passive",
            },
        )
    )
    # Ilmenite reduction: Eagle's mare soil plant, and a high-Ti soil whose
    # concentrate grade is no better than its feed, under a crewed sortie.
    scenarios.append(("equatorial-ilmenite-eagle", {"equatorialProcess": "ilmenite"}))
    scenarios.append(("equatorial-ilmenite-basalt-eagle", {"equatorialProcess": "ilmenite", "ilmFeed": "basalt"}))
    scenarios.append(("fission-stirling-lithium", {"fissionConverter": "stirling", "Tsource": 1050, "Tsink": 500}))
    scenarios.append(("fission-buried-100m", {"fissionSiting": "buried", "dSeparationKm": 0.1}))
    scenarios.append(("fission-terrain-300m", {"fissionSiting": "terrain", "dSeparationKm": 0.3, "site": "ridge"}))
    scenarios.append(("brayton-derated-250", {"dTBraytonDerateK": 250}))
    scenarios.append(("brayton-hot-radiator", {"Tsource": 1300, "Tsink": 480, "dTBraytonDerateK": 40, "powerStrings": "3x50"}))
    scenarios.append(("fission-berm-200m", {"fissionSiting": "berm", "dSeparationKm": 0.2, "site": "polar"}))
    scenarios.append(("site-prep-polar-before", {"site": "polar", "nLandingZones": 3, "tHabitatCoverM": 2.5}))
    scenarios.append(("site-prep-alongside-extra", {"nLandingZones": 1, "sitePrepTiming": "alongside", "nPrepExcavators": 4}))
    scenarios.append(("landing-pad-sintered", {"nLandingPads": 1}))
    scenarios.append(("landing-pad-polymer-polar", {"site": "polar", "nLandingPads": 2, "padMethod": "polymer"}))
    dusty = {"site": "polar", "targetKgPerDay": 50, "nDustLandingsPerYear": 4, "dArrayLandingKm": 0.5}
    scenarios.append(("array-dust-cleaned", {**dusty, "dustCleanYears": 0.5}))
    scenarios.append(("array-dust-pad", {**dusty, "nLandingPads": 1}))
    scenarios.append(("fission-cable-dc", {"cableForm": "dc"}))
    scenarios.append(("fission-strings-2x100", {"powerStrings": "2x100"}))
    scenarios.append(("fission-thermoelectric-sige", {"fissionConverter": "thermoelectric", "Tsource": 1250, "Tsink": 750}))
    scenarios.append(
        (
            "equatorial-ilmenite-unconcentrated-refuel",
            {"equatorialProcess": "ilmenite", "fIlmenite": 0.2, "ilmConcentrateGrade": 0.15, "refuelDemand": "lander"},
        )
    )
    return scenarios


CAMPAIGN_VECTORS: list[tuple[str, dict[str, Any], float]] = [
    ("equatorial-multi-lander-timeline", {"targetKgPerDay": 10000, "landingsPerYear": 2}, 90),
    ("polar-shared-pilot-timeline", {"site": "polar", "targetKgPerDay": 10, "deploymentManifest": "shared"}, 120),
    (
        "ridge-trains-crew-sorties-timeline",
        {"site": "ridge", "landerPayloadKg": 12000, "nPlantTrains": 8, "refuelDemand": "lander", "sortiesPerYear": 12},
        90,
    ),
    ("ridge-metal-timeline", {"site": "ridge", "metalUsedKgPerYear": 30000, "landerPayloadKg": 12000, "nPlantTrains": 4}, 90),
    (
        "ridge-depot-timeline",
        {"site": "ridge", "refuelDemand": "depot", "landerPayloadKg": 12000, "nPlantTrains": 8, "deliveryLander": "refuelled"},
        90,
    ),
    (
        "ridge-hauled-trains-timeline",
        {"site": "ridge", "landerPayloadKg": 12000, "nPlantTrains": 8, "deliveryLander": "refuelled"},
        90,
    ),
    (
        "ridge-hauled-trains-crew-timeline",
        {"site": "ridge", "landerPayloadKg": 12000, "nPlantTrains": 8, "deliveryLander": "refuelled", "refuelDemand": "lander", "sortiesPerYear": 1},
        90,
    ),
]


def _campaign_vector(name: str, params: dict[str, Any], step_days: float) -> dict[str, Any]:
    normalized, _ = normalize_params(params)
    return {"name": name, "params": params, "stepDays": step_days, "result": campaign_timeline(normalized, simulate(normalized), step_days)}


REFUEL_VECTORS: list[tuple[str, dict[str, Any]]] = [
    ("equatorial-crew-sortie-drawdown", {"refuelDemand": "lander"}),
    (
        "polar-propellant-tanker-drawdown",
        {"site": "polar", "polarProduct": "propellant", "refuelDemand": "lander", "sortiesPerYear": 8, "McargoDown": 5000},
    ),
    (
        "ridge-trains-drawdown",
        {"site": "ridge", "landerPayloadKg": 12000, "nPlantTrains": 8, "refuelDemand": "lander", "sortiesPerYear": 12},
    ),
]


def _refuel_vector(name: str, params: dict[str, Any]) -> dict[str, Any]:
    normalized, _ = normalize_params(params)
    return {"name": name, "params": params, "result": refuel_timeline(normalized, simulate(normalized))}


SIZING_VECTORS: list[tuple[str, dict[str, Any]]] = [
    ("equatorial-crew-sortie-sized", {"refuelDemand": "lander"}),
    ("equatorial-ilmenite-tanker-sized", {"equatorialProcess": "ilmenite", "refuelDemand": "lander", "sortiesPerYear": 8, "McargoDown": 5000}),
    ("polar-propellant-crew-sized", {"site": "polar", "polarProduct": "propellant", "refuelDemand": "lander"}),
    (
        "polar-propellant-passive-sized",
        {"site": "polar", "polarProduct": "propellant", "refuelDemand": "lander", "cryoControlMode": "passive", "sortiesPerYear": 4},
    ),
    (
        "equatorial-light-lander-at-min",
        {
            "refuelDemand": "lander",
            "sortiesPerYear": 0.5,
            "McargoDown": 0,
            "McargoUp": 0,
            "MdryReusable": 2000,
            "dvDescent": 1800,
            "dvAscent": 1700,
            "IspReusable": 465,
        },
    ),
    (
        "equatorial-heavy-weekly-at-max",
        {
            "refuelDemand": "lander",
            "sortiesPerYear": 52,
            "McargoDown": 60000,
            "McargoUp": 30000,
            "dvDescent": 3200,
            "dvAscent": 3000,
            "IspReusable": 350,
        },
    ),
    (
        "polar-passive-thin-mli-at-max",
        {"site": "polar", "polarProduct": "propellant", "refuelDemand": "lander", "cryoControlMode": "passive", "Nmli": 5},
    ),
    (
        "polar-capacity-limited-cooler-interior",
        {
            "site": "polar",
            "polarProduct": "propellant",
            "refuelDemand": "lander",
            "sortiesPerYear": 0.5,
            "cryoControlMode": "capacity-limited",
            "Nmli": 10,
            "coolerCapacityW": 3000,
            "reserveDays": 120,
        },
    ),
    (
        "polar-capacity-limited-cooler-narrow-window",
        {
            "site": "polar",
            "polarProduct": "propellant",
            "refuelDemand": "lander",
            "sortiesPerYear": 1.17,
            "cryoControlMode": "capacity-limited",
            "Nmli": 10,
            "coolerCapacityW": 3000,
            "reserveDays": 120,
        },
    ),
    (
        "polar-capacity-limited-cooler-unmet",
        {
            "site": "polar",
            "polarProduct": "propellant",
            "refuelDemand": "lander",
            "sortiesPerYear": 2,
            "cryoControlMode": "capacity-limited",
            "Nmli": 10,
            "coolerCapacityW": 3000,
            "reserveDays": 120,
        },
    ),
    ("polar-water-no-demand", {"site": "polar", "refuelDemand": "lander"}),
]


def _sizing_vector(name: str, params: dict[str, Any]) -> dict[str, Any]:
    return {"name": name, "params": params, "result": size_to_demand(params)}


def _profile_default(site: str) -> dict[str, Any]:
    return {"site": site, "enableSabatier": site == "polar"}


def _profile_min(site: str) -> dict[str, Any]:
    params: dict[str, Any] = {"site": site, "enableSabatier": False}
    for key, meta in PARAM_META.items():
        if key in ("site", "enableSabatier"):
            continue
        if isinstance(DEFAULTS[key], (int, float)) and not isinstance(DEFAULTS[key], bool):
            params[key] = meta.get("min", DEFAULTS[key])
    return params


def _profile_max(site: str) -> dict[str, Any]:
    params: dict[str, Any] = {"site": site, "enableSabatier": site == "polar"}
    for key, meta in PARAM_META.items():
        if key in ("site", "enableSabatier"):
            continue
        if isinstance(DEFAULTS[key], (int, float)) and not isinstance(DEFAULTS[key], bool):
            params[key] = meta.get("max", DEFAULTS[key])
    return params


def _profile_mixed(site: str) -> dict[str, Any]:
    params: dict[str, Any] = {"site": site, "enableSabatier": site == "polar"}
    flip = False
    for key, meta in PARAM_META.items():
        if key in ("site", "enableSabatier"):
            continue
        if isinstance(DEFAULTS[key], (int, float)) and not isinstance(DEFAULTS[key], bool):
            params[key] = meta.get("max" if flip else "min", DEFAULTS[key])
            flip = not flip
    return params


def main() -> None:
    vectors: list[dict[str, Any]] = []
    # Simulate the inputs as the fixture will store them, so both implementations solve the same case.
    for i, params in enumerate(canonicalize_numbers(latin_hypercube_samples())):
        vectors.append({"name": f"lhs-{i:03d}", "params": params, "result": simulate(params)})
    for name, params in named_scenarios():
        vectors.append({"name": name, "params": params, "result": simulate(params)})

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with OUT_PATH.open("w", encoding="utf-8") as handle:
        golden = canonicalize_numbers({"schemaVersion": 1, "seed": SEED, "vectors": vectors})
        json.dump(golden, handle, indent=2, allow_nan=False)
        handle.write("\n")

    dynamics = {
        "schemaVersion": 1,
        "seed": SEED,
        "timeseries": [
            {
                "name": "default-solar-cycle",
                "params": {},
                "opts": {"cycles": 1, "samplesPerCycle": 12},
                "result": simulate_timeseries({}, {"cycles": 1, "samplesPerCycle": 12}),
            },
            {
                "name": "polar-cycle",
                "params": {"site": "polar", "targetKgPerDay": 500},
                "opts": {"cycles": 2, "samplesPerCycle": 8},
                "result": simulate_timeseries({"site": "polar", "targetKgPerDay": 500}, {"cycles": 2, "samplesPerCycle": 8}),
            },
            {
                "name": "polar-imported-profile-cycle",
                "params": {"site": "polar", "polarProfileMode": "profile", "polarProfileData": dict(named_scenarios())["polar-imported-profile"]["polarProfileData"]},
                "opts": {"cycles": 1, "samplesPerCycle": 12},
                "result": simulate_timeseries({"site": "polar", "polarProfileMode": "profile", "polarProfileData": dict(named_scenarios())["polar-imported-profile"]["polarProfileData"]}, {"cycles": 1, "samplesPerCycle": 12}),
            },
            {
                "name": "ridge-outpost-cycle",
                "params": {"site": "ridge", "targetKgPerDay": 100},
                "opts": {"cycles": 1, "samplesPerCycle": 8},
                "result": simulate_timeseries({"site": "ridge", "targetKgPerDay": 100}, {"cycles": 1, "samplesPerCycle": 8}),
            },
            {
                "name": "ridge-measured-batteries",
                "params": {"site": "ridge", "targetKgPerDay": 100, "storageType": "battery"},
                "opts": {"cycles": 1, "samplesPerCycle": 8},
                "result": simulate_timeseries({"site": "ridge", "targetKgPerDay": 100, "storageType": "battery"}, {"cycles": 1, "samplesPerCycle": 8}),
            },
        ],
        "uncertainty": [
            {
                "name": "default-target-mining",
                "base": {},
                "spec": [{"key": "targetKgPerDay", "rel": 0.08}, {"key": "eMining", "rel": 0.15}],
                "opts": {"n": 32, "seed": SEED},
                "result": sample_uncertainty(
                    {},
                    [{"key": "targetKgPerDay", "rel": 0.08}, {"key": "eMining", "rel": 0.15}],
                    {"n": 32, "seed": SEED},
                ),
            },
            {
                "name": "polar-ice",
                "base": {"site": "polar"},
                "spec": [{"key": "chiIce", "rel": 0.2}, {"key": "secLiquefaction", "rel": 0.1}],
                "opts": {"n": 32, "seed": 7},
                "result": sample_uncertainty(
                    {"site": "polar"},
                    [{"key": "chiIce", "rel": 0.2}, {"key": "secLiquefaction", "rel": 0.1}],
                    {"n": 32, "seed": 7},
                ),
            },
        ],
        "campaign": [_campaign_vector(name, params, step) for name, params, step in CAMPAIGN_VECTORS],
        "refuel": [_refuel_vector(name, params) for name, params in REFUEL_VECTORS],
        "sizing": [_sizing_vector(name, params) for name, params in SIZING_VECTORS],
    }
    with DYNAMICS_OUT_PATH.open("w", encoding="utf-8") as handle:
        json.dump(canonicalize_numbers(dynamics), handle, indent=2, allow_nan=False)
        handle.write("\n")


if __name__ == "__main__":
    main()
