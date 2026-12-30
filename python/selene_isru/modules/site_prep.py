from __future__ import annotations

import math
from typing import Any

from ..constants import c
from .fleet import mining_energy

RAD = math.pi / 180


def landing_zone_geometry(params: dict[str, Any]) -> dict[str, float]:
    """One prepared landing zone and the berm that shields its neighbours (Gelino et al. 2026) [m, m^3, deg].

    The zone holds a lander anywhere in its landing accuracy. The berm's toe starts at the zone's edge; its
    full height spans the tangents from the landing circle to the zone it protects, and ramps run it out at
    both ends."""
    slope = math.tan(c("betaBermDeg") * RAD)
    h = params["hLandingBermM"]
    crest = c("wBermCrestM")
    zone_r = params["aLandingM"] + params["dLanderM"] / 2
    crest_r = zone_r + crest / 2 + h / slope
    half_span = (params["aLandingM"] + zone_r) / 2 / math.sqrt(1 - ((zone_r - params["aLandingM"]) / (2 * crest_r)) ** 2)
    crest_length = 2 * crest_r * math.asin(min(1.0, half_span / crest_r))
    section = crest * h + h**2 / slope
    ramp_length = h / math.tan(c("betaRampDeg") * RAD)
    ramp = ramp_length * ((crest * h) / 2 + h**2 / (3 * slope))
    return {
        "zoneDiameterM": 2 * zone_r,
        "spacingM": 2 * crest_r,
        "crestLengthM": crest_length,
        "cutM3": math.pi * zone_r**2 * params["zLandingZoneM"],
        "bermM3": crest_length * section + 2 * ramp,
        "ejectaAngleDeg": math.atan((h + params["zLandingZoneM"]) / (crest_r + crest / 2 + params["aLandingM"])) / RAD,
    }


def habitat_cover_kg(params: dict[str, Any]) -> float:
    """Raw regolith in a uniform layer over a hemispherical habitat [kg]."""
    r = params["dHabitatM"] / 2
    return c("rhoBerm") * ((2 * math.pi) / 3) * ((r + params["tHabitatCoverM"]) ** 3 - r**3)


def haul_road(params: dict[str, Any]) -> dict[str, float]:
    """A graded and compacted soil road round the haul loop, and the machines landed for it; mirrors `haulRoad`."""
    km = (3 * params["haulDistanceM"]) / 1000 if params["haulRoad"] == "graded" else 0
    return {
        "km": km,
        "days": (km * c("tRoadHPerKm")) / params["excavatorHoursPerDay"],
        "energyKWh": km * c("eRoadKWhPerKm"),
        "massKg": c("mRoadMachineKg") if km > 0 else 0,
    }


def simulate_site_prep(
    params: dict[str, Any], fleet_kg_per_day: float, mining_kg_per_day: float, n_missions: int, pad: dict[str, float],
    road: dict[str, float],
    tailings_kg_per_day: float = 0,
) -> dict[str, Any]:
    """Landing zones, berms, and habitat cover, moved by the plant's fleet and any excavators landed for the job.

    What the zones' cuts yield fills the berms and the cover first, so the fleet moves the larger of cut and
    fill."""
    landing_zones = math.floor(params["nLandingZones"])
    zone = landing_zone_geometry(params)
    zone_cut_kg = landing_zones * zone["cutM3"] * params["rhoReg"]
    landing_berm_kg = landing_zones * zone["bermM3"] * c("rhoBerm")
    cover_kg = habitat_cover_kg(params)
    heaped_kg = max(zone_cut_kg, landing_berm_kg + cover_kg)
    alongside = params["sitePrepTiming"] == "alongside"
    rate = max(0.0, fleet_kg_per_day - mining_kg_per_day) if alongside else fleet_kg_per_day
    # Tailings only fill, and only once the plant runs: the zones' cuts are the fleet's either way.
    tailings_rate = tailings_kg_per_day if alongside and params["fillSource"] == "tailings" else 0
    cut_days = 0.0 if zone_cut_kg == 0 else zone_cut_kg / rate if rate > 0 else None
    together = rate + tailings_rate
    if heaped_kg == 0:
        days: float | None = 0.0
    elif cut_days is None or together <= 0:
        days = None
    else:
        days = max(cut_days, heaped_kg / together)
    tailings_fill_kg = 0 if days is None else min(heaped_kg - zone_cut_kg, tailings_rate * days)
    moved_kg = heaped_kg - tailings_fill_kg
    warnings: list[dict[str, Any]] = []
    ejecta_limit_deg = 2 * c("ejectaAngleDeg")
    if landing_zones > 0 and zone["ejectaAngleDeg"] < ejecta_limit_deg:
        warnings.append(
            {
                "id": "landing-ejecta",
                "severity": "caution",
                "module": "sitePrep",
                "message": "The landing berm stops ejecta only below twice the angle seen in the Apollo landings.",
                "value": zone["ejectaAngleDeg"],
                "limit": ejecta_limit_deg,
            }
        )
    if landing_zones > 0 and pad["pads"] == 0 and n_missions > landing_zones:
        warnings.append(
            {
                "id": "landing-zones-short",
                "severity": "info",
                "module": "sitePrep",
                "message": "The plant needs more landings than there are prepared zones; a bare zone holds one lander.",
                "value": n_missions,
                "limit": landing_zones,
            }
        )
    if days is None:
        warnings.append(
            {
                "id": "site-prep-no-capacity",
                "severity": "caution",
                "module": "sitePrep",
                "message": "Mining takes the whole fleet, so site works alongside production never finish; land extra excavators.",
                "value": mining_kg_per_day,
                "limit": fleet_kg_per_day,
            }
        )
    return {
        "landingZones": landing_zones,
        "landingZoneDiameterM": zone["zoneDiameterM"],
        "landingSpacingM": zone["spacingM"],
        "ejectaAngleDeg": zone["ejectaAngleDeg"],
        "zoneCutKg": zone_cut_kg,
        "landingBermKg": landing_berm_kg,
        "habitatCoverKg": cover_kg,
        "tailingsFillKg": tailings_fill_kg,
        "movedKg": moved_kg,
        "days": days,
        "energyKWh": (mining_energy(params)["totalJPerKg"] * moved_kg) / 3_600_000,
        "extraExcavatorKg": math.floor(params["nPrepExcavators"]) * params["excavatorMassKg"],
        "coverPressurePa": c("rhoBerm") * c("gL") * params["tHabitatCoverM"],
        "landingPads": pad["pads"],
        "padAreaM2": pad["innerM2"] + pad["outerM2"],
        "padDays": pad["days"],
        "padEnergyKWh": pad["energyKWh"],
        "padMassKg": pad["massKg"],
        "roadKm": road["km"],
        "roadDays": road["days"],
        "roadEnergyKWh": road["energyKWh"],
        "roadMassKg": road["massKg"],
        "warnings": warnings,
    }
