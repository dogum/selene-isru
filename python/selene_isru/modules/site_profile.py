from __future__ import annotations

import json
import math
from typing import Any

from ..constants import MARE_SITES, RIDGE_LIGHT, c


# Average sunlight [1] and longest shadow [h] a mast sees at each named ridge.
RIDGE_SUNLIGHT = {
    "connecting-ridge": (c("fSunConnectingRidge"), c("hDarkConnectingRidge")),
    "shackleton-rim": (c("fSunShackletonRim"), c("hDarkShackletonRim")),
    "peak-near-shackleton": (c("fSunPeakNearShackleton"), c("hDarkPeakNearShackleton")),
    "de-gerlache-rim": (c("fSunDeGerlacheRim"), c("hDarkDeGerlacheRim")),
    "leibnitz-beta": (c("fSunLeibnitzBeta"), c("hDarkLeibnitzBeta")),
    "malapert-massif": (c("fSunMalapertMassif"), c("hDarkMalapertMassif")),
}


# Diviner within 1 km of each named ridge: mean at 2 cm, warmest, and coldest surface [K].
RIDGE_TEMPERATURES = {
    "connecting-ridge": (c("TmeanConnectingRidge"), c("TmaxConnectingRidge"), c("TminConnectingRidge")),
    "shackleton-rim": (c("TmeanShackletonRim"), c("TmaxShackletonRim"), c("TminShackletonRim")),
    "peak-near-shackleton": (c("TmeanPeakNearShackleton"), c("TmaxPeakNearShackleton"), c("TminPeakNearShackleton")),
    "de-gerlache-rim": (c("TmeanDeGerlacheRim"), c("TmaxDeGerlacheRim"), c("TminDeGerlacheRim")),
    "leibnitz-beta": (c("TmeanLeibnitzBeta"), c("TmaxLeibnitzBeta"), c("TminLeibnitzBeta")),
    "malapert-massif": (c("TmeanMalapertMassif"), c("TmaxMalapertMassif"), c("TminMalapertMassif")),
}


def measured_ridge(params: dict[str, Any]) -> str | None:
    """The named ridge a case stands on, or None for a hand-set or other site."""
    return params["ridgeLocation"] if params["site"] == "ridge" and params["ridgeLocation"] != "manual" else None


def mare_site(params: dict[str, Any]) -> dict[str, Any] | None:
    """The Apollo ground an equatorial case stands on, or None for a typical mare or another site."""
    return MARE_SITES[params["mareLocation"]] if params["site"] == "equatorial" and params["mareLocation"] != "manual" else None


def mare_cycle(params: dict[str, Any]) -> tuple[float, float]:
    """Daylight and darkness at the equatorial site [h]; mountains around a named site lengthen its night."""
    site = mare_site(params)
    night = c("tNight") if site is None else float(site["nightHours"])
    return c("tDay") + c("tNight") - night, night


def ground_temperatures(params: dict[str, Any]) -> tuple[float, float, float]:
    """Mean, warmest, and coldest ground [K] where a case's reactors dig and its arrays stand."""
    if params["site"] == "ridge" and params["ridgeLocation"] != "manual":
        return RIDGE_TEMPERATURES[params["ridgeLocation"]]
    rim = RIDGE_TEMPERATURES["shackleton-rim"]
    if params["site"] == "polar":
        return rim
    return params["Tambient"], params["Tsurface"], rim[2] if params["site"] == "ridge" else c("TnightEquator")


def polar_light(params: dict[str, Any]) -> tuple[float, float]:
    """The light a polar site runs on when no profile is imported: a named ridge's own, or the two inputs."""
    if params["site"] == "ridge" and params["ridgeLocation"] != "manual":
        return RIDGE_SUNLIGHT[params["ridgeLocation"]]
    return params["polarIlluminationFraction"], params["polarLongestShadowHours"]


def _scalar_profile(params: dict[str, Any]) -> dict[str, Any]:
    equatorial = params["site"] == "equatorial"
    if equatorial:
        light, shadow = mare_cycle(params)
        fraction = light / (light + shadow)
    else:
        fraction, shadow = polar_light(params)
    _, warmest, coldest = ground_temperatures(params)
    ridge = measured_ridge(params)
    day = shadow * fraction / (1 - fraction)
    cycle = day + shadow
    transition = min(1e-6, shadow / 1000)
    return {
        "mode": "scalar" if ridge is None else "record",
        "name": "One traced year of sunlight" if ridge is not None else "Equatorial lunar day/night cycle" if equatorial else "Sunlit ridge assumptions" if params["site"] == "ridge" else "Scalar polar assumptions",
        "cycleHours": cycle if ridge is None else RIDGE_LIGHT[ridge]["hours"],
        "averageIllumination": fraction,
        "averageReceiverVisibility": 1,
        "averageDeliveredFraction": fraction,
        "longestShadowHours": shadow,
        "longestReceiverOutageHours": shadow,
        "minimumSurfaceTemperatureK": coldest,
        "maximumSurfaceTemperatureK": warmest,
        "points": [] if ridge is not None else [
            {"hour": 0, "illumination": 1, "receiverVisibility": 1, "surfaceTemperatureK": warmest},
            {"hour": day, "illumination": 1, "receiverVisibility": 1, "surfaceTemperatureK": warmest},
            {"hour": day + transition, "illumination": 0, "receiverVisibility": 1, "surfaceTemperatureK": coldest},
            {"hour": cycle, "illumination": 0, "receiverVisibility": 1, "surfaceTemperatureK": coldest},
        ],
    }


def _sample_points(points: list[dict[str, float]], hour: float) -> dict[str, float]:
    cycle = points[-1]["hour"]
    t = ((hour % cycle) + cycle) % cycle
    index = 0
    while index < len(points) - 2 and points[index + 1]["hour"] < t:
        index += 1
    a = points[index]
    b = points[index + 1] if index + 1 < len(points) else a
    span = max(1e-12, b["hour"] - a["hour"])
    fraction = min(1, max(0, (t - a["hour"]) / span))

    def lerp(x: float, y: float) -> float:
        return x + (y - x) * fraction

    return {
        "hour": t,
        "illumination": lerp(a["illumination"], b["illumination"]),
        "receiverVisibility": lerp(a["receiverVisibility"], b["receiverVisibility"]),
        "surfaceTemperatureK": lerp(a["surfaceTemperatureK"], b["surfaceTemperatureK"]),
    }


def _longest_circular_outage(points: list[dict[str, float]], include_visibility: bool) -> float:
    cycle = points[-1]["hour"]
    bins = 1024
    dark: list[bool] = []
    for index in range(bins):
        point = _sample_points(points, ((index + 0.5) / bins) * cycle)
        delivered = point["illumination"] * (point["receiverVisibility"] if include_visibility else 1)
        dark.append(delivered <= 0.05)
    longest = 0
    run = 0
    for index in range(bins * 2):
        if dark[index % bins]:
            run = min(bins, run + 1)
            longest = max(longest, run)
        else:
            run = 0
    return longest / bins * cycle


def _parse_imported(params: dict[str, Any]) -> dict[str, Any] | None:
    payload = params["polarProfileData"]
    if not isinstance(payload, str) or not payload or len(payload) > 100_000:
        return None
    try:
        parsed = json.loads(payload)
    except (json.JSONDecodeError, TypeError):
        return None
    raw_points = parsed.get("points") if isinstance(parsed, dict) else None
    if not isinstance(raw_points, list) or not 2 <= len(raw_points) <= 512:
        return None
    points: list[dict[str, float]] = []
    for raw in raw_points:
        if not isinstance(raw, dict):
            return None
        hour = raw.get("hour")
        illumination = raw.get("illumination")
        # A plant on a ridge sits beside its arrays: a receiver only counts where power is beamed into the crater.
        supply = params["craterSupply"] if params["polarLayout"] == "crater" else params["minePower"]
        beamed = params["site"] == "polar" and supply == "beam"
        visibility = raw.get("receiverVisibility", 1) if beamed else 1
        temperature = raw.get("surfaceTemperatureK", ground_temperatures(params)[1])
        values = (hour, illumination, visibility, temperature)
        if any(not isinstance(value, (int, float)) or isinstance(value, bool) or not math.isfinite(value) for value in values):
            return None
        if hour < 0 or not 0 <= illumination <= 1 or not 0 <= visibility <= 1 or not 20 <= temperature <= 450:
            return None
        if points and hour <= points[-1]["hour"]:
            return None
        points.append({"hour": float(hour), "illumination": float(illumination), "receiverVisibility": float(visibility), "surfaceTemperatureK": float(temperature)})
    if abs(points[0]["hour"]) > 1e-9 or points[-1]["hour"] <= 0:
        return None
    cycle = points[-1]["hour"]
    illumination_integral = 0.0
    visibility_integral = 0.0
    delivered_integral = 0.0
    for a, b in zip(points, points[1:]):
        dt = b["hour"] - a["hour"]
        illumination_integral += 0.5 * (a["illumination"] + b["illumination"]) * dt
        visibility_integral += 0.5 * (a["receiverVisibility"] + b["receiverVisibility"]) * dt
        delivered_integral += dt / 6 * (
            2 * a["illumination"] * a["receiverVisibility"]
            + a["illumination"] * b["receiverVisibility"]
            + b["illumination"] * a["receiverVisibility"]
            + 2 * b["illumination"] * b["receiverVisibility"]
        )
    name = parsed.get("name")
    return {
        "mode": "profile",
        "name": name.strip()[:80] if isinstance(name, str) and name.strip() else "Imported polar profile",
        "cycleHours": cycle,
        "averageIllumination": illumination_integral / cycle,
        "averageReceiverVisibility": visibility_integral / cycle,
        "averageDeliveredFraction": delivered_integral / cycle,
        "longestShadowHours": _longest_circular_outage(points, False),
        "longestReceiverOutageHours": _longest_circular_outage(points, True),
        "minimumSurfaceTemperatureK": min(point["surfaceTemperatureK"] for point in points),
        "maximumSurfaceTemperatureK": max(point["surfaceTemperatureK"] for point in points),
        "points": points,
    }


def resolve_polar_profile(params: dict[str, Any]) -> dict[str, Any]:
    if params["site"] == "equatorial" or params["polarProfileMode"] == "scalar":
        return {"profile": _scalar_profile(params), "warnings": []}
    imported = _parse_imported(params)
    if imported is not None:
        return {"profile": imported, "warnings": []}
    return {
        "profile": _scalar_profile(params),
        "warnings": [{"id": "polar-profile-invalid", "severity": "alarm", "module": "power", "message": "The imported polar site profile is invalid; scalar assumptions are active.", "value": 0, "limit": 1}],
    }


def sample_polar_profile(profile: dict[str, Any], hour: float) -> dict[str, float]:
    return _sample_points(profile["points"], hour)
