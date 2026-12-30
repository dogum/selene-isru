from __future__ import annotations

from typing import Any

from ..constants import DEFAULTS, SOILS, c
from .site_profile import mare_site

OXIDE_KEYS = ("oxideSiO2", "oxideTiO2", "oxideAl2O3", "oxideFeO", "oxideMgO", "oxideCaO")


def fed_soil_type(params: dict[str, Any]) -> str:
    """The soil a case feeds its reactors: "site" is highlands on a ridge, Apollo's own near a landing, else low-Ti mare."""
    if params["soilType"] == "site":
        mare = mare_site(params)
        return "highlands" if params["site"] == "ridge" else "lowTiMare" if mare is None else mare["soil"]
    return params["soilType"]


def interpolate(points: list[list[float]], x: float) -> float:
    """Straight lines between [x, y] points, level beyond the ends."""
    x0, y0 = points[0]
    if x <= x0:
        return y0
    for x1, y1 in points:
        if x <= x1:
            return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
        x0, y0 = x1, y1
    return y0


def feed_soil(params: dict[str, Any]) -> dict[str, Any]:
    """A named soil brings its own oxides, heat, viscosity, yield, and current efficiency.

    fExtract and etaCurrent are quoted for low-titanium mare at 2,200 K, so moving either moves every named soil in
    proportion. Hand-set soil reads them, and the oxides, as they stand.
    """
    kind = fed_soil_type(params)
    if kind == "custom":
        own = {key: params[key] for key in (*OXIDE_KEYS, "dHfus", "Amu", "Bmu", "T0vft")}
        return {**SOILS["lowTiMare"], **own, "type": kind, "yieldKgPerKg": None, "etaCurrent": params["etaCurrent"]}
    soil = SOILS[kind]
    melt = params["Tmelt"]
    return {
        **soil,
        "type": kind,
        "yieldKgPerKg": interpolate(soil["yieldKgPerKg"], melt) * (params["fExtract"] / DEFAULTS["fExtract"]),
        "etaCurrent": min(
            0.99, interpolate(soil["currentEfficiency"], melt) * (params["etaCurrent"] / DEFAULTS["etaCurrent"])
        ),
    }


def _cold_soil_heat(t: float) -> float:
    """Heat to warm soil from 0 K to t, up to 350 K [J/kg]; only differences mean anything."""
    return sum(c(f"cpSoilCold{power}") * t ** (power + 1) / (power + 1) for power in range(5))


def cold_soil_mean_cp(start: float, end: float) -> float:
    """Average heat capacity of soil warmed between two temperatures below 350 K [J/(kg*K)]."""
    return (_cold_soil_heat(end) - _cold_soil_heat(start)) / (end - start)


def soil_cp_j_per_kg_k(soil: dict[str, Any], t: float) -> float:
    """The Apollo fit when cold, the silicate model when hot, constant once molten."""
    if t <= c("TcpSoilColdMax"):
        return sum(c(f"cpSoilCold{power}") * t**power for power in range(5))
    if t <= c("TsoilMelt"):
        return soil["cpSolidA"] + soil["cpSolidB"] * t + soil["cpSolidC"] / t**2
    return soil["cpMolten"]


def soil_sensible_heat_j_per_kg(soil: dict[str, Any], start: float, end: float) -> float:
    """Heat to warm soil between two temperatures, without melting it."""
    cold = c("TcpSoilColdMax")
    melt = c("TsoilMelt")

    def above(t: float) -> float:
        if t <= cold:
            return _cold_soil_heat(t) - _cold_soil_heat(cold)
        solid = min(t, melt)
        return (
            soil["cpSolidA"] * (solid - cold)
            + (soil["cpSolidB"] / 2) * (solid**2 - cold**2)
            - soil["cpSolidC"] * (1 / solid - 1 / cold)
            + soil["cpMolten"] * max(0, t - melt)
        )

    return above(end) - above(start)
